import { audioContext, setupChainAudio } from "./chain-audio.js";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { InertiaPlugin } from "gsap/InertiaPlugin";

import { imageAlt } from "./i18n.js";
import { assets } from "./content/media.json";
import trackBeats from "./track-beats.json";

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
const nextFrame = () =>
  new Promise((resolve) => requestAnimationFrame(resolve));

async function revealPage(reduced, titles, scenes) {
  const root = document.documentElement;
  const loader = document.getElementById("preloader");
  const fill = loader.querySelector(".logo-fill");
  function progress(fraction) {
    return gsap.to(fill, {
      "--unfilled": 100 * (1 - fraction) + "%",
      duration: reduced.matches ? 0 : 0.24,
      overwrite: true,
    });
  }

  progress(1 / 3);
  if (document.readyState !== "complete")
    await new Promise((resolve) =>
      window.addEventListener("load", resolve, { once: true }),
    );
  await document.fonts.ready;
  await nextFrame();
  if (!root.hasAttribute("data-loading")) return;

  // Only wait for the section the visitor actually sees after anchor restoration.
  const section =
    document.querySelector("main section[id]:target, footer:target") ??
    document.querySelector(".poster");
  const images = [...section.querySelectorAll("img")].filter((image) => {
    const rect = image.getBoundingClientRect();
    return (
      !image.hidden && rect.width && rect.right > 0 && rect.left < innerWidth
    );
  });
  await Promise.allSettled(
    images.map((image) => {
      image.loading = "eager";
      return image.decode();
    }),
  );
  progress(2 / 3);
  const [silver] = await Promise.all([titles, scenes.get(section)]);
  const title = section.querySelector(".metallic-title");
  await nextFrame();
  if (!root.hasAttribute("data-loading")) return;
  await progress(1);
  // Let the initial resize observer release stale frames before painting
  // the heading, which can still be outside the zoomed viewport.
  if (title) silver?.paintTitle(title);
  if (!reduced.matches && root.hasAttribute("data-loading")) {
    const logo = loader.querySelector("canvas");
    const fadePage = scrollY > 0 || !section.matches(".poster");
    const finish = gsap.timeline();
    if (silver?.paintLogo(logo, loader.querySelector("#ona-mark"))) {
      finish.to(logo, { opacity: 1, duration: 0.32, ease: "sine.inOut" });
      const hint = document.querySelector(".scroll-hint canvas");
      hint.getContext("2d").drawImage(logo, 0, 0);
    }
    if (fadePage)
      finish.to(loader, { opacity: 0, duration: 0.32, ease: "power2.in" });
    await finish;
  }
  root.removeAttribute("data-loading");
}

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
    current = 0;

  function picture(file, sizes, lazy = false) {
    const data = photos[file];
    const frame = document.createElement("picture");
    frame.dataset.content = file;
    const img = new Image();
    img.alt = imageAlt(file, document.documentElement.lang);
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
  portrait.className =
    "hero-portrait absolute inset-0 [&>picture]:absolute [&>picture]:inset-0 [&.is-blinking]:after:animate-blink";
  const bodyFile = "image.home.hero.handless-body";
  const portraitSizes =
    "(max-height: 32rem) and (orientation: landscape) 96svh, (width < 48rem) min(140vw, 95svh), min(103svh, 102vw)";
  const zoomSizes =
    "(prefers-reduced-motion: no-preference) 4096px, " + portraitSizes;
  // The phone can move across the small lash cover.
  const hand = picture("image.home.hero.left-hand", zoomSizes);
  hand.className =
    "z-1 origin-[63%_45%] animate-phone [translate:-0.22%_0.48%]";
  portrait.append(hand, picture(bodyFile, zoomSizes));
  $(".cover").append(portrait);
  $(".portrait").append(
    picture("image.home.about.portrait", "(max-width:768px) 80vw, 36vw", true),
  );
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const scenes = new Map();
  const titles = import("./metallic-title.js")
    .then(({ mountTitles }) =>
      mountTitles(document.querySelectorAll(".metallic-title"), reduced),
    )
    .catch((error) => console.warn("3D titles unavailable", error));

  function setupIntro(seek) {
    const poster = $(".poster");
    const camera = $(".hero-camera");
    const cover = portrait.parentElement;
    const logo = $('[data-content-group="logo"]');
    const controller = new AbortController();
    let framing, lens, zoom, fadeY, halfHeight;
    const canBlink = assets[bodyFile] === "assets/images/decor/hero-body.png";
    let blinkTimer, transition, flash;

    function scheduleBlink() {
      if (!canBlink || blinkTimer) return;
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

    function flashOnBlink(event) {
      if (event.animationName !== "blink" || !transition?.paused()) return;
      // Peak as the eyelids close, then fade through the start of the zoom.
      flash = gsap
        .timeline()
        .fromTo(
          hand,
          { "--flash": 0, "--rays": 0 },
          { "--flash": 1, "--rays": 1, duration: 0.045, ease: "power2.in" },
          0.075,
        )
        .to(
          hand,
          {
            "--flash": 0,
            duration: 0.48,
            ease: "power2.out",
            clearProps: "--flash",
          },
          0.17,
        )
        .to(
          hand,
          {
            "--rays": 0,
            duration: 0.62,
            ease: "power1.out",
            clearProps: "--rays",
          },
          "<",
        );
    }
    portrait.addEventListener("animationstart", flashOnBlink, {
      signal: controller.signal,
    });

    function finishBlink(event) {
      if (event.animationName !== "blink") return;
      portrait.classList.remove("is-blinking");
      if (transition?.paused()) transition.play();
    }
    for (const type of ["animationend", "animationcancel"])
      portrait.addEventListener(type, finishBlink, {
        signal: controller.signal,
      });

    function measureLens(refresh) {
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
      lens = { x: bounds.width / 2 - x, y: bounds.height / 2 - y };
      // Keep the close-up framing independent of the phone's current pose.
      if (refresh || !framing) {
        // The fixed logo shares the camera pivot until the hero is fully visible.
        logo.style.transformOrigin = `${bounds.width / 2 - logo.offsetLeft}px ${bounds.height / 2}px`;
        framing = lens;
        const diameter = (size.width * 48) / 4096;
        zoom = (Math.hypot(bounds.width, bounds.height) * 1.2) / diameter;
      }
      halfHeight = bounds.height / 2;
      fadeY = size.top - bounds.top + size.height * 0.8 - halfHeight;
    }

    // Leave room for both the face and phone on narrow screens.
    const closeProgress = () => (innerWidth < innerHeight ? 0.68 : 0.65);

    function draw({ progress }, refresh = false) {
      // Allow for fractional scroll positions as the camera settles.
      const approaching = progress < closeProgress() - 0.002;
      const freeze = approaching && !poster.classList.contains("is-zooming");
      poster.classList.toggle("is-zooming", approaching);
      // Sample the lens only after the moving phone and portrait have stopped.
      if (freeze || refresh) measureLens(refresh);
      if (progress >= 0.999) {
        scheduleBlink();
        portrait.style.removeProperty("display");
        camera.style.transform = logo.style.transform = "";
        return;
      }
      if (blinkTimer) stopBlinking();
      // Interpolate the zoom logarithmically and ease into the final composition.
      const t = 1 - progress * progress * (3 - 2 * progress);
      const scale = zoom ** t;
      // Blend toward the measured lens over the first part of the zoom.
      // Scaling around the viewport center keeps the pivot continuous.
      const align = gsap.utils.clamp(0, 1, (closeProgress() - progress) / 0.2);
      const blend = align * align * (3 - 2 * align);
      const travel = scale - 1 + t;
      const shiftX = gsap.utils.interpolate(framing.x, lens.x, blend) * travel;
      const shiftY = gsap.utils.interpolate(framing.y, lens.y, blend) * travel;
      // Paint both images directly in the cover while the fade is offscreen.
      portrait.style.display =
        fadeY * scale + shiftY > halfHeight ? "contents" : "";
      camera.style.transform =
        logo.style.transform = `translate(${shiftX}px, ${shiftY}px) scale(${scale})`;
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
          draw(self, true);
        },
      },
    });
    timeline
      .fromTo(
        camera,
        { "--zoom-depth": 1 },
        { "--zoom-depth": 0, duration: 0.4, ease: "none" },
        0.6,
      )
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
      );
    const intro = timeline.scrollTrigger;
    const end = () => Math.round(intro.end);
    const close = () => Math.round(end() * closeProgress());
    function step(target, done) {
      const y = scrollY;
      const blinkFirst = canBlink && y === close() && target === end();
      if (blinkFirst) portrait.classList.add("is-blinking");
      const position = { top: y };
      transition = gsap.to(position, {
        paused:
          blinkFirst &&
          getComputedStyle(portrait, "::after").animationName === "blink",
        top: target,
        duration: 0.95,
        ease: "power2.inOut",
        onUpdate() {
          const top = Math.round(position.top);
          if (top === scrollY) return;
          seek(top);
        },
        onComplete() {
          transition = null;
          done();
        },
      });
    }

    function cancel() {
      transition?.kill();
      transition = null;
      flash?.kill();
      hand.style.removeProperty("--flash");
      hand.style.removeProperty("--rays");
    }
    return {
      end,
      close,
      step,
      cancel,
      dispose() {
        controller.abort();
        cancel();
        stopBlinking();
        poster.classList.remove("is-zooming");
        portrait.style.removeProperty("display");
        camera.style.removeProperty("transform");
        logo.style.removeProperty("transform");
        logo.style.removeProperty("transform-origin");
      },
    };
  }

  setupChainAudio();
  gsap.registerPlugin(ScrollTrigger, InertiaPlugin);
  const prices = $(".price-stage");
  const priceSection = $("#prices");
  const priceMotion = { travel: 0, fall: 0 };
  ScrollTrigger.create({
    // Prepare the 3D stage before the first phrase, outside the reading steps.
    trigger: priceSection,
    start: "top bottom+=100%",
    once: true,
    onEnter: () =>
      scenes.set(
        priceSection,
        import("./prices.js")
          .then(({ mountPrices }) => mountPrices(prices, priceMotion))
          .then(() => ScrollTrigger.refresh())
          .catch((error) => console.warn("3D prices unavailable", error)),
      ),
  });
  const media = gsap.matchMedia();
  const desktopMotion =
    "(min-width: 64rem) and (prefers-reduced-motion: no-preference)";
  const about = $("#about");
  const track = about.querySelector("audio");
  const card = about.querySelector("figure");
  const photo = card.querySelector(".portrait img");
  const portraitZoom = card.querySelector(".portrait-zoom");
  const trackVolume = 0.3;
  track.volume = trackVolume;

  function syncPortrait() {
    portraitZoom.style.setProperty(
      "--portrait-image",
      `url("${photo.currentSrc}")`,
    );
  }
  photo.addEventListener("load", syncPortrait);
  if (photo.complete && photo.naturalWidth) syncPortrait();

  function distort(amount) {
    if (!amount || !photo.naturalWidth) {
      if (!portraitZoom.hidden) portraitZoom.hidden = true;
      return;
    }
    // Keep all three channels inside the crop as they separate from the center.
    const spread = 0.018 * amount;
    portraitZoom.style.scale = String(1 + 0.055 * amount);
    portraitZoom.firstElementChild.style.scale = String(1 + spread);
    portraitZoom.lastElementChild.style.scale = String(1 - spread);
    portraitZoom.style.filter = `blur(${1.2 * amount}px)`;
    if (portraitZoom.hidden) portraitZoom.hidden = false;
  }
  track.addEventListener("pause", () => distort(0));

  let analyser, bassBins;
  let bass = 0;
  let pulse = 0;
  let manualTrack = false;
  card.querySelector("button").addEventListener("click", () => {
    manualTrack = true;
  });

  // The clip's bass hits are measured in milliseconds from the start of the file.
  function beat(_, elapsed) {
    if (track.paused || reduced.matches || document.hidden) {
      distort(0);
      bass = 0;
      pulse *= Math.exp(-elapsed / 65);
      if (pulse < 0.0002) {
        card.style.removeProperty("scale");
        gsap.ticker.remove(beat);
        return;
      }
    } else {
      const time = track.currentTime * 1000;
      // Follow quieter bass between hits without changing the mapped peaks.
      if (analyser) {
        analyser.getFloatFrequencyData(bassBins);
        let peak = -Infinity;
        for (let i = 1; i < bassBins.length; i++)
          peak = Math.max(peak, bassBins[i]);
        const level = gsap.utils.clamp(
          0,
          1,
          (peak - 20 * Math.log10(track.volume || 1) + 50) / 32,
        );
        const response = level > bass ? 45 : 140;
        bass += (level - bass) * (1 - Math.exp(-elapsed / response));
      }
      const index = trackBeats.findLastIndex((item) => item.ms <= time);
      const hit = trackBeats[index];
      pulse = 0.015 * bass;
      if (hit) {
        const age = time - hit.ms;
        const attack = Math.min(1, age / 25);
        const release = Math.max(0, 1 - Math.max(0, age - 55) / 100);
        distort(hit.strength ** 2 * attack * release);
        const next = trackBeats[index + 1];
        const duration = next ? Math.min(440, next.ms - hit.ms) : 440;
        const envelope =
          age < 30
            ? age / 30
            : Math.max(0, (duration - age) / (duration - 30)) ** 2;
        pulse += (0.06 * hit.strength - pulse) * envelope;
      } else distort(0);
    }
    card.style.scale = String(1 + pulse);
  }

  track.addEventListener("playing", async () => {
    if (!reduced.matches) gsap.ticker.add(beat);
    const context = audioContext();
    if (!context) return;
    if (context.state !== "running") {
      try {
        await context.resume();
      } catch (error) {
        console.warn("Audio analysis unavailable", error);
        return;
      }
    }
    if (!analyser && !track.paused && context.state === "running") {
      analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.25;
      bassBins = new Float32Array(
        Math.ceil((150 * analyser.fftSize) / context.sampleRate),
      );
      const output = context.createGain();
      // Some mobile browsers ignore HTMLMediaElement.volume.
      output.gain.value = track.volume === 1 ? trackVolume : 1;
      context
        .createMediaElementSource(track)
        .connect(analyser)
        .connect(output)
        .connect(context.destination);
    }
  });

  function startTrack() {
    // The card handles its own click before it bubbles to the section.
    if (manualTrack || document.hidden || !track.paused) return;
    track.play().catch((error) => {
      if (error.name === "NotAllowedError" && !manualTrack) {
        about.addEventListener("click", startTrack, { once: true });
      } else if (error.name !== "AbortError") {
        console.warn("Track playback unavailable", error);
      }
    });
  }

  function stopTrack() {
    about.removeEventListener("click", startTrack);
    manualTrack = false;
    track.pause();
    if (track.currentTime) track.currentTime = 0;
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) track.pause();
  });
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && !track.paused) stopTrack();
  }).observe(about);

  const phrases = gsap.utils.toArray("#about [data-highlight]");
  async function setupPortraitTilt(signal) {
    const { default: VanillaTilt } = await import("vanilla-tilt");
    if (signal.aborted) return;
    VanillaTilt.init(card, {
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
        card.vanillaTilt.destroy();
        card.querySelector(".js-tilt-glare")?.remove();
      },
      { once: true },
    );
  }
  function setupAbout(signal) {
    const caption = card.querySelector(".track-caption");
    function placeCaption() {
      // A tall pinned section can put the controls above the viewport.
      const top = (innerHeight - about.offsetHeight) / 2 + card.offsetTop;
      const tilt = (card.offsetWidth * Math.sin(Math.PI / 30)) / 2;
      const inset = caption.offsetHeight + tilt - top;
      const overlay = inset > 0;
      caption.toggleAttribute("data-overlay", overlay);
      caption.style.top = overlay ? Math.max(0, tilt + 8 - top) + "px" : "";
    }
    ScrollTrigger.addEventListener("refresh", placeCaption);
    signal.addEventListener(
      "abort",
      () => {
        ScrollTrigger.removeEventListener("refresh", placeCaption);
        caption.removeAttribute("data-overlay");
        caption.style.removeProperty("top");
      },
      { once: true },
    );
    placeCaption();
    const motion = { travel: 0 };
    ScrollTrigger.create({
      trigger: about,
      start: "top bottom+=600",
      once: true,
      onEnter: () => {
        if (matchMedia(desktopMotion).matches)
          setupPortraitTilt(signal).catch((error) =>
            console.warn("Portrait tilt unavailable", error),
          );
        scenes.set(
          about,
          import("./about-chain.js")
            .then(({ mountAboutChain }) =>
              mountAboutChain(about, motion, signal),
            )
            .catch((error) => console.warn("About chain unavailable", error)),
        );
      },
    });
    const highlights = gsap.fromTo(
      phrases,
      { "--highlight": "0%" },
      {
        "--highlight": "100%",
        duration: 0.24,
        stagger: { amount: 0.56 },
        ease: "sine.inOut",
        paused: true,
      },
    );
    return setupPin(about, motion, highlights);
  }

  function setupPin(section, motion, highlights) {
    const margin = highlights ? 4 : 16;
    const pin = ScrollTrigger.create({
      trigger: section,
      start: "center center",
      end: () => "+=" + ((highlights ? innerHeight * 0.75 : 0) + 2 * margin),
      pin: true,
    });
    function position(direction) {
      if (!highlights) return Math.round(pin.start + margin);
      return direction > 0
        ? Math.ceil(pin.start + margin)
        : Math.floor(pin.end - margin);
    }
    function reset(direction) {
      motion.travel = direction > 0 ? 0 : 2;
      highlights?.pause().progress(direction > 0 ? 0 : 1, true);
      motion.update?.();
    }
    function animate(entering, direction) {
      if (entering) {
        reset(direction);
        if (!highlights) {
          motion.reverse = direction < 0;
          motion.fall = 0;
        }
      }
      const animation = gsap.timeline({ onUpdate: () => motion.update?.() });
      animation.to(motion, {
        travel: entering ? 1 : direction > 0 ? 2 : 0,
        duration: 1.25,
        ease: "power2.inOut",
      });
      if (!highlights && entering)
        animation.to(motion, { fall: 1, duration: 1, ease: "none" });
      return animation;
    }
    return { section, pin, position, reset, animate, highlights };
  }

  function setupNavigation() {
    const events = new AbortController();
    const { signal } = events;
    const intro = setupIntro(seek);
    const chain = setupAbout(signal);
    const tariffs = setupPin(priceSection, priceMotion);
    const pins = [chain, tariffs];
    const gallery = $("#portfolio");
    const footer = $("#contacts");

    function parallax(target, property, from, to, start, end) {
      gsap.fromTo(
        target,
        { [property]: from },
        {
          [property]: to,
          ease: "none",
          scrollTrigger: { trigger: target, start, end, scrub: true },
        },
      );
    }
    parallax($(".hero-camera"), "--exit-depth", 0, 1, intro.end, () =>
      sectionTop(gallery),
    );
    parallax(gallery, "--depth", 1, -1, "top bottom", "bottom top");
    parallax(footer, "--depth", 1, 0, "top bottom", "max");
    // Keep both offsets at zero while the section is pinned.
    for (const { section, pin } of pins) {
      parallax(
        section,
        "--enter-depth",
        1,
        0,
        () => pin.start - innerHeight,
        () => pin.start,
      );
      parallax(
        section,
        "--exit-depth",
        0,
        -1,
        () => pin.end,
        () => pin.end + innerHeight,
      );
    }

    let active,
      destination,
      scene,
      scrollTween,
      busy = false;
    let travelDirection = 1,
      dragging = false;

    function seek(top) {
      const y = Math.round(top);
      if (y !== scrollY) window.scrollTo({ top: y, behavior: "instant" });
    }
    function sectionTop(element) {
      return element.getBoundingClientRect().top + scrollY;
    }

    // Store the destination as a live measurement, not a pre-resize pixel offset.
    function stops() {
      const points = [];
      function add(measure, pin) {
        const resolve = () =>
          Math.min(Math.round(measure()), ScrollTrigger.maxScroll(window));
        const top = resolve();
        if (!points.length || top > points.at(-1).top + 1)
          points.push({ top, resolve, pin });
      }
      function addSection(element) {
        add(() => sectionTop(element));
        add(() => sectionTop(element) + element.offsetHeight - innerHeight);
      }
      add(() => 0);
      add(intro.close);
      add(intro.end);
      addSection(gallery);
      for (const item of pins) {
        const extra = () => (item.section.offsetHeight - innerHeight) / 2;
        if (extra() > 16) add(() => item.pin.start - extra());
        add(() => item.position(1), item);
        if (item.highlights) add(() => item.position(-1), item);
        if (extra() > 16) add(() => item.pin.end + extra());
      }
      addSection(footer);
      return points;
    }

    function align() {
      if (destination && !busy && !dialog.open && !scrollTween)
        seek(destination());
    }
    ScrollTrigger.addEventListener("refresh", align);

    function finish() {
      busy = false;
      align();
    }
    function interrupt() {
      scrollTween?.kill();
      scrollTween = null;
      destination = null;
    }
    // The departure and the move belong to one gesture. Only the scene's
    // completion can start the move. Further input never queues another one.
    function leave(direction, move) {
      if (!active) return move();
      busy = true;
      if (active === chain) stopTrack();
      scene = active.animate(false, direction);
      active = null;
      scene.eventCallback("onComplete", () => {
        busy = false;
        move();
      });
    }
    function arrive(point, direction) {
      scrollTween = null;
      destination = point.resolve;
      align();
      if (!point.pin || active === point.pin) return;
      scene?.kill();
      active = point.pin;
      if (active.highlights)
        direction = point.top === active.position(1) ? 1 : -1;
      busy = true;
      scene = active.animate(true, direction);
      scene.eventCallback("onComplete", () => {
        finish();
        if (active === chain) startTrack();
      });
    }

    // A flick can cross ordinary sections but must land at each pinned scene.
    function bounds() {
      const prices = tariffs.position(1);
      if (scrollY >= prices)
        return { min: prices, max: ScrollTrigger.maxScroll(window) };
      if (scrollY >= chain.position(-1) - 1)
        return { min: chain.position(-1), max: prices };
      return { min: intro.end(), max: chain.position(1) };
    }
    function snap() {
      scrollTween = null;
      if (busy || dialog.open || dragging) return;
      const point = stops().reduce((nearest, item) =>
        Math.abs(item.top - scrollY) < Math.abs(nearest.top - scrollY)
          ? item
          : nearest,
      );
      glide(point);
    }
    function glide(point, direction = travelDirection) {
      const distance = Math.abs(point.top - scrollY);
      if (distance < 2) return arrive(point, direction);
      const position = { top: scrollY };
      scrollTween = gsap.to(position, {
        top: point.top,
        duration: gsap.utils.clamp(
          0.22,
          0.65,
          Math.sqrt(distance / innerHeight) * 0.75,
        ),
        ease: "sine.inOut",
        onUpdate: () => seek(position.top),
        onComplete: () => arrive(point, direction),
      });
    }

    function playScene(direction) {
      if (busy) return true;
      if (scrollY < intro.end() || (scrollY === intro.end() && direction < 0)) {
        const target =
          direction > 0
            ? scrollY < intro.close()
              ? intro.close
              : intro.end
            : scrollY > intro.close()
              ? intro.close
              : () => 0;
        if (target() === scrollY) return true;
        destination = target;
        busy = true;
        intro.step(target(), finish);
        return true;
      }
      if (active === chain && scrollY === chain.position(direction)) {
        busy = true;
        destination = () => chain.position(-direction);
        seek(destination());
        const wave = chain.highlights;
        wave.eventCallback("onComplete", finish);
        wave.eventCallback("onReverseComplete", finish);
        if (direction > 0) wave.play();
        else wave.reverse();
        return true;
      }
      return false;
    }

    function nested(event, delta) {
      if (active !== tariffs || !priceSection.contains(event.target))
        return false;
      return delta > 0
        ? priceSection.scrollTop + priceSection.clientHeight <
            priceSection.scrollHeight - 1
        : priceSection.scrollTop > 1;
    }

    function adjacent(direction) {
      const points = stops();
      return direction > 0
        ? points.find((item) => item.top > scrollY + 1)
        : points.findLast((item) => item.top < scrollY - 1);
    }

    function throwWheel(point, direction, speed) {
      const position = { top: scrollY };
      const distance = Math.abs(point.top - position.top);
      const duration = gsap.utils.clamp(0.42, 0.8, distance / speed);
      const velocity = direction * Math.min(speed, (2 * distance) / duration);
      scrollTween = gsap.to(position, {
        inertia: {
          top: { velocity, end: point.top },
          duration,
        },
        onUpdate: () => seek(position.top),
        onComplete: () => arrive(point, direction),
      });
    }

    // A wheel notch can be much shorter than half a section. Accumulate fine
    // input until the direction is clear, then coast to one adjacent stop.
    const threshold = 24;
    let accumulated = 0,
      lastDelta = 0,
      consumed = false;
    const wheel = ScrollTrigger.observe({
      type: "wheel",
      preventDefault: true,
      ignoreCheck: (event) =>
        dialog.open ||
        event.ctrlKey ||
        Math.abs(event.deltaX) >= Math.abs(event.deltaY) ||
        nested(event, event.deltaY),
      onStop() {
        accumulated = lastDelta = 0;
        consumed = false;
      },
      onChangeY(self) {
        const delta = self.deltaY;
        const direction = Math.sign(delta);
        const reversed = delta * lastDelta < 0;
        const renewed =
          Math.abs(delta) >= Math.max(threshold, Math.abs(lastDelta));
        lastDelta = delta;
        if (dragging) return;
        if (reversed) {
          accumulated = 0;
          consumed = false;
        }
        // Discard the trailing impulses. A sustained wheel can continue once
        // the current move has finished, without storing a pending step.
        if (consumed && !renewed) return;
        accumulated += delta;
        if (Math.abs(accumulated) < threshold) return;
        const speed = Math.max(
          Math.abs(self.velocityY),
          Math.abs(accumulated) * 10,
        );
        accumulated = 0;
        consumed = true;
        if (busy || (scrollTween && direction === travelDirection)) return;
        const point = adjacent(direction);
        if (!point) return;
        travelDirection = direction;
        interrupt();
        if (playScene(direction)) return;
        leave(direction, () => throwWheel(point, direction, speed));
      },
    });

    // Let horizontal galleries, zoom gestures and the price list own their input.
    let touchOrigin, nativeDrag, touchConsumed, interruptedMotion, dragBounds;
    const touch = ScrollTrigger.observe({
      type: "touch",
      preventDefault: true,
      lockAxis: true,
      debounce: false,
      ignoreCheck(event) {
        if (dialog.open) return true;
        if (event.type.endsWith("start") || event.type.endsWith("down")) {
          touchOrigin = event.touches?.[0] ?? event;
          nativeDrag = false;
        }
        if (event.type.endsWith("move") && touchOrigin) {
          const finger = event.touches?.[0] ?? event;
          const delta = touchOrigin.clientY - finger.clientY;
          if (
            !dragging &&
            (event.touches?.length > 1 ||
              Math.abs(touchOrigin.clientX - finger.clientX) >
                Math.abs(delta) ||
              nested(event, delta))
          )
            nativeDrag = true;
          return nativeDrag;
        }
        return false;
      },
      onPress() {
        touchConsumed = busy;
        interruptedMotion = !!scrollTween;
        if (interruptedMotion) interrupt();
      },
      onChangeY(self) {
        if (busy || touchConsumed) {
          touchConsumed = true;
          return;
        }
        const delta = -self.deltaY;
        travelDirection = Math.sign(delta);
        if (!dragging) {
          if (active && Math.abs(self.y - self.startY) < threshold) return;
          if (playScene(travelDirection)) {
            touchConsumed = true;
            return;
          }
          if (active) {
            touchConsumed = true;
            const direction = travelDirection;
            const point = adjacent(direction);
            if (point) leave(direction, () => glide(point, direction));
            return;
          }
          dragBounds = bounds();
          dragging = true;
          interrupt();
        }
        const { min, max } = dragBounds;
        const top = gsap.utils.clamp(min, max, scrollY + delta);
        seek(top);
      },
      onRelease(self) {
        touchOrigin = null;
        if (!dragging) {
          if (interruptedMotion && !touchConsumed && !scrollTween) snap();
          return;
        }
        dragging = false;
        if (dialog.open) return;
        const { min, max } = dragBounds;
        const velocity = gsap.utils.clamp(
          -innerHeight * 5,
          innerHeight * 5,
          -self.velocityY,
        );
        if (
          Math.abs(velocity) < 60 ||
          (scrollY <= min && velocity < 0) ||
          (scrollY >= max && velocity > 0)
        )
          return snap();
        const position = { top: scrollY };
        scrollTween = gsap.to(position, {
          inertia: {
            top: { velocity, min, max },
            resistance: innerHeight * 5,
            duration: { min: 0.18, max: 0.85, overshoot: 0 },
          },
          onUpdate: () => seek(position.top),
          onComplete: snap,
        });
      },
    });

    window.addEventListener(
      "keydown",
      (event) => {
        if (
          dialog.open ||
          event.defaultPrevented ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.target.closest(
            "button, input, textarea, select, [contenteditable]",
          )
        )
          return;
        const direction =
          event.key === " "
            ? event.shiftKey
              ? -1
              : 1
            : ["PageDown", "ArrowDown"].includes(event.key)
              ? 1
              : ["PageUp", "ArrowUp"].includes(event.key)
                ? -1
                : 0;
        if (!direction || nested(event, direction)) return;
        event.preventDefault();
        if (busy || event.repeat) return;
        interrupt();
        if (playScene(direction)) return;
        const point = adjacent(direction);
        if (point) leave(direction, () => glide(point, direction));
      },
      { signal },
    );

    function cancel() {
      interrupt();
      scene?.kill();
      scene = null;
      intro.cancel();
      if (active === chain || manualTrack) stopTrack();
      chain.highlights.pause();
      busy = dragging = false;
      active = null;
    }
    function goTo(target, smooth) {
      cancel();
      const pin = pins.find((item) => item.section === target);
      const direction = target.getBoundingClientRect().top < 0 ? -1 : 1;
      const resolve = () =>
        pin
          ? pin.position(direction)
          : target.id === "top"
            ? 0
            : Math.min(
                ScrollTrigger.maxScroll(window),
                Math.round(sectionTop(target)),
              );
      const top = resolve();
      for (const item of pins) item.reset(top > item.pin.end ? -1 : 1);
      const point = { top, resolve, pin };
      if (smooth) glide(point, direction);
      else arrive(point, direction);
    }
    dialog.addEventListener("beforetoggle", interrupt, { signal });
    function followHash() {
      const target = document.getElementById(location.hash.slice(1));
      if (target) goTo(target, false);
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
        if (busy) return;
        if (location.hash !== link.hash) history.pushState(null, "", link.hash);
        const direction = sectionTop(target) < scrollY ? -1 : 1;
        leave(direction, () => goTo(target, true));
      },
      { signal },
    );

    return () => {
      wheel.kill();
      touch.kill();
      events.abort();
      ScrollTrigger.removeEventListener("refresh", align);
      cancel();
      intro.dispose();
    };
  }

  media.add("(prefers-reduced-motion: no-preference)", setupNavigation);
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
      if (reduced.matches && location.hash && !scrollY)
        document
          .getElementById(location.hash.slice(1))
          ?.scrollIntoView({ behavior: "instant" });
      // Read positions after pinned sections have rendered.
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
  const carousel = { position: 0 };
  let destination = 0,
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
    current = wrap(Math.round(carousel.position));
    for (const [i, thumb] of Array.from(strip.children).entries()) {
      const distance = offsetFromCenter(i - carousel.position);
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
  function stopMove() {
    animation?.kill();
    animation = null;
    coasting = false;
  }
  function move(target, inertial = false) {
    pendingPreview = null;
    collapsePhotos();
    stopMove();
    destination = target;
    if (reduced.matches || Math.abs(destination - carousel.position) < 0.005) {
      carousel.position = destination;
      update();
      return;
    }
    coasting = inertial;
    animation = gsap.to(carousel, {
      position: destination,
      duration: 0.5,
      ease: "expo.out",
      onUpdate: update,
      onComplete() {
        animation = null;
        coasting = false;
      },
    });
  }
  let openedSlot = 0;
  let closing = false;
  let openedByKeyboard = false;
  function renderFrame(slot) {
    if (dialog.open) strip.children[openedSlot].style.visibility = "";
    openedSlot = slot;
    strip.children[slot].style.visibility = "hidden";
    const index = slot % collection.length;
    lightbox.replaceChildren(picture(collection[index], "100vw"));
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
  reduced.addEventListener("change", () => {
    finishTransition();
    if (reduced.matches) animation?.progress(1);
  });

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
    const label = button.textContent.trim();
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
        thumb.className =
          "absolute left-1/2 top-1/2 aspect-3/4 w-[31vw] md:w-[13vw] [@media(hover:hover)]:[&.expanded]:z-2 [&.pointer-return]:focus:outline-none [&.pointer-return]:focus:shadow-none";
        thumb.setAttribute(
          "aria-label",
          label + ", " + t("home.gallery.frame") + " " + (index + 1),
        );
        const slide = document.createElement("span");
        slide.className =
          "pointer-events-none block size-full transition-[transform] duration-440 ease-[cubic-bezier(0.2,0.75,0.25,1)] [&_img]:object-[50%_30%]";
        slide.append(picture(file, "(max-width:768px) 49vw, 22vw", true));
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
          dialog.showModal();
          if (preview.naturalWidth) zoom(thumb, false, preview);
          collapsePhotos();
        };
        return thumb;
      }),
    );
    carousel.position = 0;
    move(0);
    if (outgoing) animateGenre(outgoing);
  }
  for (const button of genres) button.onclick = () => selectGenre(button);
  for (const button of document.querySelectorAll("[data-step]"))
    button.onclick = () => step(Number(button.dataset.step));
  async function closeFrame() {
    if (closing) return;
    closing = true;
    stopMove();
    carousel.position = destination;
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
          stopMove();
          surface.setPointerCapture(e.pointerId);
        }
      }
      drag = {
        x: e.clientX,
        y: e.clientY,
        last: e.clientX,
        time: e.timeStamp,
        origin: carousel.position,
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
        stopMove();
        drag.moved = true;
      }
      const stride = strip.children[current].offsetWidth;
      drag.velocity =
        (drag.last - e.clientX) / Math.max(8, e.timeStamp - drag.time) / stride;
      drag.time = e.timeStamp;
      drag.last = e.clientX;
      if (!dialog.open) {
        carousel.position = drag.origin + dx / stride;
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
              carousel.position +
                (e.timeStamp - drag.time < 90
                  ? Math.max(-3, Math.min(3, drag.velocity * 165))
                  : 0),
            ),
            true,
          );
      } else if (surface === strip && suppressPhotoClick)
        move(Math.round(carousel.position));
      drag = null;
    };
    surface.onpointercancel = () => {
      drag = null;
      move(Math.round(carousel.position));
    };
  }
  selectGenre(genres[0]);
  return revealPage(reduced, titles, scenes);
}
