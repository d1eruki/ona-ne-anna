import { setupChainAudio } from "./chain-audio.js";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";

import { assets } from "./content/media.json";

const filesByPath = import.meta.glob(
  [
    "/assets/images/{outside,pregnancy,studio}/*.jpg",
    "/assets/images/decor/{hero-body,hero-hand}.png",
    "/assets/images/decor/about-portrait.jpg",
    "/src/assets/admin-content/*.{jpg,jpeg,png,webp,avif}",
  ],
  { eager: true, import: "default" },
);
const photos = Object.fromEntries(
  Object.entries(assets).map(([key, path]) => {
    const image = path.startsWith("https://") ? path : filesByPath["/" + path];
    if (!image) throw new Error("Missing image for " + key);
    return [key, image];
  }),
);
export function setupAnimations(t) {
  const $ = (selector) => document.querySelector(selector);
  const strip = $(".strip");
  const dialog = $("dialog");

  const lightbox = $(".lightbox");
  const genres = document.querySelectorAll("[data-genre]");
  const pad = (n) => String(n).padStart(2, "0");
  const order = [26, 7, 13, 2, 16, 11, 3, 27, 4, 1, 22, 10, 25];
  const studioFile = (n) => `image.home.studio.studio-${pad(n)}`;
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
  const bodyFile = "image.home.hero.handless-body";
  const portraitSizes =
    "(max-height: 32rem) and (orientation: landscape) 96svh, (width < 48rem) min(140vw, 95svh), min(103svh, 102vw)";
  portrait.append(
    picture(
      "image.home.hero.left-hand",
      "",
      "(prefers-reduced-motion: no-preference) 4096px, " + portraitSizes,
    ),
    picture(bodyFile, t("home.hero.bodyAlt"), portraitSizes),
  );
  $(".cover").append(portrait);
  $(".portrait").append(
    picture(
      "image.home.about.portrait",
      t("home.about.portraitAlt"),
      "(max-width:768px) 80vw, 36vw",
      true,
    ),
  );
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  import("./metallic-title.js")
    .then(({ mountTitles }) =>
      mountTitles(document.querySelectorAll(".metallic-title"), reduced),
    )
    .catch((error) => console.warn("3D titles unavailable", error));

  function setupIntro(smoother) {
    const poster = $(".poster");
    const camera = $(".hero-camera");
    const cover = portrait.parentElement;
    const hand = portrait.querySelector("picture");
    const captions = poster.querySelectorAll("h1, .corner-label");
    const controller = new AbortController();
    const chains = { left: 0, right: 0 };
    import("./hero-chains.js")
      .then(({ mountHeroChains }) =>
        mountHeroChains(poster, chains, controller.signal),
      )
      .catch((error) => console.warn("Hero chains unavailable", error));
    let panX, panY, zoom, lensToFade, lensToBottom;
    let blinkTimer;

    function scheduleBlink() {
      if (
        assets[bodyFile] !== "assets/images/decor/hero-body.png" ||
        blinkTimer
      )
        return;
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
    const stop = setupPin(poster, smoother, chains, controller, {
      intro: timeline.scrollTrigger,
    });
    return () => {
      stop.dispose();
      stopBlinking();
      portrait.removeEventListener("animationend", finishBlink);
      poster.classList.remove("is-zooming");
      portrait.style.removeProperty("display");
      camera.style.removeProperty("transform");
      camera.style.removeProperty("transform-origin");
    };
  }

  setupChainAudio();
  gsap.registerPlugin(ScrollTrigger, ScrollSmoother);
  const prices = $(".price-stage");
  const priceSection = $("#prices");
  const priceMotion = { travel: 0, fall: 0 };
  ScrollTrigger.create({
    trigger: prices,
    start: "top bottom+=600",
    once: true,
    onEnter: () =>
      import("./prices.js")
        .then(({ mountPrices }) => mountPrices(prices, priceMotion))
        .then(() => ScrollTrigger.refresh())
        .catch((error) => console.warn("3D prices unavailable", error)),
  });
  const media = gsap.matchMedia();
  const desktopMotion =
    "(min-width: 64rem) and (prefers-reduced-motion: no-preference)";
  const about = $("#about");
  const phrases = gsap.utils.toArray("#about [data-highlight]");
  async function setupPortraitTilt(signal) {
    const { default: VanillaTilt } = await import("vanilla-tilt");
    if (signal.aborted) return;
    // The outer figure keeps its original rotation while the photo tilts.
    const photo = about.querySelector(".portrait");
    VanillaTilt.init(photo, {
      max: 10,
      speed: 800,
      perspective: 800,
      easing: "cubic-bezier(0.23, 1, 0.32, 1)",
      glare: true,
      "max-glare": 0.3,
      gyroscope: true,
      reset: true,
      transition: true,
    });
    signal.addEventListener(
      "abort",
      () => {
        photo.vanillaTilt.destroy();
        photo.querySelector(".js-tilt-glare")?.remove();
      },
      { once: true },
    );
  }
  function setupAbout(smoother) {
    const controller = new AbortController();
    const motion = { travel: 0 };
    ScrollTrigger.create({
      trigger: about,
      start: "top bottom+=600",
      once: true,
      onEnter: () => {
        if (matchMedia(desktopMotion).matches)
          setupPortraitTilt(controller.signal).catch((error) =>
            console.warn("Portrait tilt unavailable", error),
          );
        import("./about-chain.js")
          .then(({ mountAboutChain }) =>
            mountAboutChain(about, motion, controller.signal),
          )
          .catch((error) => console.warn("About chain unavailable", error));
      },
    });
    const highlights = gsap.fromTo(
      phrases,
      { color: "color-mix(in srgb, var(--highlight-color) 0%, currentColor)" },
      {
        color: "color-mix(in srgb, var(--highlight-color) 100%, currentColor)",
        duration: 1,
        stagger: 0.6,
        ease: "none",
        paused: true,
      },
    );
    return setupPin(about, smoother, motion, controller, { highlights });
  }
  function setupPin(
    section,
    smoother,
    motion,
    controller,
    { highlights, intro } = {},
  ) {
    // Leave a margin for fractional scroll positions on either side of the stop.
    const margin = highlights ? 4 : 16;
    let animation, blocker;
    let reading = false;
    let heldAt = 0;
    let departed = 0;
    let releaseAt;
    let navigating = false;
    let lastScroll = 0;
    // The poster already has a pin for the zoom. Reuse its final scroll position.
    const pin = ScrollTrigger.create({
      ...(intro
        ? {
            start: () => intro.end - 1,
            end: () => intro.end + 1,
          }
        : {
            trigger: section,
            start: "center center",
            end: () =>
              "+=" + ((highlights ? innerHeight * 0.75 : 0) + 2 * margin),
            pin: true,
          }),
      onUpdate: update,
      onRefresh: update,
    });
    function arrival(direction, trigger = pin) {
      if (intro) return Math.round(intro.end);
      if (!highlights) return Math.round(trigger.start + margin);
      return direction > 0
        ? Math.ceil(trigger.start + margin)
        : Math.floor(trigger.end - margin);
    }
    function seek(top) {
      if (smoother) smoother.scrollTop(top);
      else window.scrollTo({ top, behavior: "instant" });
    }
    function update(trigger) {
      if (ScrollTrigger.isRefreshing || animation || navigating || dialog.open)
        return;
      if (trigger.direction === departed) return;
      const y = trigger.scroll();
      if (intro && (!intro.end || y < 1)) return;
      const start = arrival(1, trigger);
      const end = arrival(-1, trigger);
      // A single swipe can cross the whole narrow stop between two frames.
      const crossedStop =
        !smoother &&
        !highlights &&
        (trigger.direction > 0
          ? y > trigger.end + 1 && y - trigger.end < innerHeight / 2
          : y < trigger.start - 1 && trigger.start - y < innerHeight / 2);
      if (
        !reading &&
        (intro
          ? Math.abs(y - start) < innerHeight / 2 &&
            (trigger.direction > 0 ? y >= start - 0.5 : y <= start + 0.5)
          : crossedStop || (y > trigger.start + 0.5 && y < trigger.end - 0.5))
      ) {
        const fromTop = highlights
          ? y <= start || (y < end && trigger.direction > 0)
          : trigger.direction > 0;
        const top = fromTop ? start : end;
        if (intro) motion.left = motion.right = fromTop ? 0 : 2;
        else motion.travel = fromTop ? 0 : 2;
        play(top, 1, trigger);
      } else if (reading && highlights) {
        highlights.progress(
          gsap.utils.clamp(0, 1, (y - start) / (end - start)),
        );
      }
    }
    function play(top, target, trigger = pin) {
      // Finish any remaining smoothing before moving the chain.
      highlights?.progress(top === arrival(1, trigger) ? 0 : 1);
      departed = 0;
      heldAt = top;
      blocker = ScrollTrigger.observe({
        type: "wheel,touch",
        preventDefault: true,
        allowClicks: true,
      });
      animation = gsap.timeline({
        onUpdate: () => motion.update?.(),
        onComplete() {
          reading = target === 1;
          if (!reading) {
            departed = target - 1;
            seek(
              intro
                ? releaseAt
                : target === 0
                  ? Math.floor(pin.start)
                  : Math.ceil(pin.end),
            );
          }
          blocker.kill();
          blocker = animation = null;
          lastScroll = 0;
        },
      });
      if (intro) {
        // Enter one strand at a time. Clear both together on the next gesture.
        const first = motion.left === 2 ? "right" : "left";
        const second = first === "left" ? "right" : "left";
        if (target === 1) {
          for (const side of [first, second])
            animation.to(motion, {
              [side]: 1,
              duration: side === "left" ? 0.55 : 0.75,
              ease: "power1.inOut",
            });
        } else {
          animation.to(motion, {
            left: target,
            right: target,
            duration: 0.8,
            ease: "power2.inOut",
          });
        }
      } else {
        if (!highlights && target === 1) {
          motion.reverse = motion.travel === 2;
          motion.fall = 0;
        }
        animation.to(motion, {
          travel: target,
          duration: 1.25,
          ease: "power2.inOut",
        });
        if (!highlights && target === 1)
          animation.to(motion, { fall: 1, duration: 1, ease: "none" });
      }
      seek(top);
    }
    // Use the actual scroll position for gestures, before ScrollSmoother catches up.
    // An overshoot that finishes the text must not also start the departure.
    function guard() {
      if (dialog.open || ScrollTrigger.isRefreshing) return;
      if (animation) {
        if (scrollY !== heldAt) seek(heldAt);
        return;
      }
      if (!reading) return;
      const start = arrival(1),
        end = arrival(-1);
      const now = performance.now();
      const nextGesture = now - lastScroll > 150;
      lastScroll = now;
      const top = gsap.utils.clamp(start, end, scrollY);
      const ready = heldAt === top;
      heldAt = top;
      if (top !== scrollY) {
        if (ready && nextGesture) {
          releaseAt = scrollY;
          play(top, scrollY < start ? 0 : 2);
        } else seek(top);
      }
    }
    // A menu link can jump across the whole pin without visiting this section.
    function navigate(hash) {
      departed = 0;
      navigating = hash !== "#" + section.id;
      if (!navigating) return;
      animation?.kill();
      blocker?.kill();
      animation = blocker = null;
      reading = false;
      if (intro) motion.left = motion.right = 0;
      else motion.travel = 0;
      motion.update?.();
    }
    function resume() {
      navigating = false;
    }
    const { signal } = controller;
    document.addEventListener(
      "click",
      (event) => {
        const link = event.target.closest('a[href^="#"]');
        if (
          link &&
          !event.defaultPrevented &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey &&
          !event.altKey
        )
          navigate(link.hash);
      },
      { signal },
    );
    window.addEventListener("hashchange", () => navigate(location.hash), {
      signal,
    });
    ScrollTrigger.addEventListener("scrollEnd", resume);
    window.addEventListener("scroll", guard, { signal });
    return {
      arrival,
      dispose() {
        controller.abort();
        ScrollTrigger.removeEventListener("scrollEnd", resume);
        blocker?.kill();
        animation?.kill();
      },
    };
  }
  function setupPrices(smoother) {
    priceMotion.travel = priceMotion.fall = 0;
    priceMotion.update?.();
    return setupPin(priceSection, smoother, priceMotion, new AbortController());
  }
  media.add(desktopMotion, () => {
    const smoother = ScrollSmoother.create({
      wrapper: "#smooth-wrapper",
      content: "#smooth-content",
      smooth: 1.1,
    });
    const resetIntro = setupIntro(smoother);
    const chain = setupAbout(smoother);
    const tariffs = setupPrices(smoother);
    // The pin spacer spans both the section and the scroll used to read it.
    const sections = [
      ...document.querySelector("main").children,
      $("#contacts"),
    ];
    const stops = new Map([
      [about, chain],
      [priceSection, tariffs],
    ]);
    const anchorTarget = (target) => stops.get(target)?.arrival(1) ?? target;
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
      // Measure the full scroll range after all section pins have refreshed.
      refreshPriority: -2,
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
          const destination = advance ? target : origin;
          if (advance) {
            for (const [section, stop] of stops) {
              const spacer = section.parentElement;
              const entry =
                spacer.offsetTop +
                (direction > 0
                  ? 0
                  : Math.max(0, spacer.offsetHeight - innerHeight));
              if (destination === entry) return stop.arrival(direction) / max;
            }
          }
          return destination / max;
        },
      },
    });
    return () => {
      events.abort();
      tariffs.dispose();
      chain.dispose();
      resetIntro();
    };
  });
  media.add(
    "(width < 64rem) and (prefers-reduced-motion: no-preference)",
    () => {
      const resetIntro = setupIntro();
      const chain = setupAbout();
      const tariffs = setupPrices();
      return () => {
        tariffs.dispose();
        chain.dispose();
        resetIntro();
      };
    },
  );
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

  const previewRadius = 5;
  let position = 0,
    destination = 0,
    animation,
    drag;
  let coasting = false;
  let suppressPhotoClick = false;
  function wrap(i) {
    const count = strip.children.length;
    return ((i % count) + count) % count;
  }
  function offsetFromCenter(delta) {
    const half = strip.children.length / 2;
    return wrap(delta + half) - half;
  }
  function update() {
    current = wrap(Math.round(position));
    for (const [i, thumb] of Array.from(strip.children).entries()) {
      const distance = offsetFromCenter(i - position);
      thumb.style.setProperty("--distance", distance);
      if (thumb.getAttribute("aria-current") !== String(i === current)) {
        thumb.tabIndex = i === current ? 0 : -1;
        thumb.setAttribute("aria-current", String(i === current));
      }
      const hidden = Math.abs(distance) > previewRadius;
      if (thumb.hidden !== hidden) thumb.hidden = hidden;
    }
  }
  let pendingPreview;
  function move(target, inertial = false) {
    pendingPreview = null;
    collapsePhotos();
    cancelAnimationFrame(animation);
    coasting = inertial;
    destination = target;
    function tick() {
      const delta = destination - position;
      if (reduced.matches || Math.abs(delta) < 0.005) {
        position = destination;
        coasting = false;
      } else {
        position += delta * 0.17;
        animation = requestAnimationFrame(tick);
      }
      update();
    }
    tick();
  }
  let openedSlot = 0;
  let closing = false;
  let openedByKeyboard = false;
  function renderFrame(slot) {
    if (dialog.open) strip.children[openedSlot].style.visibility = "";
    openedSlot = slot;
    strip.children[slot].style.visibility = "hidden";
    const index = slot % collection.length;
    lightbox.replaceChildren(
      picture(
        collection[index],
        label + ", " + t("home.gallery.frame") + " " + (index + 1),
        "100vw",
      ),
    );
    $("dialog output").value = pad(index + 1) + " / " + pad(collection.length);
  }

  // Animate the already decoded preview while the full-size source loads.
  async function zoom(thumb, reverse = false, preview = new Image()) {
    if (reduced.matches) return;
    const source = thumb.querySelector("img");
    if (!source.naturalWidth) return;
    // Measure the flat card and apply its perspective once, on the preview.
    const { x, y, width, height } = thumb.getBoundingClientRect();
    if (!width || !height) return;
    const transform = getComputedStyle(thumb.querySelector("span")).transform;
    const scale = Math.min(
      lightbox.clientWidth / source.naturalWidth,
      lightbox.clientHeight / source.naturalHeight,
    );
    const w = source.naturalWidth * scale,
      h = source.naturalHeight * scale;
    const expanded = {
      transform: "none",
      left: (lightbox.clientWidth - w) / 2 + "px",
      top: (lightbox.clientHeight - h) / 2 + "px",
      width: w + "px",
      height: h + "px",
      objectPosition: "50% 50%",
    };
    // Escape can interrupt the opening animation before the photo fills the screen.
    const opening = lightbox.querySelector(":scope > img");
    if (opening) {
      const frame = getComputedStyle(opening);
      for (const key of Object.keys(expanded)) expanded[key] = frame[key];
      opening.remove();
    }
    const full = lightbox.querySelector("picture");
    const large = full.querySelector("img");
    if (reverse)
      preview.src = large.naturalWidth ? large.currentSrc : source.currentSrc;
    preview.alt = "";
    preview.className = "absolute inset-0";
    lightbox.append(preview);
    const options = {
      duration: reverse ? 340 : 500,
      direction: reverse ? "reverse" : "normal",
      easing: "cubic-bezier(.38,0,.22,1)",
    };
    // Reverse from the current frame if Escape interrupts the opening.
    const currentBackground = getComputedStyle(dialog).backgroundColor;
    for (const motion of dialog.getAnimations()) motion.cancel();
    dialog.animate(
      [
        { backgroundColor: "transparent" },
        {
          backgroundColor: reverse
            ? currentBackground
            : getComputedStyle(dialog).backgroundColor,
        },
      ],
      options,
    );
    // Project both controls around the photo center, keeping their final layout intact.
    const centerX = lightbox.clientWidth / 2;
    const centerY = lightbox.clientHeight / 2;
    const folded = {
      opacity: 0,
      translate: `${x + width / 2 - centerX}px ${y + height / 2 - centerY}px`,
      transform: `${transform === "none" ? "" : transform} scale(${width / w}, ${height / h})`,
    };
    for (const control of dialog.children) {
      if (control === lightbox) continue;
      const origin = `${centerX - control.offsetLeft}px ${centerY - control.offsetTop}px`;
      const style = getComputedStyle(control);
      const visible = {
        opacity: reverse ? style.opacity : 1,
        translate: style.translate,
        transform: style.transform,
      };
      for (const animation of control.getAnimations()) {
        if (animation.id === "gallery-control") animation.cancel();
      }
      control.animate(
        [
          { ...folded, transformOrigin: origin },
          { ...visible, transformOrigin: origin },
        ],
        { ...options, id: "gallery-control" },
      );
    }
    const motion = preview.animate(
      [
        {
          transform,
          left: x + "px",
          top: y + "px",
          width: width + "px",
          height: height + "px",
          objectPosition: "50% 30%",
        },
        expanded,
      ],
      { ...options, fill: "forwards" },
    );
    full.style.visibility = "hidden";
    await motion.finished;
    if (!preview.isConnected) return;
    if (!reverse) {
      // A cached file can be complete before its pixels are ready to paint.
      preview.style.objectFit = "contain";
      try {
        await large.decode();
      } catch {
        // Keep the preview if the full image fails.
        if (!large.naturalWidth) return;
      }
      if (!preview.isConnected) return;
      full.style.visibility = "";
      // Paint the full image underneath before dropping the preview.
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    }
    preview.remove();
  }
  function step(amount) {
    if (closing) return;
    if (dialog.open) {
      const slot = wrap(openedSlot + amount);
      move(destination + offsetFromCenter(slot - destination));
      renderFrame(slot);
    } else move(destination + amount);
  }
  let transition;
  function finishTransition() {
    if (!transition) return;
    for (const motion of transition.motions) motion.cancel();
    strip.style.visibility = "";
    transition.outgoing.remove();
    transition = null;
  }
  reduced.addEventListener("change", finishTransition);

  let expandedPhoto;
  function collapsePhotos() {
    if (!expandedPhoto) return;
    expandedPhoto.classList.remove("expanded");
    expandedPhoto = null;
    for (const sibling of strip.children)
      sibling.style.removeProperty("--push");
  }
  strip.onpointerleave = collapsePhotos;
  strip.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || drag || transition) return;
    const thumb = event.target.closest("button");
    if (thumb) expandPhoto(thumb);
    else collapsePhotos();
  });

  function expandPhoto(thumb) {
    if (expandedPhoto === thumb) return;
    expandedPhoto?.classList.remove("expanded");
    expandedPhoto = thumb;
    const center = Number(thumb.style.getPropertyValue("--distance"));
    for (const sibling of strip.children) {
      const distance = Number(sibling.style.getPropertyValue("--distance"));
      sibling.style.setProperty("--push", Math.sign(distance - center));
    }
    thumb.classList.add("expanded");
  }

  async function animateGenre(outgoing) {
    const motions = [];
    const active = { outgoing, motions };
    transition = active;
    strip.style.visibility = "hidden";
    const previews = strip.querySelectorAll("button:not([hidden]) img");
    await Promise.allSettled(
      Array.from(previews, (image) => {
        image.loading = "eager";
        return image.decode();
      }),
    );
    if (transition !== active) return;
    strip.style.visibility = "";

    for (const row of [outgoing, strip]) {
      const entering = row === strip;
      for (const thumb of row.children) {
        if (thumb.hidden) continue;
        const distance = Number(thumb.style.getPropertyValue("--distance"));
        const center = { translate: "0% 0%", opacity: 1 };
        const edge = {
          translate: entering ? "210% -42%" : "-210% 42%",
          opacity: 0,
        };
        motions.push(
          thumb
            .querySelector("span")
            .animate(entering ? [edge, center] : [center, edge], {
              duration: entering ? 490 : 340,
              delay: (entering ? 315 : 0) + (previewRadius + distance) * 26,
              easing: entering
                ? "cubic-bezier(.18,.76,.25,1)"
                : "cubic-bezier(.5,0,.8,.4)",
              fill: "both",
            }),
        );
      }
    }
    await Promise.allSettled(motions.map((motion) => motion.finished));
    if (transition !== active) return;
    finishTransition();
    // The pointer may have stopped moving while the photos were sliding in.
    const hovered = strip.querySelector("button:hover");
    if (hovered && matchMedia("(hover: hover)").matches) expandPhoto(hovered);
  }

  function selectGenre(button) {
    if (collection.length && button.getAttribute("aria-pressed") === "true")
      return;
    collapsePhotos();
    let outgoing;
    if (transition && !transition.motions.length) {
      // Keep the last visible row when a newer selection supersedes a pending load.
      outgoing = transition.outgoing;
    } else if (collection.length && !reduced.matches) {
      finishTransition();
      outgoing = document.createElement("div");
      outgoing.className = "strip absolute inset-0 m-auto w-full";
      outgoing.inert = true;
      strip.before(outgoing);
      outgoing.append(...strip.children);
    }
    for (const item of genres)
      item.setAttribute("aria-pressed", String(item === button));
    const genre = button.dataset.genre;
    label = button.textContent.trim();
    const files = Object.keys(photos)
      .filter((path) => path.startsWith("image.home." + genre + "."))
      .sort();
    collection = [
      ...new Set([
        ...(genre === "studio" ? order.map(studioFile) : []),
        ...files,
      ]),
    ];
    // Repeat whole sets so the order stays continuous across the wrap point.
    const copies = Math.ceil((2 * previewRadius + 1) / collection.length);
    const slots = copies * collection.length;
    strip.replaceChildren(
      ...Array.from({ length: slots }, (_, slot) => {
        const index = slot % collection.length;
        const file = collection[index];
        const thumb = document.createElement("button");
        thumb.setAttribute(
          "aria-label",
          label + ", " + t("home.gallery.frame") + " " + (index + 1),
        );
        const slide = document.createElement("span");
        slide.append(picture(file, "", "(max-width:768px) 49vw, 22vw", true));
        thumb.append(slide);
        thumb.onclick = async (event) => {
          if (event.detail !== 0 && suppressPhotoClick) return;
          // Leave the card visible until its animated copy is ready.
          const preview = new Image();
          pendingPreview = preview;
          const src = slide.querySelector("img").currentSrc;
          if (!reduced.matches && src) {
            preview.src = src;
            await preview.decode().catch(() => {});
          }
          if (pendingPreview !== preview || thumb.parentElement !== strip)
            return;
          pendingPreview = null;
          openedByKeyboard = event.detail === 0;
          renderFrame(slot);
          ScrollSmoother.get()?.paused(true);
          dialog.showModal();
          if (preview.naturalWidth) zoom(thumb, false, preview);
          collapsePhotos();
        };
        return thumb;
      }),
    );
    position = 0;
    move(0);
    if (outgoing) animateGenre(outgoing);
  }
  for (const button of genres) button.onclick = () => selectGenre(button);
  for (const button of document.querySelectorAll("[data-step]"))
    button.onclick = () => step(Number(button.dataset.step));
  async function closeFrame() {
    if (closing) return;
    closing = true;
    cancelAnimationFrame(animation);
    position = destination;
    update();
    const target = strip.children[openedSlot];
    for (const motion of target.getAnimations({ subtree: true }))
      motion.finish();
    await zoom(target, true);
    if (!openedByKeyboard) {
      target.classList.add("pointer-return");
      target.addEventListener(
        "blur",
        () => target.classList.remove("pointer-return"),
        { once: true },
      );
    }
    target.style.visibility = "";
    dialog.close();
    ScrollSmoother.get()?.paused(false);
    lightbox.replaceChildren();
    target.focus({ preventScroll: true });
    closing = false;
  }
  $(".close").onclick = closeFrame;
  dialog.oncancel = (e) => {
    e.preventDefault();
    closeFrame();
  };
  strip.onkeydown = (event) => event.target.classList.remove("pointer-return");
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") pendingPreview = null;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const rect = strip.getBoundingClientRect();
    if (!dialog.open && (rect.bottom < 0 || rect.top > innerHeight)) return;
    if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
      finishTransition();
      e.preventDefault();
      step(e.key === "ArrowRight" ? 1 : -1);
      if (!dialog.open && strip.contains(document.activeElement))
        strip.children[wrap(destination)].focus({ preventScroll: true });
    }
  });
  // A click follows pointerup, after the drag state has already been cleared.
  function checkPhotoMovement(event) {
    const threshold = event.pointerType === "mouse" ? 4 : 6;
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= threshold)
      suppressPhotoClick = true;
  }
  for (const surface of [strip, lightbox]) {
    surface.onpointerdown = (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      finishTransition();
      if (surface === strip) {
        suppressPhotoClick = coasting;
        if (coasting) {
          cancelAnimationFrame(animation);
          coasting = false;
          surface.setPointerCapture(e.pointerId);
        }
      }
      drag = {
        x: e.clientX,
        y: e.clientY,
        last: e.clientX,
        time: e.timeStamp,
        origin: position,
        velocity: 0,
        moved: false,
      };
    };
    surface.onpointermove = (e) => {
      if (!drag || !e.isPrimary || !e.buttons) return;
      if (surface === strip) checkPhotoMovement(e);
      const dx = drag.x - e.clientX;
      if (!drag.moved && Math.abs(dx) < 6) return;
      if (!drag.moved) {
        surface.setPointerCapture(e.pointerId);
        collapsePhotos();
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
      if (surface === strip) checkPhotoMovement(e);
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
            true,
          );
      } else if (surface === strip && suppressPhotoClick)
        move(Math.round(position));
      drag = null;
    };
    surface.onpointercancel = () => {
      drag = null;
      move(Math.round(position));
    };
  }
  selectGenre(genres[0]);
}
