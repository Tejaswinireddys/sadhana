import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const V = (x, y, z) => new T.Vector3(x, y, z);
const Q = () => new T.Quaternion();
const bones = {}, rest = {};
const gl = new T.WebGLRenderer({ antialias: true, alpha: true });
gl.setSize(1920, 1080);
const scene = new T.Scene();
window.init = async data => {
  const { scene: model } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer, "");
  scene.add(model);
  model.updateMatrixWorld();
  model.traverse(b => {
    if (b.isMesh) style(b);
    if (!b.isBone) return;
    bones[b.name] = b;
    rest[b.name] = { p: b.getWorldPosition(V()), q: b.getWorldQuaternion(Q()), local: b.quaternion.clone(), pos: b.position.clone() };
  });
  // The braid in the base mesh leaves portions of the scalp uncovered.
  const hair = new T.Group();
  const brown = new T.MeshStandardMaterial({ color: 0x291c19, roughness: 0.71 });
  function strand(x, y, z, a, b, c, pitch) {
    const mesh = new T.Mesh(new T.SphereGeometry(1, 40, 32), brown);
    mesh.scale.set(a, b, c);
    mesh.position.set(x, y, z);
    mesh.rotation.x = pitch;
    hair.add(mesh);
  }
  strand(0, 1.626, 0.014, 0.096, 0.105, 0.133, 0.47);
  strand(0, 1.585, -0.02, 0.09, 0.099, 0.089, 0);
  strand(0, 1.682, -0.10, 0.063, 0.061, 0.065, 0.25);
  scene.add(hair);
  bones.head.attach(hair);
};

function style(mesh) {
  if (mesh.name.includes("hair")) mesh.visible = false;
  mesh.frustumCulled = false;
  const mat = mesh.material;
  if (/hair|brows/.test(mesh.name)) {
    mat.transparent = false;
    mat.alphaTest = 0.32;
    mat.alphaToCoverage = true;
    mat.side = T.DoubleSide;
  }
  if (/top|bottom/.test(mesh.name)) {
    mesh.material = new T.MeshStandardMaterial({
      color: mesh.name.includes("top") ? 0x187c73 : 0x293047, roughness: 0.84, side: T.DoubleSide,
    });
  }
}

const X = a => Q().setFromAxisAngle(V(1, 0, 0), a);
const Y = a => Q().setFromAxisAngle(V(0, 1, 0), a);
const Z = a => Q().setFromAxisAngle(V(0, 0, 1), a);
const point = id => bones[id].getWorldPosition(V());
function rotate(id, delta) {
  bones[id].quaternion.copy(bones[id].parent.getWorldQuaternion(Q()).invert().multiply(delta).multiply(rest[id].q));
}
function aim(id, next, direction, base) {
  const neutral = rest[next].p.clone().sub(rest[id].p).applyQuaternion(base).normalize();
  const delta = Q().setFromUnitVectors(neutral, direction.normalize()).multiply(base);
  rotate(id, delta);
  return delta;
}
const sides = [1, -1];
const side = s => s > 0 ? "L" : "R";
const hip = s => "upperleg01" + side(s);
const knee = s => "lowerleg01" + side(s);
const foot = s => "foot" + side(s);

// Solve both segments against a planted ankle. The pole follows the toe direction.
function leg(s, ankle, turn, lift) {
  const a = hip(s), b = knee(s), c = foot(s);
  const origin = point(a);
  const axis = ankle.clone().sub(origin);
  const d = axis.length();
  axis.normalize();
  const thigh = rest[a].p.distanceTo(rest[b].p);
  const calf = rest[b].p.distanceTo(rest[c].p);
  const along = (d * d + thigh * thigh - calf * calf) / (2 * d);
  const yaw = Y(turn);
  const pole = V(0, 0, 1).applyQuaternion(yaw);
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  const bend = origin.clone().addScaledVector(axis, along)
    .addScaledVector(pole, Math.sqrt(Math.max(0, thigh * thigh - along * along)));
  aim(a, b, bend.clone().sub(origin), yaw);
  aim(b, c, ankle.clone().sub(bend), yaw);
  rotate(c, yaw.clone().multiply(X(1.15 * lift)));
}
function arm(s, angle, chest, breath) {
  const end = side(s);
  const a = "upperarm01" + end, b = "lowerarm01" + end;
  const reach = Math.sin(angle);
  const base = chest.clone().multiply(Z(s * (angle - 0.73)));
  const vector = (r, z) => V(s * Math.sin(r), -Math.cos(r), z).applyQuaternion(chest);
  const raise = Math.max(0, angle - 1.5);
  rotate("clavicle" + end, chest.clone().multiply(Z(s * (raise * 0.19 + breath * 0.015))));
  aim(a, b, vector(angle, -0.035), base);
  aim(b, "wrist" + end, vector(angle + 0.025, 0.095), base);
  const hand = base.clone().multiply(Y(s * 0.65));
  aim("wrist" + end, "metacarpal3" + end, vector(angle + 0.046, 0.08 - 0.03 * reach), hand);
}

const titles = { tadasana: "Mountain", vrksasana: "Tree", "virabhadrasana-i": "Warrior I", "virabhadrasana-ii": "Warrior II", trikonasana: "Triangle" };
function pose(id, t) {
  for (const key in bones) {
    bones[key].position.copy(rest[key].pos);
    bones[key].quaternion.copy(rest[key].local);
  }
  const mountain = id === "tadasana", tree = id === "vrksasana", first = id === "virabhadrasana-i";
  const triangle = id === "trikonasana", wide = !mountain && !tree;
  const sign = t < 20 ? 1 : -1;
  const time = mountain ? t : t % 20;
  const ease = (a, b) => T.MathUtils.smootherstep(time, a, b);
  const pulse = (a, b, c, d) => ease(a, b) - ease(c, d);
  const turn = wide ? pulse(sign > 0 ? 4 : 0.1, sign > 0 ? 7 : 3.9, 18, 20) : 0;
  const bend = wide ? pulse(8.4, 12, 15.9, 18.3) : 0;
  const balance = tree ? pulse(sign > 0 ? 4 : 0.4, sign > 0 ? 6 : 3, 18, 20) : 0;
  const lift = tree ? pulse(sign > 0 ? 5.7 : 3.6, sign > 0 ? 8.4 : 6.7, 17, 19) : 0;
  const up = mountain ? pulse(14.9, 19, 22.5, 26.3) : tree ? pulse(sign > 0 ? 8.6 : 9.8, sign > 0 ? 11.8 : 12.3, 15.3, 17.9)
    : first ? pulse(8.6, 12.3, 16, 18.9) : pulse(sign > 0 ? 6 : 4.3, sign > 0 ? 8.8 : 7.4, 17.7, 19.9);
  const breath = Math.sin(t * 1.21);
  const yaw = sign * turn * (first ? 1.28 : 0.26);
  const lean = triangle ? -sign * 1.13 * bend : 0;
  const pelvis = Y(yaw).multiply(Z(lean * 0.53));
  const chest = Z(lean).multiply(Y(first ? 1.46 * sign * turn : 0)).multiply(X(-0.014 * breath));
  let offset = wide ? sign * (triangle ? -0.088 : first ? 0.098 : 0.104) * bend : -sign * 0.11 * balance;
  const center = rest.upperleg01L.p.clone().lerp(rest.upperleg01R.p, 0.5);
  const place = height => {
    const target = rest.root.p.clone().sub(center).applyQuaternion(pelvis).add(V(offset, height, 0.022));
    bones.root.position.copy(bones.root.parent.worldToLocal(target));
    rotate("root", pelvis);
  };
  place(0);
  const width = wide ? (first ? 0.47 : 0.54) : tree ? 0.105 : 0.097;
  const solve = () => sides.map(s => {
    const raised = s === sign ? lift : 0;
    const ankle = V(s * width - sign * raised * 0.121, 0.075 + raised * 0.246,
      0.015 + (first ? -s * 0.087 * turn : 0) + 0.014 * raised);
    const angle = wide ? sign * turn * (s === sign ? 1.51 : first ? 0.75 : 0.19) : s * (0.025 + 1.2 * raised);
    const p = point(hip(s));
    const length = rest[hip(s)].p.distanceTo(rest[knee(s)].p) + rest[knee(s)].p.distanceTo(rest[foot(s)].p) - 0.001;
    const height = ankle.y - p.y + Math.sqrt(Math.max(0, length ** 2 - (p.x - ankle.x) ** 2 - (p.z - ankle.z) ** 2));
    return { s, ankle, angle, raised, height };
  });
  if (triangle) {
    // The raised hip and lowered hip must allow both legs to lengthen together.
    for (let n = 0; n < 4; n++) {
      const [right, left] = solve();
      offset += (left.height - right.height) * 0.65;
      place(0);
    }
  }
  const legs = solve();
  place(Math.min(...legs.map(l => l.height)));
  for (const l of legs) leg(l.s, l.ankle, l.angle, l.raised);
  rotate("spine05", pelvis.clone().slerp(chest, 0.5));
  rotate("spine03", chest);
  const gaze = first ? 1.52 * turn : triangle ? -0.4 * bend : 1.21 * turn;
  rotate("neck01", chest.clone().slerp(Z(lean).multiply(Y(sign * gaze)).multiply(X(0.025 * breath)), 0.55));
  rotate("head", Z(lean).multiply(Y(sign * gaze)).multiply(X(0.025 * breath + (mountain ? 0.16 * pulse(2, 5, 7, 10) : 0))));
  const opening = mountain ? pulse(4, 10, 25, 29) : 0;
  const angle = T.MathUtils.lerp(wide ? 0.56 : 0.17 + opening * 0.091 + breath * 0.008, wide && !first ? Math.PI / 2 : 3.02, up);
  for (const s of sides) arm(s, angle - (triangle ? s * sign * 0.44 * bend : 0), chest, breath);
  return { up, wide, first, legs, time, sign, mountain, tree, bend };
}

const camera = new T.OrthographicCamera(-2, 2, 1.125, -1.125, 0.1, 20);
scene.add(new T.HemisphereLight(0xfff9f1, 0xffece0, 1.6));
function light(color, power, x, y, z) {
  const source = new T.DirectionalLight(color, power);
  source.position.set(x, y, z);
  scene.add(source);
}
light(0xfff4dd, 2.05, -3, 4, 4);
light(0xffebc9, 2.7, 2, 3, -3);
light(0xd9f4ff, 0.63, 3, 2, 3);

function surface() {
  const c = document.createElement("canvas");
  c.width = 1920;
  c.height = 1080;
  return c.getContext("2d");
}
const room = surface(), ctx = surface();
function gradient(c, x1, y1, x2, y2, ...colors) {
  const g = c.createLinearGradient(x1, y1, x2, y2);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function ellipse(c, x, y, w, h, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, 7);
  c.fill();
}
function studio() {
  const c = room;
  c.fillStyle = gradient(c, 0, 280, 1860, 1040, "#e7d4bf", "#fff6e8", "#ecd5ba");
  c.fillRect(0, 0, 1920, 1080);
  c.save();
  c.filter = "blur(24px)";
  c.transform(1, 0, -0.62, 1, 0, 0);
  c.fillStyle = "#fffdf68a";
  for (let x = 1570; x < 2640; x += 260) {
    c.fillRect(x, -80, 204, 468);
    c.fillRect(x, 442, 204, 470);
  }
  c.restore();
  c.fillStyle = gradient(c, 0, 762, 0, 1080, "#ba987c", "#edd4b5", "#f9e4c8");
  c.fillRect(0, 762, 1920, 320);
  for (let y = 776; y < 1080; y += (y - 738) * 0.5) {
    c.fillStyle = "#6f493914";
    c.fillRect(0, y, 1920, 2);
  }
  c.save();
  c.filter = "blur(14px)";
  ellipse(c, 1700, 809, 157, 17, "#69412a55");
  c.restore();
  // A hand-drawn potted olive tree at the back of the room.
  for (let i = 0; i < 9; i++) {
    const u = i * 2.4;
    const dx = 154 * Math.sin(u), dy = -310 - 137 * Math.cos(u * 1.4);
    c.strokeStyle = "#72573b";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(1690, 715);
    for (let j = 1; j <= 20; j++) {
      const a = j / 20, x = 1690 + dx * a ** 1.65, y = 715 + dy * a;
      c.lineTo(x, y);
      if (j < 7) continue;
      c.save();
      c.translate(x, y);
      c.rotate(Math.sin(u + j * 4.7) * 1.18 + dx / 205);
      const r = 22 + 8 * Math.sin(j * i);
      const leaf = new Path2D();
      leaf.ellipse(0, -r, 9, r, 0, 0, 7);
      c.fillStyle = gradient(c, -9, 0, 9, 0, "#546248", (i + j) % 2 ? "#889464" : "#b6bc80");
      c.fill(leaf);
      c.restore();
    }
    c.stroke();
  }
  c.fillStyle = gradient(c, 1600, 0, 1780, 0, "#ca9774", "#ecb990", "#d99873", "#ab745b");
  c.beginPath();
  c.moveTo(1606, 666);
  c.lineTo(1774, 666);
  c.lineTo(1750, 797);
  c.quadraticCurveTo(1690, 814, 1630, 797);
  c.fill();
  ellipse(c, 1690, 666, 84, 8, "#896045");
  c.shadowBlur = 18;
  c.shadowColor = "#70472955";
  c.fillStyle = gradient(c, 960, 843, 960, 1002, "#608e85", "#85aaa1");
  c.beginPath();
  c.moveTo(434, 844);
  c.lineTo(1486, 844);
  c.lineTo(1584, 995);
  c.lineTo(336, 995);
  c.closePath();
  c.fill();
  c.shadowBlur = 0;
  c.strokeStyle = "#e9f6dd90";
  c.lineWidth = 2;
  for (const s of [1, -1]) {
    c.beginPath();
    c.moveTo(960 + s * 493, 846);
    c.lineTo(960 + s * 584, 993);
    c.stroke();
  }
}
studio();
window.frame = (id, t) => {
  const { up, wide, first, legs, time, sign, mountain, tree, bend } = pose(id, t);
  const scale = wide ? first ? 398 : 465 : 451 - 65 * up;
  camera.zoom = scale / 480;
  camera.updateProjectionMatrix();
  const target = V(0, 365 / scale, 0);
  camera.position.copy(target).add(V(first ? -3.65 * sign * bend : 0, 1.16, 8));
  camera.lookAt(target);
  gl.render(scene, camera);
  ctx.drawImage(room.canvas, 0, 0);
  ctx.save();
  ctx.filter = "blur(16px)";
  ellipse(ctx, 960, 908, 282, 20, "#1d413d56");
  for (const { s, angle, raised } of legs) {
    const p = point(foot(s)).add(V(0, -0.072, 0.054).applyQuaternion(Y(angle))).project(camera);
    ellipse(ctx, (1 + p.x) * 960, (1 - p.y) * 540, 59, 13, "rgba(27,51,50," + 0.85 * (1 - raised) + ")");
  }
  ctx.filter = "blur(4px)";
  for (const { s, angle, raised } of legs) {
    const p = point(foot(s)).add(V(0, -0.073, 0.057).applyQuaternion(Y(angle))).project(camera);
    ellipse(ctx, (1 + p.x) * 960, (1 - p.y) * 540, 24 + 30 * Math.abs(Math.sin(angle)), 6, "rgba(17,39,38," + 0.54 * (1 - raised) + ")");
  }
  ctx.restore();
  ctx.drawImage(gl.domElement, 0, 0);
  ctx.fillStyle = "#326256";
  ctx.font = "bold 25px Arial";
  ctx.fillText("S A D H A N A", 94, 106);
  ctx.fillStyle = "#203f3b";
  ctx.font = "74px Georgia";
  ctx.fillText(titles[id], 90, 207);
  ctx.font = "34px Arial";
  const phase = mountain ? t < 14.6 ? "Find your balance" : t < 22.4 ? "Reach up" : "Return to center"
    : sign > 0 && time < 4 ? tree ? "Find a steady gaze" : "Wide stance"
    : time < 15.7 ? sign > 0 ? "Right side" : "Left side" : "Release";
  ctx.fillText(phase, 94, 274);
  ctx.fillStyle = "#3262563b";
  ctx.fillRect(94, 317, 260, 5);
  ctx.fillStyle = "#326256";
  ctx.fillRect(94, 317, 260 * t / (mountain ? 30 : 40), 5);
  return ctx.canvas.toDataURL("image/jpeg", 0.94).split(",")[1];
};
