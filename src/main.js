import "@fontsource-variable/golos-text";
import "ona-gothic";
import "./styles.css";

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
  "../src/assets/admin-content/*.{jpg,jpeg,png,webp,avif}",
  { eager: true, import: "default" },
);
const photos = { ...originals };
for (const [file, value] of Object.entries(__ADMIN_IMAGES__)) {
  const replacement = value.startsWith("https://")
    ? value
    : (uploads["../" + value] ?? originals["../" + value]);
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
const portraitSizes = "(max-width: 48rem) 156vw, min(120svh, 114vw)";
portrait.append(
  picture("../assets/images/decor/hero-hand.png", "", portraitSizes),
  picture(
    "../assets/images/decor/hero-body.png",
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
    header.classList.toggle("away", y > 30 && y > previous);
    previous = y;
  },
  { passive: true },
);

const reduced = matchMedia("(prefers-reduced-motion: reduce)");

const highlights = [...document.querySelectorAll("#about [data-highlight]")];
function updateHighlights() {
  if (!highlights.length) return;
  const start = highlights[0].getBoundingClientRect().top;
  const end = highlights.at(-1).getBoundingClientRect().bottom;
  // Spread the cues across the reading area, even for phrases on the same line.
  const progress =
    (innerHeight * 0.85 - start) / (end - start + innerHeight * 0.4);
  highlights.forEach((phrase, index) => {
    phrase.classList.toggle(
      "lit",
      reduced.matches || progress >= index / Math.max(1, highlights.length - 1),
    );
  });
}
window.addEventListener("scroll", updateHighlights, { passive: true });
window.addEventListener("resize", updateHighlights);
reduced.addEventListener("change", updateHighlights);
document.fonts.ready.then(updateHighlights);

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
