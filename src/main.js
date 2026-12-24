import "@fontsource-variable/golos-text";
import "ona-gothic";
import "./styles.css";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";

const originals = import.meta.glob(
  [
    "../assets/images/{outside,pregnancy,studio}/*.jpg",
    "../assets/images/decor/{hero-body,hero-hand}.png",
    "../assets/images/decor/about-portrait.jpg",
  ],
  {
    eager: true,
    import: "default",
  },
);
const uploads = import.meta.glob(
  "/src/assets/admin-content/*.{jpg,jpeg,png,webp,avif}",
  { eager: true, import: "default" },
);
const photos = { ...originals };
for (const [file, value] of Object.entries(__ADMIN_IMAGES__)) {
  const replacement = value.startsWith("https://")
    ? value
    : (uploads["/" + value] ?? originals["../" + value]);
  if (!replacement) throw new Error("Missing gallery replacement for " + file);
  photos[file] = replacement;
}
const $ = (selector) => document.querySelector(selector);
const strip = $(".strip");
const dialog = $("dialog");

const lightbox = $(".lightbox");
const genres = document.querySelectorAll("[data-genre]");
const pad = (n) => String(n).padStart(2, "0");
const order = [26, 7, 13, 2, 16, 11, 3, 27, 4, 1, 22, 10, 25];
const studioFile = (n) => `../assets/images/studio/studio-${pad(n)}.jpg`;
let collection = [],
  current = 0,
  label;

function picture(file, alt, sizes, lazy = false) {
  const data = photos[file];
  const frame = document.createElement("picture");
  const img = new Image();
  img.alt = alt;
  if (lazy) img.loading = "lazy";
  if (typeof data !== "string") {
    for (const [format, set] of Object.entries(data.sources)) {
      const source = document.createElement("source");
      source.type = "image/" + format;
      source.sizes = sizes;
      source.srcset = set;
      frame.append(source);
    }
    img.addEventListener(
      "error",
      () => frame.querySelector("source")?.remove(),
      { once: true },
    );
  }
  frame.append(img);
  img.src = typeof data === "string" ? data : data.img.src;
  return frame;
}

const portrait = document.createElement("div");
portrait.className = "hero-portrait";
const bodyFile = "../assets/images/decor/hero-body.png";
const portraitSizes =
  "(max-height: 32rem) and (orientation: landscape) 96svh, (width < 48rem) min(140vw, 95svh), min(103svh, 102vw)";
portrait.append(
  picture(
    "../assets/images/decor/hero-hand.png",
    "",
    "(prefers-reduced-motion: no-preference) 4096px, " + portraitSizes,
  ),
  picture(
    bodyFile,
    "Анна Михайлова в кожаной куртке с телефоном",
    portraitSizes,
  ),
);
$(".cover").append(portrait);
$(".price-image").append(
  picture(
    studioFile(7),
    "Студийный портрет с цветами",
    "(max-width:768px) 88vw,43vw",
    true,
  ),
);
$(".portrait").append(
  picture(
    "../assets/images/decor/about-portrait.jpg",
    "Автопортрет Анны Михайловой",
    "(max-width:768px) 80vw, 36vw",
    true,
  ),
);
const header = $("header");
let previous = 0;
window.addEventListener(
  "scroll",
  () => {
    const y = Math.max(scrollY, 0);
    if (y > 30 && Math.abs(y - previous) < 6) return;
    header.classList.toggle(
      "away",
      y > (reduced.matches ? 0 : innerHeight) + 30 && y > previous,
    );
    previous = y;
  },
  { passive: true },
);

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
import("./metallic-title.js")
  .then(({ mountTitles }) =>
    mountTitles(document.querySelectorAll(".metallic-title"), reduced),
  )
  .catch((error) => console.warn("3D titles unavailable", error));

function setupIntro() {
  const poster = $(".poster");
  const camera = $(".hero-camera");
  const cover = portrait.parentElement;
  const hand = portrait.querySelector("picture");
  const captions = [
    header,
    ...poster.querySelectorAll("[data-content^='hero.']"),
  ];
  let panX, panY, zoom, lensToFade, lensToBottom;
  let blinkTimer;

  function scheduleBlink() {
    if (photos[bodyFile] !== originals[bodyFile] || blinkTimer) return;
    blinkTimer = setTimeout(
      () => {
        blinkTimer = undefined;
        if (!document.hidden && poster.getBoundingClientRect().bottom > 0)
          portrait.classList.add("is-blinking");
        scheduleBlink();
      },
      3000 + Math.random() * 4000,
    );
  }

  function stopBlinking() {
    clearTimeout(blinkTimer);
    blinkTimer = undefined;
    portrait.classList.remove("is-blinking");
  }

  function finishBlink(event) {
    if (event.animationName === "blink")
      portrait.classList.remove("is-blinking");
  }
  portrait.addEventListener("animationend", finishBlink);

  function measureLens() {
    camera.style.transform = "";
    const bounds = camera.getBoundingClientRect();
    const rect = hand.getBoundingClientRect();
    const size = cover.getBoundingClientRect();
    // The upper-right lens in hero-hand.png, including the phone's current tilt.
    const offset = new DOMMatrix(
      getComputedStyle(hand).transform,
    ).transformPoint({
      x: (2339 / 4096 - 0.5) * size.width,
      y: (688 / 3072 - 0.5) * size.height,
    });
    const x = rect.left - bounds.left + rect.width / 2 + offset.x;
    const y = rect.top - bounds.top + rect.height / 2 + offset.y;
    panX = bounds.width / 2 - x;
    panY = bounds.height / 2 - y;
    // The portrait mask starts fading at 80% of the cover height.
    lensToFade = size.top - bounds.top + size.height * 0.8 - y;
    lensToBottom = bounds.height - y;
    const diameter = (size.width * 48) / 4096;
    zoom = (Math.hypot(bounds.width, bounds.height) * 1.2) / diameter;
    camera.style.transformOrigin = x + "px " + y + "px";
  }

  function draw({ progress }) {
    // ScrollSmoother can settle a fraction of a pixel before the end.
    if (progress >= 0.999) {
      poster.classList.remove("is-zooming");
      portrait.style.removeProperty("display");
      camera.style.transform = "";
      scheduleBlink();
      return;
    }
    if (!poster.classList.contains("is-zooming")) {
      stopBlinking();
      poster.classList.add("is-zooming");
      measureLens();
    }
    // Interpolate the zoom logarithmically and ease into the final composition.
    const t = 1 - progress * progress * (3 - 2 * progress);
    const scale = zoom ** t;
    const shiftY = panY * t;
    // Paint both images directly in the cover while the fade is offscreen.
    portrait.style.display =
      lensToFade * scale + shiftY > lensToBottom ? "contents" : "";
    camera.style.transform = `translate(${panX * t}px, ${shiftY}px) scale(${scale})`;
  }

  const timeline = gsap.timeline({
    scrollTrigger: {
      trigger: poster,
      start: "top top",
      end: "+=100%",
      pin: true,
      scrub: true,
      onUpdate: draw,
      onRefresh(self) {
        measureLens();
        draw(self);
      },
    },
  });
  timeline
    .fromTo(
      ".scroll-hint",
      { opacity: 1 },
      { opacity: 0, duration: 0.25, ease: "sine.inOut" },
      0,
    )
    .fromTo(
      document.body,
      { "--grain-opacity": 0 },
      { "--grain-opacity": 0.035, duration: 0.25, ease: "sine.inOut" },
      0,
    )
    .fromTo(
      captions,
      { autoAlpha: 0 },
      { autoAlpha: 1, duration: 0.25, ease: "sine.inOut" },
      0.75,
    );
  return () => {
    stopBlinking();
    portrait.removeEventListener("animationend", finishBlink);
    poster.classList.remove("is-zooming");
    portrait.style.removeProperty("display");
    camera.style.removeProperty("transform");
    camera.style.removeProperty("transform-origin");
  };
}

gsap.registerPlugin(ScrollTrigger, ScrollSmoother);
const media = gsap.matchMedia();
const desktopMotion =
  "(min-width: 64rem) and (prefers-reduced-motion: no-preference)";
const about = $("#about");
const phrases = gsap.utils.toArray("#about [data-highlight]");
function animateHighlights(scrollTrigger) {
  return gsap.timeline({ scrollTrigger }).fromTo(
    phrases,
    { color: "color-mix(in srgb, var(--highlight-color) 0%, currentColor)" },
    {
      color: "color-mix(in srgb, var(--highlight-color) 100%, currentColor)",
      duration: 1,
      stagger: 0.6,
      ease: "none",
    },
  );
}
media.add(desktopMotion, () => {
  const smoother = ScrollSmoother.create({
    wrapper: "#smooth-wrapper",
    content: "#smooth-content",
    smooth: 1.1,
  });
  const resetIntro = setupIntro();
  animateHighlights({
    trigger: about,
    start: "center center",
    end: "+=75%",
    pin: true,
    scrub: true,
  });
  // The pin spacer spans both the section and the scroll used to read it.
  const sections = [...document.querySelector("main").children, $("#contacts")];
  const anchorTarget = (target) =>
    target === about ? about.parentElement : target;
  if (dialog.open) smoother.paused(true);
  // Native fragment navigation can scroll the fixed wrapper independently.
  const events = new AbortController();
  const { signal } = events;
  function followHash() {
    const target = document.getElementById(location.hash.slice(1));
    if (!target) return;
    smoother.wrapper().scrollTop = 0;
    smoother.scrollTo(anchorTarget(target), false, "top top");
  }
  if (document.readyState !== "complete")
    window.addEventListener("load", followHash, { once: true, signal });
  window.addEventListener("hashchange", followHash, { signal });
  document.addEventListener(
    "click",
    (event) => {
      if (
        event.defaultPrevented ||
        event.button ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = event.target.closest('a[href^="#"]');
      if (!link) return;
      const target = document.getElementById(link.hash.slice(1));
      if (!target) return;
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null, "", link.hash);
      smoother.scrollTo(anchorTarget(target), true, "top top");
    },
    { signal },
  );
  // Keep recent travel while the gesture is active. Velocity at rest is zero.
  let lastY = scrollY;
  let lastTime = 0;
  let travel = 0;
  let lastReturn = null;
  let returnedAt = 0;
  const settleMs = 150;
  ScrollTrigger.create({
    scroller: window,
    start: 0,
    end: "max",
    onUpdate(trigger) {
      const now = performance.now();
      const y = trigger.scroll();
      const delta = y - lastY;
      const elapsed = now - lastTime;
      if (elapsed > settleMs || delta * travel < 0) travel = 0;
      travel =
        trigger.getTween(true) || ScrollTrigger.isRefreshing
          ? 0
          : delta + travel * Math.exp(-elapsed / 90);
      lastTime = now;
      lastY = y;
    },
    snap: {
      delay: settleMs / 1000,
      duration: { min: 0.35, max: 0.9 },
      ease: "power2.out",
      // Momentum selects the edge below. Don't project the motion a second time.
      inertia: false,
      onInterrupt() {
        lastReturn = null;
        travel = 0;
      },
      onComplete() {
        if (lastReturn) returnedAt = performance.now();
        travel = 0;
      },
      snapTo(_, trigger) {
        const max = trigger.end;
        const { progress, direction } = trigger;
        if (dialog.open || max <= 0) return progress;
        const y = progress * max;
        // A tall section has two edges with free scrolling between them.
        let before = 0;
        let after = max;
        for (const section of sections) {
          const top = Math.min(section.offsetTop, max);
          if (y < top) {
            after = top;
            break;
          }
          before = top + Math.max(0, section.offsetHeight - innerHeight);
          if (y <= before) return progress;
        }
        const origin = direction > 0 ? before : after;
        const target = direction > 0 ? after : before;
        // A second short gesture after snapping back must let the user leave.
        const repeated =
          lastReturn?.origin === origin &&
          lastReturn.direction === direction &&
          performance.now() - returnedAt < 1500;
        const flick = travel * direction >= innerHeight * 0.2;
        const halfway = Math.abs(y - origin) >= (after - before) / 2;
        const advance = halfway || flick || repeated;
        lastReturn = advance ? null : { origin, direction };
        return (advance ? target : origin) / max;
      },
    },
  });
  return () => {
    events.abort();
    resetIntro();
  };
});
media.add("(width < 64rem) and (prefers-reduced-motion: no-preference)", () => {
  const resetIntro = setupIntro();
  animateHighlights({
    trigger: about,
    start: "top top",
    endTrigger: phrases.at(-1),
    end: "bottom 45%",
    scrub: 0.25,
  });
  return resetIntro;
});
media.add("(prefers-reduced-motion: reduce)", () => {
  gsap.set(phrases, { color: "var(--highlight-color)" });
});

const anchorSections = [
  ...document.querySelectorAll("main section[id], #contacts"),
];
function syncSectionHash() {
  if (dialog.open) return;
  const center = innerHeight / 2 + 12;
  const footer = anchorSections.at(-1);
  // On tall phones the footer can be shorter than half the viewport.
  const active =
    footer.getBoundingClientRect().bottom <= innerHeight + 1
      ? footer
      : anchorSections.findLast(
          (section) => section.getBoundingClientRect().top <= center,
        );
  const hash = active ? "#" + active.id : "";
  if (location.hash !== hash)
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search + hash,
    );
}

window.addEventListener(
  "load",
  () => {
    // Resolve the incoming anchor before tracking the visible section.
    if (!ScrollSmoother.get() && location.hash && !scrollY)
      document
        .getElementById(location.hash.slice(1))
        ?.scrollIntoView({ behavior: "instant" });
    // Read positions after ScrollSmoother and pinned sections have rendered.
    const afterRender = () => requestAnimationFrame(syncSectionHash);
    ScrollTrigger.create({
      start: 0,
      end: "max",
      onUpdate: afterRender,
      onRefresh: afterRender,
    });
  },
  { once: true },
);

let position = 0,
  destination = 0,
  animation,
  drag;
const wrap = (i) =>
  ((i % collection.length) + collection.length) % collection.length;
function update() {
  current = wrap(Math.round(position));
  for (const [i, thumb] of Array.from(strip.children).entries()) {
    const distance =
      wrap(i - position + collection.length / 2) - collection.length / 2;
    thumb.style.setProperty("--distance", distance);
    if (thumb.getAttribute("aria-current") !== String(i === current)) {
      thumb.tabIndex = i === current ? 0 : -1;
      thumb.setAttribute("aria-current", String(i === current));
    }
    const hidden = Math.abs(distance) > 5;
    if (thumb.hidden !== hidden) thumb.hidden = hidden;
  }
}
function move(target) {
  strip.classList.remove("expanded");
  cancelAnimationFrame(animation);
  destination = target;
  function tick() {
    const delta = destination - position;
    if (reduced.matches || Math.abs(delta) < 0.005) position = destination;
    else {
      position += delta * 0.17;
      animation = requestAnimationFrame(tick);
    }
    update();
  }
  tick();
}
let openedIndex = 0;
let closing = false;
function renderFrame(index) {
  openedIndex = index;
  lightbox.replaceChildren(
    picture(collection[index], label + ", кадр " + (index + 1), "100vw"),
  );
  $("dialog output").value = pad(index + 1) + " / " + pad(collection.length);
}

// Animate the already decoded preview while the full-size source loads.
async function zoom(thumb, reverse = false) {
  if (reduced.matches) return;
  const source = thumb.querySelector("img");
  if (!source.naturalWidth) return;
  const { x, y, width, height } = source.getBoundingClientRect();
  if (!width || !height) return;
  const scale = Math.min(
    lightbox.clientWidth / source.naturalWidth,
    lightbox.clientHeight / source.naturalHeight,
  );
  const w = source.naturalWidth * scale,
    h = source.naturalHeight * scale;
  const preview = new Image();
  const full = lightbox.querySelector("picture");
  const large = full.querySelector("img");
  preview.src =
    reverse && large.naturalWidth ? large.currentSrc : source.currentSrc;
  preview.alt = "";
  preview.className = "absolute inset-0";
  lightbox.append(preview);
  const options = {
    duration: reverse ? 340 : 500,
    direction: reverse ? "reverse" : "normal",
    easing: "cubic-bezier(.38,0,.22,1)",
  };
  dialog.animate(
    [{ backgroundColor: "transparent" }, { backgroundColor: "#090909" }],
    options,
  );
  const motion = preview.animate(
    [
      {
        left: x + "px",
        top: y + "px",
        width: width + "px",
        height: height + "px",
        objectPosition: "50% 30%",
      },
      {
        left: (lightbox.clientWidth - w) / 2 + "px",
        top: (lightbox.clientHeight - h) / 2 + "px",
        width: w + "px",
        height: h + "px",
        objectPosition: "50% 50%",
      },
    ],
    options,
  );
  full.style.visibility = "hidden";
  await motion.finished;
  if (!reverse && !large.complete) {
    preview.style.objectFit = "contain";
    await large.decode().catch(() => {});
  }
  full.style.visibility = "";
  preview.remove();
}
function step(amount) {
  if (closing) return;
  if (dialog.open) {
    const index = wrap(openedIndex + amount);
    move(
      destination +
        wrap(index - wrap(destination) + collection.length / 2) -
        collection.length / 2,
    );
    renderFrame(index);
  } else move(destination + amount);
}
function selectGenre(button) {
  for (const item of genres)
    item.setAttribute("aria-pressed", String(item === button));
  const genre = button.dataset.genre;
  label = button.textContent.trim();
  const files = Object.keys(photos)
    .filter((path) => path.includes("/" + genre + "/"))
    .sort();
  collection = [
    ...new Set([
      ...(genre === "studio" ? order.map(studioFile) : []),
      ...files,
    ]),
  ];
  strip.replaceChildren(
    ...collection.map((file, index) => {
      const thumb = document.createElement("button");
      thumb.setAttribute("aria-label", label + ", кадр " + (index + 1));
      const slide = document.createElement("span");
      slide.append(picture(file, "", "(max-width:768px) 49vw, 22vw", true));
      thumb.append(slide);
      thumb.onpointerenter = (e) => {
        if (e.pointerType === "mouse" && !drag) {
          for (const sibling of strip.children) {
            const direction = Math.sign(
              Number(sibling.style.getPropertyValue("--distance")) -
                Number(thumb.style.getPropertyValue("--distance")),
            );
            sibling.style.setProperty("--push", direction);
          }
          strip.classList.add("expanded");
        }
      };
      thumb.onpointerleave = () => strip.classList.remove("expanded");
      thumb.onclick = () => {
        renderFrame(index);
        dialog.showModal();
        zoom(thumb);
      };
      return thumb;
    }),
  );
  position = 0;
  move(0);
}
for (const button of genres) button.onclick = () => selectGenre(button);
for (const button of document.querySelectorAll("[data-step]"))
  button.onclick = () => step(Number(button.dataset.step));
async function closeFrame() {
  if (closing) return;
  closing = true;
  const target = strip.children[openedIndex];
  if (!lightbox.querySelector(":scope > img")) await zoom(target, true);
  dialog.close();
  lightbox.replaceChildren();
  target.focus({ preventScroll: true });
  closing = false;
}
$(".close").onclick = closeFrame;
dialog.oncancel = (e) => {
  e.preventDefault();
  closeFrame();
};
document.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const rect = strip.getBoundingClientRect();
  if (!dialog.open && (rect.bottom < 0 || rect.top > innerHeight)) return;
  if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
    e.preventDefault();
    step(e.key === "ArrowRight" ? 1 : -1);
    if (!dialog.open && strip.contains(document.activeElement))
      strip.children[wrap(destination)].focus({ preventScroll: true });
  }
});
for (const surface of [strip, lightbox]) {
  surface.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    drag = {
      x: e.clientX,
      last: e.clientX,
      time: e.timeStamp,
      origin: position,
      velocity: 0,
      moved: false,
    };
  };
  surface.onpointermove = (e) => {
    if (!drag || !e.isPrimary || !e.buttons) return;
    const dx = drag.x - e.clientX;
    if (!drag.moved && Math.abs(dx) < 6) return;
    if (!drag.moved) {
      surface.setPointerCapture(e.pointerId);
      strip.classList.remove("expanded");
      cancelAnimationFrame(animation);
      drag.moved = true;
    }
    const stride = strip.children[current].offsetWidth;
    drag.velocity =
      (drag.last - e.clientX) / Math.max(8, e.timeStamp - drag.time) / stride;
    drag.time = e.timeStamp;
    drag.last = e.clientX;
    if (!dialog.open) {
      position = drag.origin + dx / stride;
      update();
    }
  };
  surface.onpointerup = (e) => {
    if (!drag || !e.isPrimary) return;
    if (drag.moved) {
      if (dialog.open) {
        if (Math.abs(drag.x - e.clientX) > 35)
          step(Math.sign(drag.x - e.clientX));
        else move(destination);
      } else
        move(
          Math.round(
            position +
              (e.timeStamp - drag.time < 90
                ? Math.max(-3, Math.min(3, drag.velocity * 165))
                : 0),
          ),
        );
    }
    drag = null;
  };
  surface.onpointercancel = () => {
    drag = null;
    move(Math.round(position));
  };
}
selectGenre(genres[0]);
