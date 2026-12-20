import { chromium } from "playwright";
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";

const source = ".qa/studio";
const dest = "media/videos/studio";
const bundle = await build({ entryPoints: ["script/studio/scene.mjs"], bundle: true, write: false });
const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=metal"] });
try {
  const page = await browser.newPage();
  page.on("console", msg => console.log(msg.text()));
  await page.setContent("<!DOCTYPE html><body></body>");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.evaluate(data => window.init(data), readFileSync(source + "/priya.glb").toString("base64"));
  const frame = async (slug, t) => Buffer.from(await page.evaluate(([name, time]) => window.frame(name, time), [slug, t]), "base64");
  const fps = 24;
  for (const slug of process.argv.slice(2)) {
    const duration = slug === "tadasana" ? 30 : 40;
    const file = dest + "/" + slug + "-v1";
    if (process.env.STILLS) {
      for (const t of process.env.STILLS.split(",")) writeFileSync(source + "/" + slug + "-" + t + ".jpg", await frame(slug, +t));
      continue;
    }
    writeFileSync(file + ".jpg", await frame(slug, slug === "tadasana" ? 6 : 13));
    const encoder = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y",
      "-f", "image2pipe", "-framerate", String(fps), "-vcodec", "mjpeg", "-i", "pipe:0",
      "-i", source + "/" + slug + ".wav", "-c:v", "libx264", "-crf", "16", "-threads", "4",
      "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "128k", file + ".mp4"],
    { stdio: ["pipe", "inherit", "inherit"] });
    const done = once(encoder, "close");
    for (let i = 0; i < duration * fps; ++i) {
      if (!encoder.stdin.write(await frame(slug, i / fps))) await once(encoder.stdin, "drain");
      if (i % 240 === 0) console.log(new Date().toISOString(), slug, i / fps);
    }
    encoder.stdin.end();
    if ((await done)[0] !== 0) throw Error("Encoding failed for " + slug);
  }
} finally {
  await browser.close();
}
