import { writeLandingContent } from "./landingContent";
import { writePoseMediaVersions } from "./gen-pose-media-versions";
import { build as esbuild } from "esbuild";
import { build as viteBuild } from "vite";
import { rm, readFile } from "node:fs/promises";

// Server packages that are safe/desired to inline into dist/index.cjs.
// Everything else stays external and must exist in production node_modules
// after `npm prune --omit=dev` (render.yaml). A devDependency in that set
// crashes boot: dist/index.cjs require()s it while the bundle is evaluated.
// `sharp` is one of those — server/localPoseVideo.ts imports it at load.
const allowlist = [
  "date-fns",
  "drizzle-orm",
  "drizzle-zod",
  "express",
  "nanoid",
  "ws",
  "zod",
  "zod-validation-error",
];

async function buildAll() {
  await rm("dist", { recursive: true, force: true });

  await writeLandingContent();
  await writePoseMediaVersions();
  console.log("building client...");
  await viteBuild();

  console.log("building server...");
  const pkg = JSON.parse(await readFile("package.json", "utf-8"));
  const allDeps = [
    ...Object.keys(pkg.dependencies || {}),
    ...Object.keys(pkg.devDependencies || {}),
  ];
  const externals = allDeps.filter((dep) => !allowlist.includes(dep));

  await esbuild({
    entryPoints: ["server/index.ts"],
    platform: "node",
    bundle: true,
    format: "cjs",
    outfile: "dist/index.cjs",
    define: {
      "process.env.NODE_ENV": '"production"',
    },
    minify: true,
    external: externals,
    logLevel: "info",
  });
}

buildAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
