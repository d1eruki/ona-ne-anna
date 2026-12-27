import { gsap } from "gsap";
import {
  CubicBezierCurve3,
  Group,
  OrthographicCamera,
  Vector3,
  Scene,
  WebGLRenderer,
} from "three";
import { rattle } from "./chain-audio.js";
import { loadChain } from "./chain.js";
import { onSilverChange } from "./silver.js";

export async function mountHeroChains(poster, motion, signal) {
  const { links, silver, pitch } = await loadChain();
  if (signal.aborted) {
    silver.dispose();
    return;
  }
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  const canvas = renderer.domElement;
  canvas.className = "absolute inset-0 size-full pointer-events-none";
  canvas.setAttribute("aria-hidden", "true");
  poster.querySelector(".hero-camera").after(canvas);
  const scene = new Scene();
  const camera = new OrthographicCamera(0, 1, 0, -1, 0.1, 1000);
  camera.position.z = 500;
  const left = new Group();
  const right = new Group();
  scene.add(left, right);
  const title = poster.querySelector("h1");
  let previous = motion.left + motion.right;
  let visible = false;

  function draw() {
    if (!visible || document.hidden || canvas.style.visibility) return;
    renderer.render(scene, camera);
  }

  const tangent = new Vector3();
  function position(group, progress) {
    const path = group.userData.path;
    const length = path.getLength();
    const head = progress * length;
    const step = group.children[0].scale.x * pitch;
    for (const [i, link] of group.children.entries()) {
      const t = (head - i * step) / length;
      link.visible = t >= 0 && t <= 1 && progress > 0 && progress < 2;
      if (!link.visible) continue;
      path.getPointAt(t, link.position);
      path.getTangentAt(t, tangent);
      link.rotation.z = Math.atan2(tangent.y, tangent.x);
    }
  }

  function update() {
    if (!left.userData.path) return;
    const current = motion.left + motion.right;
    const delta = Math.abs(current - previous);
    previous = current;
    canvas.style.visibility = current > 0 && current < 4 ? "" : "hidden";
    if (canvas.style.visibility || !visible || document.hidden) return;
    if (delta && delta < 1)
      rattle((delta * 24) / Math.max(0.1, gsap.ticker.deltaRatio()));
    position(left, motion.left);
    position(right, motion.right);
    draw();
  }

  function strand(group, path, step) {
    group.userData.path = path;
    const count = Math.ceil(path.getLength() / step) + 1;
    while (group.children.length > count) group.remove(group.children.at(-1));
    while (group.children.length < count) {
      const link = links[0].clone();
      link.rotation.set(
        ((group.children.length % 2) * Math.PI) / 2 + 0.27,
        0,
        0,
        "ZYX",
      );
      group.add(link);
    }
    for (const link of group.children) link.scale.setScalar(step / pitch);
  }

  function layout() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const step = Math.min(
      width * (width < 1024 ? 0.065 : 0.043),
      height * 0.085,
    );
    for (const group of [left, right]) {
      const start = group === left ? 0.46 : 0.1;
      const point = (x, y) =>
        new Vector3(group === left ? x : width - x, -y, 0);
      const from = point(0, height * start);
      const to = point(
        Math.min(width * 0.27, (width - title.offsetWidth) / 2 - step * 0.42),
        height,
      );
      const path = new CubicBezierCurve3();
      if (width < 1024) {
        // Bow around the title and leave the frame above the corner labels.
        const bottom = height - 85;
        const bend = width * 0.15;
        path.v0 = point(-step, height * start);
        path.v1 = point(
          bend,
          height * start + (bottom - height * start) * 0.35,
        );
        path.v2 = point(bend, bottom - step);
        path.v3 = point(-step, bottom);
      } else {
        const margin = step / from.distanceTo(to);
        path.v0 = from.clone().lerp(to, -margin);
        path.v1 = from.clone().lerp(to, 1 / 3);
        path.v2 = from.clone().lerp(to, 2 / 3);
        path.v3 = from.clone().lerp(to, 1 + margin);
      }
      strand(group, path, step);
    }
    camera.right = width;
    camera.bottom = -height;
    camera.updateProjectionMatrix();
    const ratio = Math.min(devicePixelRatio, 2, 3200 / Math.max(width, height));
    renderer.setSize(
      Math.round(width * ratio),
      Math.round(height * ratio),
      false,
    );
    update();
  }

  motion.update = update;
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  observer.observe(poster);
  const resize = new ResizeObserver(layout);
  resize.observe(poster);
  resize.observe(title);
  const unsubscribe = onSilverChange(
    matchMedia("(prefers-reduced-motion: reduce)"),
    draw,
  );
  document.addEventListener("visibilitychange", update, { signal });
  function dispose() {
    motion.update = null;
    resize.disconnect();
    observer.disconnect();
    unsubscribe();
    silver.dispose();
    renderer.dispose();
    canvas.remove();
  }
  signal.addEventListener("abort", dispose, { once: true });
}
