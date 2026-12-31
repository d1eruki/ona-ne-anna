import { rattle } from "./chain-audio.js";
import { gsap } from "gsap";
import {
  CubicBezierCurve3,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { loadChain } from "./chain.js";
import { onSilverChange } from "./silver.js";

export async function mountAboutChain(section, motion, signal) {
  const { links, silver, pitch } = await loadChain();
  if (signal.aborted) {
    silver.dispose();
    return;
  }
  const scene = new Scene();
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  const canvas = renderer.domElement;
  canvas.className =
    "pointer-events-none absolute -z-1 top-0 left-1/2 h-full w-screen -translate-x-1/2";
  canvas.setAttribute("aria-hidden", "true");
  section.prepend(canvas);
  const camera = new OrthographicCamera(0, 1, 0, -1, 0.1, 1000);
  camera.position.z = 500;
  const portrait = section.querySelector("figure");
  const curve = new CubicBezierCurve3();
  const tangent = new Vector3();
  let length,
    step,
    active = false;
  let previous = motion.travel;
  let swing = 0,
    velocity = 0;
  function layout() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const mobile = section.clientWidth < 768;
    step = Math.min(width * (mobile ? 0.085 : 0.042), height * 0.078);
    const scale = step / pitch;
    const right =
      width / 2 -
      section.clientWidth / 2 +
      portrait.offsetLeft +
      portrait.offsetWidth;
    const bottom = portrait.offsetTop + portrait.offsetHeight;
    const anchor = right - step * 1.5;
    curve.v0.set(anchor + step, step * 1.3, 0);
    curve.v1.set(anchor - step * (mobile ? 1 : 3), -portrait.offsetTop, 0);
    curve.v2.set(anchor * 0.56, -bottom, 0);
    curve.v3.set(
      -step * 1.3,
      -Math.min(height - step * 0.7, bottom + step * 1.4),
      0,
    );
    curve.updateArcLengths();
    length = curve.getLength();
    const count = Math.ceil(length / step) + 1;
    while (links.length > count) links.pop().removeFromParent();
    while (links.length < count) links.push(links[0].clone());
    for (const mesh of links) {
      mesh.scale.setScalar(scale);
      if (mesh.parent !== scene) scene.add(mesh);
    }
    camera.right = width;
    camera.bottom = -height;
    camera.updateProjectionMatrix();
    const ratio = Math.min(devicePixelRatio, 2, 3200 / width);
    renderer.setSize(
      Math.round(width * ratio),
      Math.round(height * ratio),
      false,
    );
    draw();
  }
  function draw() {
    if (!active || document.hidden || !length) return;
    // Feed a finite strand along the curve at constant spacing.
    // The strand rounds up to a whole link. Move its tail past the end
    // of the path before the pinned section releases.
    const head =
      Math.min(motion.travel, 1) * length +
      Math.max(0, motion.travel - 1) * (links.length - 1) * step;
    for (let i = 0; i < links.length; i++) {
      const mesh = links[i];
      const t = (head - i * step) / length;
      mesh.visible = t >= 0 && t <= 1;
      if (!mesh.visible) continue;
      curve.getPointAt(t, mesh.position);
      curve.getTangentAt(t, tangent);
      // Shift the phase along the strand so successive links lag behind the pull.
      const phase = Math.PI * t;
      const sin = Math.sin(phase),
        cos = Math.cos(phase);
      const wave = swing * sin + (velocity * sin * cos) / 10;
      const slope =
        ((Math.PI * step) / length) *
        (swing * cos + (velocity * (cos * cos - sin * sin)) / 10);
      mesh.position.y += step * wave;
      mesh.rotation.set(
        ((i % 2) * Math.PI) / 2 + 0.27 + wave * 0.23,
        0,
        Math.atan2(tangent.y + slope, tangent.x),
        "ZYX",
      );
    }
    renderer.render(scene, camera);
  }
  let running = false;
  function stop() {
    running = false;
    gsap.ticker.remove(tick);
  }
  function tick(_, ms) {
    const dt = Math.min(ms / 1000, 0.032);
    const delta = motion.travel - previous;
    previous = motion.travel;
    // A damped spring absorbs the pull, then rocks the strand as it settles.
    velocity += 12 * delta - (65 * swing + 6 * velocity) * dt;
    swing += velocity * dt;
    if (motion.travel > 0 && motion.travel < 2 && ms > 0)
      rattle(Math.max((Math.abs(delta) * 400) / ms, Math.abs(velocity) * 0.21));
    if (!delta && Math.abs(swing) + Math.abs(velocity) < 0.002) {
      swing = velocity = 0;
      stop();
    }
    draw();
  }
  function wake() {
    if (!active || document.hidden || running) return;
    running = true;
    gsap.ticker.add(tick);
  }
  motion.update = wake;
  const observer = new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    if (!active) stop();
    else {
      previous = motion.travel;
      swing = velocity = 0;
      wake();
    }
  });
  observer.observe(section);
  const resize = new ResizeObserver(layout);
  resize.observe(section);
  resize.observe(portrait);
  const unsubscribe = onSilverChange(
    matchMedia("(prefers-reduced-motion: reduce)"),
    draw,
  );
  document.addEventListener("visibilitychange", wake, { signal });
  function dispose() {
    motion.update = null;
    observer.disconnect();
    resize.disconnect();
    unsubscribe();
    stop();
    silver.dispose();
    renderer.dispose();
    canvas.remove();
  }
  signal.addEventListener("abort", dispose, { once: true });
  canvas.addEventListener("webglcontextlost", dispose, { once: true, signal });
}
