import { landTag, rattle } from "./chain-audio.js";
import { onSilverChange } from "./silver.js";
import { gsap } from "gsap";
import {
  Box3,
  CanvasTexture,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Raycaster,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";
import { loadChain } from "./chain.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// The GLB has no UVs. Project the print across the hook and body in local space.
function leopardPrint(hanger) {
  const geometry = hanger.geometry.clone();
  hanger.geometry = geometry;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const { position } = geometry.attributes;
  const uv = new Float32BufferAttribute(
    new Float32Array(position.count * 2),
    2,
  );
  for (let i = 0; i < position.count; i++) {
    uv.setXY(
      i,
      (max.x - position.getX(i)) / (max.x - min.x),
      (position.getY(i) - min.y) / (max.y - min.y),
    );
  }
  geometry.setAttribute("uv", uv);

  const canvas = document.createElement("canvas");
  canvas.width = 648;
  canvas.height = 1650;
  const ctx = canvas.getContext("2d");
  ctx.scale(6, 6);
  ctx.fillStyle = "#fff8e9";
  ctx.fillRect(0, 0, 108, 275);

  // Broken ink edges and pink centers, placed around the four lines of type.
  const spots = [
    new Path2D(
      "M-10 1 Q-11 -7 -4 -7 C1 -6 3 -9 8 -5 Q12 -1 8 5 C4 10 1 5 -5 7 Q-10 6 -10 1Z",
    ),
    new Path2D(
      "M-10 -3 Q-9 -10 -2 -7 L2 -4 Q10 -6 10 1 C9 8 3 9 -2 6 Q-9 4 -10 -3Z",
    ),
    new Path2D(
      "M-9 0 C-11 -6 -4 -10 2 -6 Q10 -3 9 2 Q9 9 4 7 C0 5 -7 10 -9 0Z",
    ),
  ];
  const ink = [
    new Path2D(
      "M-1 -6 Q-9 -6 -7 1 L-6 3 Q-6 6 -1 7 C-6 10 -12 5 -11 -1 Q-11 -10 -3 -8Z M4 -6 Q10 -8 11 -1 L10 3 Q8 7 4 6 Q9 1 5 -3Z",
    ),
    new Path2D(
      "M3 -3 Q-6 -9 -7 -3 Q-8 2 -2 6 L-6 5 Q-13 1 -11 -6 C-9 -11 -4 -10 0 -7Z M5 -5 Q12 -6 11 2 Q10 12 0 7 L-1 5 Q7 7 7 1L6 1Z",
    ),
    new Path2D(
      "M-9 4 Q-14 -3 -8 -7 Q-5 -10 3 -6 L1 -4 Q-7 -8 -9 4Z M-6 6 Q-3 3 2 4 L2 5 Q10 6 7 -2 Q14 2 8 8 Q5 10 0 7Z",
    ),
  ];
  const marks = [
    [12, 32, 1, -55],
    [28, 17, 0.66, 24],
    [42, 4, 0.94, -28],
    [59, 16, 1.18, 31],
    [79, 10, 0.47, -9],
    [92, 26, 1.1, 66],
    [8, 54, 0.84, 23],
    [22, 43, 0.52, 70],
    [37, 24, 0.35, 14],
    [52, 28, 0.4, 48],
    [76, 29, 0.65, -28],
    [100, 46, 0.75, -30],
    [87, 52, 0.48, 55],
    [102, 68, 1.08, 71],
    [86, 78, 0.73, -38],
    [97, 90, 0.42, 13],
    [73, 99, 1.18, -31],
    [52, 93, 0.47, -16],
    [33, 103, 0.94, 42],
    [14, 95, 0.56, -16],
    [5, 114, 1.13, -45],
    [20, 121, 0.45, 66],
    [49, 115, 0.68, -24],
    [61, 110, 0.32, -51],
    [84, 118, 0.76, 35],
    [102, 106, 1.02, 58],
    [6, 140, 0.78, 56],
    [99, 137, 0.56, -41],
    [15, 156, 0.67, -24],
    [88, 155, 0.42, 15],
    [106, 164, 1.05, -53],
    [4, 178, 1.08, 65],
    [13, 192, 0.32, 21],
    [100, 188, 0.75, 14],
    [5, 205, 0.48, -48],
    [26, 211, 1.18, 25],
    [45, 204, 0.5, -5],
    [62, 214, 0.65, -34],
    [82, 207, 1.08, -20],
    [103, 216, 0.46, 38],
    [0, 238, 0.55, 70],
    [107, 231, 0.38, -5],
    [9, 258, 1.15, 37],
    [29, 268, 0.72, -14],
    [44, 255, 0.55, 56],
    [56, 273, 1.1, 20],
    [73, 260, 1, -44],
    [91, 270, 0.42, 72],
    [103, 253, 1.05, 46],
  ];
  marks.forEach(([x, y, size, angle], i) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.scale(size, size * (i % 2 ? 0.72 : 1.06));
    ctx.fillStyle = "#ff68ae";
    ctx.fill(spots[i % spots.length]);
    ctx.fillStyle = "#100d12";
    ctx.fill(ink[i % ink.length]);
    ctx.restore();
  });
  ctx.fillStyle = "#100d12";
  ctx.fill(
    new Path2D(
      "M23 30q-5 -6 1 -5l2 3 -3 -1Z M70 6q-3 -6 2 -3Z M94 57q5 1 2 5Z M18 106q-4 -6 2 -4Z M43 100q4 -5 5 2l-3 -2Z M92 98q-5 -4 -2 -6Z M69 121q-2 -6 4 -4l-2 1Z M6 163q-1 -7 3 -4Z M95 201q-4 -6 2 -4Z M49 214q-5 -1 -4 -4Z M24 253q2 -6 6 -2l-3 -1Z M85 255q-2 -6 4 -5Z",
    ),
  );
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const material = hanger.material.clone();
  material.color.set(0xffffff);
  material.map = material.emissiveMap = map;
  material.emissive.set(0xffffff);
  material.emissiveIntensity = 0.64;
  hanger.material = material;
}

// The printable part of the hanger sits below the open hook.
function printTariff(hanger, item, patterned) {
  const paper = document.createElement("canvas");
  paper.width = 768;
  paper.height = 1200;
  const ctx = paper.getContext("2d");
  ctx.fillStyle = patterned ? "#100d12" : "white";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const [duration, retouch, cost] = item.children;
  const family = getComputedStyle(item).fontFamily;
  function line(text, y, size) {
    ctx.font = size + "px " + family;
    ctx.fillText(text.trim(), 384, y, 710);
  }
  line(duration.textContent, 240, 155);
  const caption = retouch.textContent.trim();
  const split = caption.lastIndexOf(" в ");
  if (split > 0) {
    line(caption.slice(0, split), 480, 110);
    line(caption.slice(split + 1), 605, 110);
  } else line(caption, 540, 110);
  line(cost.textContent, 970, 158);
  const map = new CanvasTexture(paper);
  map.colorSpace = SRGBColorSpace;
  const print = new Mesh(
    new PlaneGeometry(1, 1.5625),
    new MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
  const back = hanger.userData.backPrint;
  print.position.set(0, -1.61, back ? -0.026 : 0.026);
  if (back) print.rotation.y = Math.PI;
  hanger.add(print);
}

function suspend(
  stage,
  canvas,
  camera,
  links,
  pitch,
  hangers,
  render,
  reduced,
  motion,
) {
  const pendulums = hangers.map((mesh) => {
    // Rotate in the screen plane around the hook before applying its original yaw.
    mesh.rotation.reorder("ZXY");
    if (mesh.userData.tariff !== 2) mesh.rotation.y *= -1;
    return {
      mesh,
      x: 0,
      landed: false,
      y: mesh.position.y,
      angle: 0,
      speed: 0,
      drop: 0,
      velocity: 0,
    };
  });
  // Spread the load smoothly over the links on both sides of each hook.
  for (const mesh of links) mesh.rotation.reorder("ZYX");
  const chain = links.map((mesh) => ({
    mesh,
    y: mesh.position.y,
    tilt: mesh.rotation.z,
    weights: [],
  }));
  const middle = Math.floor(chain.length / 2);
  const low = chain[middle].y;
  const hook = pendulums[1].y;
  const extensions = [];
  let curve, distance, offset;
  function place(mesh, length, y) {
    const along = length + offset;
    mesh.position.x = curve * Math.asinh(along / curve);
    mesh.position.y = y + Math.hypot(curve, along) - curve;
  }
  function layout(headroom, spacing, shift) {
    const rise = camera.top - headroom - low - 0.16;
    // Sample the catenary by arc length, including the moving ends.
    curve = Math.max(17, camera.right ** 2 / (2 * rise) + rise / 6);
    // Anchor the load to the same links as the hooks, even after a resize.
    const hookStep = shift ? spacing : curve * Math.sinh(spacing / curve);
    pendulums.forEach((p, i) => (p.x = shift + (i - 1) * hookStep));
    chain.forEach((link, i) => {
      link.weights = pendulums.map((p) => {
        const distance = Math.abs(p.x - (i - middle) * pitch) / 1.55;
        return distance < 1 ? (1 + Math.cos(distance * Math.PI)) / 2 : 0;
      });
    });
    for (const mesh of extensions) mesh.removeFromParent();
    extensions.length = 0;
    const edge = curve * Math.sinh(camera.right / curve);
    const count = Math.max(middle, Math.ceil(edge / pitch));
    distance = count * pitch + edge + pitch;
    for (let i = middle + 1; i <= count; i++) {
      for (const side of [-1, 1]) {
        const mesh = links[middle + (i % 2)].clone();
        links[middle].parent.add(mesh);
        extensions.push(mesh);
      }
    }
    pose();
  }
  function positionLink(mesh, index) {
    place(mesh, index * pitch, low);
    mesh.rotation.z = Math.atan((index * pitch + offset) / curve);
  }
  const limit = 0.155;
  let drag,
    visible = false,
    interactive = false,
    running = false;
  const events = new AbortController();
  const on = (target, type, fn) =>
    target.addEventListener(type, fn, { signal: events.signal });

  function advance(dt) {
    for (const [i, p] of pendulums.entries()) {
      if (!p.landed) continue;
      const left = pendulums[i - 1]?.angle ?? p.angle;
      const right = pendulums[i + 1]?.angle ?? p.angle;
      const coupling = 9 * (left + right - 2 * p.angle);
      const held = drag?.p === p;
      const torque = held
        ? 380 * (drag.angle - p.angle) - 32 * p.speed
        : -36 * Math.sin(p.angle) - 2.55 * p.speed + coupling;
      p.speed += torque * dt;
      const next = p.angle + p.speed * dt;
      p.angle = gsap.utils.clamp(-limit, limit, next);
      if (p.angle !== next) p.speed *= -0.15;
      const load = held ? drag.pull : 0.018 * p.speed * p.speed;
      p.velocity += (100 * (load - p.drop) - 8 * p.velocity) * dt;
      p.drop += p.velocity * dt;
    }
  }

  function pose() {
    const travel = reduced.matches ? 1 : motion.travel;
    offset = (travel - 1) * distance;
    interactive = travel === 1 && motion.fall === 1;
    if (!interactive) drag = previous = null;
    for (const [i, p] of pendulums.entries()) {
      const order = motion.reverse ? pendulums.length - 1 - i : i;
      const fall =
        reduced.matches || motion.fall === 1
          ? 1
          : gsap.utils.clamp(0, 1, (motion.fall - order * 0.17) / 0.66);
      const wasLanded = p.landed;
      p.landed = fall === 1;
      if (p.landed && !wasLanded && !reduced.matches) {
        if (visible) landTag(i);
        p.velocity = 1.45;
        p.speed = [0.62, -0.48, 0.54][i];
        wake();
      }
      if (!p.landed) p.angle = p.speed = p.drop = p.velocity = 0;
      place(p.mesh, p.x, hook);
      p.y = p.mesh.position.y;
      p.mesh.visible = fall > 0;
      p.mesh.rotation.z = p.angle - 0.14 * Math.sin((travel - 1) * Math.PI);
      p.mesh.position.y +=
        (1 - fall * fall) * (camera.top - p.y + 2.6) - p.drop;
    }
    extensions.forEach((mesh, i) =>
      positionLink(mesh, (middle + 1 + Math.floor(i / 2)) * (i % 2 ? 1 : -1)),
    );
    for (const [i, link] of chain.entries()) {
      positionLink(link.mesh, i - middle);
      link.y = link.mesh.position.y;
      link.tilt = link.mesh.rotation.z;
      link.weights.forEach(
        (weight, i) => (link.mesh.position.y -= weight * pendulums[i].drop),
      );
    }
    for (let i = 1; i < chain.length - 1; i++) {
      const a = chain[i - 1],
        b = chain[i + 1];
      chain[i].mesh.rotation.z =
        chain[i].tilt +
        Math.atan2(
          b.mesh.position.y - b.y - (a.mesh.position.y - a.y),
          b.mesh.position.x - a.mesh.position.x,
        );
    }
    render();
  }
  function stop() {
    gsap.ticker.remove(tick);
    running = false;
  }
  function tick(_, ms) {
    const elapsed = Math.min(ms, 50) / 1000;
    const steps = Math.max(1, Math.ceil(elapsed * 120));
    for (let i = 0; i < steps; i++) advance(elapsed / steps);
    let strength = 0;
    for (const p of pendulums)
      strength = Math.max(
        strength,
        Math.abs(p.speed) * 0.6,
        Math.abs(p.velocity) * 0.5,
      );
    if (interactive) rattle(strength);
    if (
      !drag &&
      pendulums.every(
        (p) =>
          Math.abs(p.angle) < 0.0006 &&
          Math.abs(p.speed) < 0.004 &&
          Math.abs(p.drop) < 0.0005 &&
          Math.abs(p.velocity) < 0.003,
      )
    ) {
      for (const p of pendulums) p.angle = p.speed = p.drop = p.velocity = 0;
      stop();
    }
    pose();
  }
  function wake() {
    if (running || !visible || document.hidden || reduced.matches) return;
    running = true;
    gsap.ticker.add(tick);
  }
  function sync() {
    if (!visible || document.hidden || reduced.matches) {
      stop();
      drag = null;
      if (reduced.matches) {
        for (const p of pendulums) p.angle = p.speed = p.drop = p.velocity = 0;
        pose();
      }
      return;
    }
    pose();
    wake();
  }
  const unsubscribe = onSilverChange(reduced, () => {
    if (visible && !running && !document.hidden) render();
  });
  const viewport = new IntersectionObserver((entries) => {
    visible = entries.at(-1).isIntersecting;
    sync();
  });
  viewport.observe(canvas);
  on(document, "visibilitychange", sync);
  on(reduced, "change", sync);

  const ray = new Raycaster();
  function pick(e) {
    if (!interactive) return;
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(
      {
        x: (2 * (e.clientX - box.left)) / box.width - 1,
        y: 1 - (2 * (e.clientY - box.top)) / box.height,
      },
      camera,
    );
    const hit = ray.intersectObjects(hangers, false)[0];
    return hit && pendulums[hit.object.userData.tariff];
  }
  on(stage, "pointerdown", (e) => {
    if (drag || !e.isPrimary || e.button !== 0 || reduced.matches) return;
    const p = pick(e);
    if (!p) return;
    const scale = canvas.clientWidth / (camera.right - camera.left);
    drag = {
      p,
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      start: p.angle,
      angle: p.angle,
      pull: 0,
      scale,
      arm: Math.max(0.85, p.y - ray.ray.origin.y),
    };
    stage.setPointerCapture(e.pointerId);
    wake();
  });
  let previous;
  on(stage, "pointermove", (e) => {
    if (!e.isPrimary || reduced.matches) return;
    if (drag) {
      if (drag.id !== e.pointerId) return;
      drag.angle = gsap.utils.clamp(
        -limit,
        limit,
        drag.start + (e.clientX - drag.x) / (drag.scale * drag.arm),
      );
      drag.pull = gsap.utils.clamp(
        -0.03,
        0.065,
        ((e.clientY - drag.y) / drag.scale) * 0.25 +
          Math.abs(drag.angle) * 0.14,
      );
      return;
    }
    if (e.pointerType !== "mouse") return;
    const p = pick(e);
    if (p && previous && p !== previous.p) {
      const dx = (e.clientX - previous.x) / canvas.clientWidth;
      const dt = Math.max(8, e.timeStamp - previous.time);
      p.speed += gsap.utils.clamp(-1.1, 1.1, (dx * 2200) / dt);
      wake();
    }
    previous = { p, x: e.clientX, time: e.timeStamp };
  });
  on(stage, "pointerleave", () => {
    previous = null;
  });
  function release(e) {
    if (drag?.id !== e.pointerId) return;
    drag = null;
    previous = null;
    wake();
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    on(stage, type, release);
  let previousTravel = motion.travel;
  motion.update = () => {
    const delta = motion.travel - previousTravel;
    previousTravel = motion.travel;
    if (visible && !reduced.matches && delta && Math.abs(delta) < 0.5)
      rattle((Math.abs(delta) * 24) / Math.max(0.1, gsap.ticker.deltaRatio()));
    // The physics ticker already draws each frame once a hook lands.
    if (!running && visible && !document.hidden) pose();
  };
  return {
    layout,
    dispose() {
      motion.update = null;
      stop();
      unsubscribe();
      viewport.disconnect();
      events.abort();
    },
  };
}

export async function mountPrices(stage, motion) {
  const items = [...stage.querySelectorAll("li")];
  const content = stage.parentElement.querySelector(".price-copy");
  const [{ root: modelRoot, links, silver, pitch }] = await Promise.all([
    loadChain(),
    document.fonts.ready,
  ]);
  const scene = new Scene();
  scene.add(modelRoot);
  const hangers = modelRoot.children
    .filter((o) => Number.isInteger(o.userData.tariff))
    .sort((a, b) => a.userData.tariff - b.userData.tariff);
  for (const hanger of hangers) {
    const patterned = hanger.userData.tariff === 2;
    if (patterned) leopardPrint(hanger);
    printTariff(hanger, items[hanger.userData.tariff], patterned);
  }
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  const canvas = renderer.domElement;
  canvas.className =
    "absolute left-0 top-0 h-full w-[var(--chain-width,100%)] drop-shadow-[0_0.45rem_0.45rem_var(--color-decor)]";
  canvas.setAttribute("aria-hidden", "true");
  const studio = new RoomEnvironment();
  const generator = new PMREMGenerator(renderer);
  const light = generator.fromScene(studio);
  scene.environment = light.texture;
  scene.environmentRotation.y = 1.1;
  scene.environmentIntensity = 0.22;
  const key = new PointLight(0xffffff, 24);
  key.position.set(12, 4.5, 7);
  scene.add(key);
  studio.dispose();
  generator.dispose();
  const camera = new OrthographicCamera(-3, 3, 4.08, 1.12, 0.1, 10);
  camera.position.z = 5;
  const span = camera.top - camera.bottom;
  const originalSpacing = hangers[2].position.x - hangers[1].position.x;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const render = () => renderer.render(scene, camera);
  const tagBottom = new Box3().setFromObject(hangers[1]).min.y;
  let suspension;
  function draw() {
    const style = getComputedStyle(stage);
    const headroom = parseFloat(style.paddingTop);
    const tagSpacing = parseFloat(style.getPropertyValue("--tag-spacing"));
    const height = stage.clientHeight - headroom;
    const viewport = stage.clientWidth;
    if (!height || !viewport) return;
    const mobile =
      viewport < 768 &&
      !matchMedia("(orientation: landscape) and (height <= 36rem)").matches;
    controls.hidden = !mobile;
    const spacing = tagSpacing ? 5 * pitch : originalSpacing;
    const contentWidth = content.clientWidth;
    const stageTop = 4.32;
    const unit = tagSpacing
      ? Math.min(
          (contentWidth * tagSpacing) / spacing,
          height / (stageTop - tagBottom + 0.16),
        )
      : Math.min(
          height / span,
          mobile ? Math.min(190, viewport / spacing) : viewport / (3 * spacing),
        );
    // Move the hooks by whole links so they stay attached to the chain.
    const shift = tagSpacing
      ? Math.round((contentWidth * 0.25) / (pitch * unit)) * pitch
      : 0;
    stage.style.setProperty("--tag-offset", shift * unit + "px");
    const width = mobile ? viewport + 2 * spacing * unit : viewport;
    stage.style.setProperty("--chain-width", width + "px");
    stage.style.setProperty(
      "--chain-margin",
      Math.max(0, (width - 3 * spacing * unit) / 2) + "px",
    );
    camera.right = width / (2 * unit);
    camera.left = -camera.right;
    // Keep room below the hooks for the landing bounce at the tighter framing.
    camera.bottom = tagSpacing
      ? stageTop - height / unit
      : 2.6 - height / (2 * unit);
    camera.top = camera.bottom + (height + headroom) / unit;
    camera.updateProjectionMatrix();
    stage.style.setProperty(
      "--tag-clearance",
      (tagBottom - camera.bottom) * unit + "px",
    );
    const ratio = Math.min(3600 / width, Math.max(1.5, devicePixelRatio));
    renderer.setSize(
      Math.round(width * ratio),
      Math.round((height + headroom) * ratio),
      false,
    );
    suspension.layout(headroom / unit, spacing, shift);
  }
  const observer = new ResizeObserver(draw);
  function fallback() {
    suspension?.dispose();
    observer.disconnect();
    silver.dispose();
    renderer.dispose();
    canvas.remove();
    controls.remove();
  }
  const controls = document.createElement("div");
  controls.className =
    "price-options mx-auto flex w-fit shrink-0 items-center justify-center gap-2 max-md:-mt-[3dvh]";
  items.forEach((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className =
      "rounded-full border border-muted px-3 py-2 text-caption engaged:border-ink short-landscape:py-1.5";
    button.textContent = item.firstElementChild.textContent;
    button.onclick = () =>
      stage.scrollTo({
        left: item.offsetLeft + (item.offsetWidth - stage.clientWidth) / 2,
        behavior: reduced.matches ? "instant" : "smooth",
      });
    controls.append(button);
  });
  canvas.addEventListener("webglcontextlost", fallback, { once: true });
  stage.append(canvas);
  stage.after(controls);
  try {
    suspension = suspend(
      stage,
      canvas,
      camera,
      links,
      pitch,
      hangers,
      render,
      reduced,
      motion,
    );
    draw();
    observer.observe(stage);
    observer.observe(content);
  } catch (error) {
    fallback();
    throw error;
  }
}
