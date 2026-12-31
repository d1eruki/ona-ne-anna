import assert from "node:assert/strict";
import { parse } from "parse5";
import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { chromium } from "playwright";
import { preview } from "vite";

import media from "../src/content/media.json" with { type: "json" };
import ru from "../src/locales/ru.json" with { type: "json" };

const descriptions = new Map(
  Object.entries(media.alt).map(([key, image]) => {
    const text = key
      .split(".")
      .slice(1)
      .reduce((value, part) => value[part], ru);
    return [image, text];
  }),
);
const outDir = resolve(process.argv[2] ?? "dist");
const html = parse(await readFile(resolve(outDir, "index.html"), "utf8"));
const copy = [];
let highlightCount = 0;
function collect(node) {
  if (node.attrs?.some((a) => a.name === "data-highlight")) highlightCount++;
  if (node.attrs?.some((a) => a.name === "data-content")) copy.push(node);
  node.childNodes?.forEach(collect);
}
collect(html);
assert.ok(copy.length > 0);
for (const node of copy)
  assert.ok(node.childNodes.length > 0, "Missing pre-rendered text");
const evidence = process.argv[3];
if (evidence) await mkdir(evidence, { recursive: true });
const server = await preview({
  configFile: false,
  base: "/ona-ne-anna/",
  build: { outDir },
  preview: { host: "127.0.0.1", port: 4179 },
});
async function waitForReveal(page) {
  await page.waitForSelector("html:not([data-loading])", { timeout: 9500 });
  assert.equal(await page.locator("#preloader").isVisible(), false);
}

const cursorOf = (locator) =>
  locator.evaluate((el) => getComputedStyle(el).cursor);

async function checkCursorList(cursor, state) {
  const candidates = cursor.split(/, (?=image-set\(|default$)/);
  assert.equal(candidates.pop(), "default");
  assert.equal(candidates.length, 5);
  assert.ok(candidates[0].includes(`cursor-hand-${state}96`));
  assert.ok(candidates[0].endsWith(") 5 0"));
  for (const [index, direction] of ["nw", "ne", "sw", "se"].entries()) {
    const name = `cursor-hand-${state}${direction}`;
    const candidate = candidates[index + 1];
    assert.ok(candidate.includes(name + "-2x"));
    const [x, y] = candidate.split(" ").slice(-2).map(Number);
    // Keep the hotspot on the final physical pixel even at 2x.
    for (const scale of [1, 2]) {
      const { width, height } = await sharp(
        `assets/icons/${name}-${scale}x.png`,
      ).metadata();
      assert.equal(x * scale, direction.endsWith("e") ? width - 1 : 0);
      assert.equal(y * scale, direction.startsWith("s") ? height - 1 : 0);
    }
  }
}

async function checkHand(page) {
  const credit = page.locator('[data-content="home.contacts.credit"]');
  await credit.hover();
  const normal = await cursorOf(credit);
  await checkCursorList(normal, "");
  await page.mouse.down();
  await checkCursorList(await cursorOf(credit), "pressed-");
  // Release away from the external link.
  await page.mouse.move(20, 100);
  await page.mouse.up();
  assert.equal(await cursorOf(credit), normal);
  await page.mouse.move(100, -12);
  await page.mouse.move(100, 2);
  assert.equal(await cursorOf(page.locator("html")), normal);
}

async function checkPreloader(browser) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  const base = server.resolvedUrls.local[0];
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    const font = Promise.withResolvers();
    const gothic = "**/ona-gothic-*.woff2";
    await page.route(gothic, async (route) => {
      await font.promise;
      await route.continue();
    });
    let loadingBox;
    try {
      await page.goto(base, { waitUntil: "domcontentloaded" });
      const loader = page.locator("#preloader");
      const logo = loader.locator("svg");
      await logo.waitFor({ timeout: 4500 });
      assert.equal(
        (await loader.innerText()).trim(),
        ru.home.preloader.connecting,
      );
      assert.ok(
        await logo
          .locator("use")
          .first()
          .evaluate((el) => el.getBBox().width > 0),
      );
      loadingBox = await logo.boundingBox();
    } finally {
      font.resolve();
    }
    await waitForReveal(page);
    await page.unroute(gothic);
    const hint = page.locator(".scroll-hint");
    assert.equal((await hint.innerText()).trim(), ru.home.hero.scrollHint);
    assert.deepEqual(await hint.locator("svg").boundingBox(), loadingBox);
    assert.ok(
      await hint.locator("use").evaluate((el) => el.getBBox().width > 0),
    );
    for (const section of [
      ".poster",
      "#portfolio",
      "#about",
      "#prices",
      "#contacts",
    ]) {
      const hash = section === ".poster" ? "" : section;
      await page.goto("about:blank");
      await page.goto(base + hash);
      await waitForReveal(page);
      assert.equal(new URL(page.url()).hash, hash);
      await page.reload();
      await waitForReveal(page);
      assert.equal(new URL(page.url()).hash, hash);
      const block = page.locator(section);
      assert.ok(
        await block.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          return rect.bottom > 0 && rect.top < innerHeight;
        }),
        section,
      );
      assert.equal(
        await block.locator(".metallic-title canvas").count(),
        1,
        section,
      );
      if (section === "#about" || section === "#prices")
        assert.equal(await block.locator("canvas").count(), 2, section);
      assert.ok(
        await block.locator("img").evaluateAll((images) =>
          images.every((img) => {
            const rect = img.getBoundingClientRect();
            return (
              !rect.width ||
              rect.left >= innerWidth ||
              rect.right <= 0 ||
              img.naturalWidth > 0
            );
          }),
        ),
        section,
      );
    }
    await checkHand(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const gate = Promise.withResolvers();
    await page.route("**/about-portrait-*", async (route) => {
      await gate.promise;
      await route.continue();
    });
    await page.goto("about:blank");
    await page.goto(base + "#about", { waitUntil: "domcontentloaded" });
    try {
      await page.waitForSelector("#about .portrait img", { state: "attached" });
      assert.ok(await page.locator("#preloader").isVisible());
      assert.equal(
        await page
          .locator("#preloader")
          .evaluate((node) => getComputedStyle(node).backgroundColor),
        "rgb(0, 0, 0)",
      );
    } finally {
      gate.resolve();
    }
    await waitForReveal(page);
    assert.ok(
      await page
        .locator(".portrait img")
        .evaluate((img) => img.naturalWidth > 0),
    );
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

let browser;
try {
  browser = await chromium.launch({
    channel:
      process.env.CHROME_CHANNEL ||
      (existsSync(chromium.executablePath()) ? undefined : "chrome"),
    args: ["--enable-unsafe-swiftshader"],
  });
  await checkPreloader(browser);
  for (const [width, height, reduced] of [
    [1440, 900, false],
    [390, 844, false],
    [390, 844, true],
  ]) {
    const id = width + (reduced ? "-reduced" : "");
    const deviceScaleFactor = 2;
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor,
      locale: "ru-RU",
      reducedMotion: reduced ? "reduce" : "no-preference",
      isMobile: width < 700,
      hasTouch: width < 700,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (
        m.type() === "error" ||
        /unavailable|hydration mismatch/i.test(m.text())
      )
        errors.push(m.text());
    });
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.status() + " " + r.url());
    });
    const shot = async (key) => {
      if (evidence)
        await page.screenshot({
          path: resolve(evidence, id + "-" + key + ".png"),
        });
    };
    const scroll = async (y, wait = 1700) => {
      await page.evaluate((y) => window.scrollTo(0, y), y);
      await page.waitForTimeout(wait);
    };
    const measure = async (label) => {
      const result = await page.evaluate(() => ({
        scroll: scrollY,
        h: document.body.scrollHeight,
        zoom: getComputedStyle(document.querySelector(".hero-camera"))
          .transform,
        spacers: document.querySelectorAll(".pin-spacer").length,
        items: Object.fromEntries(
          [".poster", "#portfolio", "#about", "#prices", "#contacts"].map(
            (selector) => {
              const el = document.querySelector(selector);
              return [
                selector,
                [
                  Math.round(el.getBoundingClientRect().top),
                  el.offsetHeight,
                  el.querySelectorAll("canvas").length,
                ],
              ];
            },
          ),
        ),
      }));
      console.log(id, label, JSON.stringify(result));
      return result;
    };
    await page.goto(server.resolvedUrls.local[0]);
    await waitForReveal(page);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForSelector(".strip:not([inert]) button", {
      state: "attached",
    });
    await page.waitForTimeout(900);
    assert.deepEqual(
      await page
        .locator(".hero-portrait img, .portrait img")
        .evaluateAll((images) => images.map((img) => img.getAttribute("alt"))),
      ["hero.left-hand", "hero.handless-body", "about.portrait"].map((key) =>
        descriptions.get("image.home." + key),
      ),
    );
    const initial = await measure("initial");
    await shot("initial");
    assert.equal(
      await page.locator("[data-highlight]").count(),
      highlightCount,
    );
    let close;
    // Chromium scales synthetic wheel deltas down by the device scale factor.
    const wheel = (delta) => page.mouse.wheel(0, delta * deviceScaleFactor);
    const touch = width < 700 ? await page.context().newCDPSession(page) : null;
    async function drag(distance, hold = false) {
      const send = (type, y) =>
        touch.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: y === undefined ? [] : [{ x: width / 2, y }],
        });
      const start = (height + distance) / 2;
      await send("touchStart", start);
      await send("touchMove", start - distance * 0.3);
      await send("touchMove", start - distance);
      if (hold) await page.waitForTimeout(560);
      await send("touchEnd");
    }
    const step = async (direction, wait = 1400) => {
      if (touch) await drag(direction * 160);
      else await wheel(direction * 120);
      await page.waitForTimeout(wait);
    };
    async function travel(distance, wait = 1600) {
      if (touch) await drag(distance, true);
      else await wheel(distance);
      await page.waitForTimeout(wait);
    }
    if (!reduced) {
      const title = page.locator(".poster h1");
      const checkCaptions = async (inFrame) => {
        const captions = await page
          .locator(
            '[data-content-group="logo"], .poster h1, .poster .corner-label',
          )
          .evaluateAll(
            (elements, inFrame) =>
              elements.map((element) => {
                const rect = element.getBoundingClientRect();
                const style = getComputedStyle(element);
                return (
                  style.opacity === "1" &&
                  style.visibility === "visible" &&
                  (rect.right > 0 &&
                    rect.left < innerWidth &&
                    rect.bottom > 0 &&
                    rect.top < innerHeight) === inFrame
                );
              }),
            inFrame,
          );
        assert.deepEqual(captions, [true, true, true, true]);
      };
      await checkCaptions(false);
      const checkFrame = async (label, checkLens = false) => {
        const frame = await page.screenshot({
          path: evidence
            ? resolve(evidence, id + "-" + label + ".png")
            : undefined,
        });
        const {
          data,
          info: { width: w, height: h },
        } = await sharp(frame)
          .greyscale()
          .raw()
          .toBuffer({ resolveWithObject: true });
        assert.equal(w, width * 2);
        if (checkLens) {
          assert.ok(
            data[(h / 2) * w + w / 2] < 60,
            label + ": lens off center",
          );
        }
        // A seam is a continuous bright line, unlike a natural image edge.
        for (const [start, stride, inward, length] of [
          [0, 1, w, w],
          [(h - 1) * w, 1, -w, w],
          [0, w, 1, h],
          [w - 1, w, -1, h],
        ]) {
          let run = 0;
          for (let i = 0; i < length; i++) {
            const pixel = start + i * stride;
            run = data[pixel] > data[pixel + inward] + 40 ? run + 1 : 0;
            assert.ok(run < 32, label + ": bright seam at viewport edge");
          }
        }
      };
      const checkZoom = async (label) => {
        await scroll(Math.round(height * 0.25));
        await checkFrame(label, true);
      };
      const checkPortrait = async () => {
        const motion = await page.locator(".cover").evaluate((cover) =>
          [cover, cover.querySelector(".hero-portrait picture")].map(
            (element) => {
              const animation = element.getAnimations()[0];
              return [animation.playState, animation.startTime];
            },
          ),
        );
        for (const [state] of motion) assert.equal(state, "running");
        return motion;
      };
      const blinks = await page.evaluateHandle(() => {
        const events = [];
        const portrait = document.querySelector(".hero-portrait");
        for (const type of ["animationstart", "animationend"]) {
          portrait.addEventListener(type, (event) => {
            if (event.animationName === "blink") events.push([type, scrollY]);
          });
        }
        return events;
      });
      const checkOpenEyes = async () => {
        const count = await blinks.evaluate((events) => events.length);
        await page.waitForTimeout(7200);
        assert.equal(
          await blinks.evaluate((events) => events.length),
          count,
          "Unexpected blink during close-up",
        );
      };
      await checkZoom("first zoom");
      await scroll(0);
      await step(1);
      close = await measure("close");
      const motion = await checkPortrait();
      await checkOpenEyes();
      assert.deepEqual(await blinks.jsonValue(), []);
      await checkFrame("close");
      assert.equal(
        await page
          .locator(".hero-portrait")
          .evaluate((el) => getComputedStyle(el).display),
        "contents",
      );
      assert.ok(close.scroll > 0 && close.scroll < height);
      assert.notEqual(close.zoom, initial.zoom);
      await checkCaptions(false);

      const flashVisible = page.waitForFunction(
        () => {
          const hand = document.querySelector(".hero-portrait picture");
          return (
            Number(getComputedStyle(hand, "::after").opacity) > 0.1 &&
            getComputedStyle(hand.parentElement, "::after").opacity === "1"
          );
        },
        null,
        { timeout: 5000 },
      );
      await step(1, 0);
      await flashVisible;
      await checkFrame("blink");
      await page.waitForFunction(() => scrollY === innerHeight);
      assert.equal(
        await page
          .locator(".hero-portrait picture")
          .first()
          .evaluate((el) => getComputedStyle(el, "::after").opacity),
        "0",
      );
      assert.deepEqual(await blinks.jsonValue(), [
        ["animationstart", close.scroll],
        ["animationend", close.scroll],
      ]);
      await page.waitForFunction((events) => events.length >= 4, blinks, {
        timeout: 9000,
      });
      assert.deepEqual((await blinks.jsonValue()).slice(2), [
        ["animationstart", height],
        ["animationend", height],
      ]);
      const hero = await measure("hero");
      assert.deepEqual(await checkPortrait(), motion);
      await shot("hero");
      assert.notEqual(initial.zoom, hero.zoom);
      assert.equal(hero.spacers, 3);
      assert.equal(hero.zoom, "none");
      await checkCaptions(true);
      assert.ok(await title.isVisible());
      assert.equal(await page.locator(".poster > canvas").count(), 0);
      await step(-1);
      assert.equal((await measure("back")).scroll, close.scroll);
      await checkCaptions(false);
      await checkOpenEyes();
      await blinks.dispose();
      // Track the point under the viewport center as the moving phone freezes.
      // A changed zoom pivot displaces it even when the scale barely changes.
      const drift = page.locator(".hero-camera").evaluate(async (camera) => {
        const start = camera.getBoundingClientRect();
        const x = (innerWidth / 2 - start.left) / start.width;
        const y = (innerHeight / 2 - start.top) / start.height;
        let worst = 0;
        const until = performance.now() + 1400;
        while (performance.now() < until) {
          await new Promise(requestAnimationFrame);
          const rect = camera.getBoundingClientRect();
          const growth = rect.width / start.width - 1;
          if (growth > 0.5) break;
          const distance = Math.hypot(
            rect.left + x * rect.width - innerWidth / 2,
            rect.top + y * rect.height - innerHeight / 2,
          );
          worst = Math.max(
            worst,
            distance - Math.abs(growth) * innerHeight * 0.4,
          );
        }
        return worst;
      });
      await step(-1);
      assert.ok((await drift) < 2, "Camera jumped when the phone stopped");
      assert.equal(await page.evaluate(() => scrollY), 0);
      await step(1);
      await checkZoom("return to lens");
      await step(-1);
      assert.equal(await page.evaluate(() => scrollY), 0);
      await checkZoom("repeat zoom");
      await scroll(0);
      await page.keyboard.press("PageDown");
      await page.waitForTimeout(1400);
      assert.equal(await page.evaluate(() => scrollY), close.scroll);
      await step(1);
      await page.waitForFunction(
        () =>
          scrollY === innerHeight &&
          getComputedStyle(document.querySelector(".hero-camera")).transform ===
            "none",
      );
      const y = () => page.evaluate(() => scrollY);
      if (touch) {
        // Tapping during a snap must not leave the page between sections.
        await drag(240, true);
        await page.waitForFunction(() => scrollY < innerHeight + 220);
        await page.touchscreen.tap(45, 140);
        await page.waitForTimeout(850);
        assert.equal(await y(), height);
        // Releasing a moving finger should carry the page beyond the drag.
        await drag(240);
        await page.waitForFunction(() => scrollY > innerHeight + 260);
        await page.waitForTimeout(1500);
        assert.equal(await y(), height * 2);
      } else {
        // A single notch should work even on tall screens, in either direction.
        await travel(120, 1100);
        assert.equal(await y(), 2 * height);
        await travel(-120, 1100);
        assert.equal(await y(), height);
        // Slow notches must not keep resetting the same motion.
        await wheel(100);
        await page.waitForTimeout(300);
        await wheel(100);
        await page.waitForTimeout(1050);
        assert.equal(await y(), 2 * height);
        await travel(-100, 1100);
        assert.equal(await y(), height);
        // Reverse while the page is still moving.
        await wheel(120);
        await page.waitForFunction(() => scrollY > innerHeight * 1.35);
        await wheel(-120);
        await page.waitForTimeout(1100);
        assert.equal(await y(), height);
        // Small high-resolution wheel events should add up.
        for (const delta of [6, 8, 10, 8, 4, 2]) await wheel(delta);
        await page.waitForTimeout(1200);
        assert.equal(await y(), 2 * height);
        await travel(-120, 1100);
        assert.equal(await y(), height);
        // A long decelerating tail must not produce a second advance.
        for (const delta of [320, 180, 100, 60, 30, 10, 4, 2, 1]) {
          await wheel(delta);
          await page.waitForTimeout(100);
        }
        await page.waitForTimeout(1200);
        assert.equal(await y(), 2 * height);
      }
      await page.waitForFunction(() => scrollY > innerHeight);
      await page.waitForFunction(
        () =>
          Math.abs(
            document.querySelector("#portfolio").getBoundingClientRect().top,
          ) < 2,
      );
    } else assert.equal(initial.spacers, 0);
    const align = async (selector) =>
      page.evaluate((sel) => {
        const el = document.querySelector(sel),
          box = el.getBoundingClientRect();
        return Math.ceil(box.top + scrollY + (box.height - innerHeight) / 2);
      }, selector);
    if (reduced) await scroll(await align("#portfolio"));
    const gallery = await measure("gallery");
    assert.ok(Math.abs(gallery.items["#portfolio"][0]) < 40);
    for (const genre of ["pregnancy", "outside", "studio"]) {
      await page
        .locator('[data-genre="' + genre + '"]')
        .evaluate((el) => el.click());
      await page.waitForTimeout(820);
      assert.equal(
        await page
          .locator('[data-genre="' + genre + '"]')
          .getAttribute("aria-pressed"),
        "true",
      );
      const expected = Array.from(descriptions)
        .filter(([image]) => image.startsWith("image.home." + genre + "."))
        .map(([, text]) => text);
      const buttons = page.locator(".strip:not([inert]) button");
      const frames = await buttons.evaluateAll((items) =>
        items.map((item) => ({
          label: item.getAttribute("aria-label"),
          alt: item.querySelector("img").getAttribute("alt"),
        })),
      );
      assert.ok(frames.every((frame) => frame.label?.trim()));
      assert.deepEqual(
        frames
          .slice(0, expected.length)
          .map((frame) => frame.alt)
          .sort(),
        expected.sort(),
      );
    }
    const strip = page.locator(".strip:not([inert])");
    const first = await strip.locator('[aria-current="true"]').elementHandle();
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(
      (el) => el.nextElementSibling?.getAttribute("aria-current") === "true",
      first,
    );
    // Reverse while the strip is still settling on the next photo.
    await page.keyboard.press("ArrowLeft");
    await page.waitForFunction(
      (el) =>
        el.getAttribute("aria-current") === "true" &&
        Number(el.style.getPropertyValue("--distance")) === 0,
      first,
    );
    assert.equal(await page.locator("dialog").isVisible(), false);
    const selected = page
      .locator(".strip:not([inert]) button:not([hidden])")
      .first();
    const buttonCursor = await cursorOf(selected);
    const selectedAlt = await selected.locator("img").getAttribute("alt");
    await selected.evaluate((el) => el.click());
    await page.waitForSelector("dialog[open]");
    const galleryCursor = await cursorOf(page.locator(".lightbox picture img"));
    if (width >= 700) assert.match(galleryCursor, /cursor-hand-96/);
    else assert.doesNotMatch(galleryCursor, /image-set|url\(/);
    assert.equal(
      await page.locator(".lightbox picture img").getAttribute("alt"),
      selectedAlt,
    );
    const originalFrame = await page.locator("dialog output").textContent();
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(
      (value) => document.querySelector("dialog output").textContent !== value,
      originalFrame,
      { timeout: 5000 },
    );
    await page.waitForTimeout(500);
    await page.keyboard.press("Escape");
    await page.waitForSelector("dialog", { state: "hidden" });
    assert.equal(await cursorOf(selected), buttonCursor);
    const phrases = page.locator("#about [data-highlight]");
    const levels = () =>
      phrases.evaluateAll((nodes) =>
        nodes.map((node) =>
          parseFloat(getComputedStyle(node).getPropertyValue("--highlight")),
        ),
      );
    if (reduced) await scroll((await align("#about")) + 6, 3200);
    else if (touch) await travel(height * 0.86, 2600);
    else {
      // Land on the exact viewport boundary that used to take an extra step.
      await wheel(height);
      await page.waitForTimeout(2600);
    }
    function checkAboutCenter(measurement, viewportHeight) {
      const [top, sectionHeight] = measurement.items["#about"];
      assert.ok(
        Math.abs(top + (sectionHeight - viewportHeight) / 2) < 4,
        "About is not centered",
      );
    }
    const tallAbout =
      !reduced &&
      (await page
        .locator("#about")
        .evaluate((el) => el.offsetHeight > innerHeight + 32));
    async function checkAboutEdge(edge, direction) {
      const rect = await page.locator("#about").boundingBox();
      const offset = edge === "top" ? rect.y : rect.y + rect.height - height;
      assert.ok(
        Math.abs(offset) < 4,
        "Missing " + edge + " edge of tall section",
      );
      const entering = (edge === "top") === direction > 0;
      await travel(
        direction * (entering ? (rect.height - height) / 2 + 4 : height * 0.86),
        2700,
      );
    }
    if (tallAbout) await checkAboutEdge("top", 1);
    const about = await measure("about");
    if (!reduced) {
      checkAboutCenter(about, height);
      assert.ok(about.items["#about"][2] >= 2);
    }
    await shot("about");
    if (!reduced) {
      async function depart(direction, settle) {
        const origin = await page.evaluate(() => scrollY);
        await step(direction, 0);
        // The outgoing scene owns the viewport for its entire 1.25s exit.
        await page.waitForTimeout(900);
        assert.equal(
          await page.evaluate(() => scrollY),
          origin,
          id + " scrolled during exit",
        );
        await page.waitForFunction((top) => scrollY !== top, origin, {
          timeout: 3000,
        });
        await page.waitForTimeout(settle);
      }
      async function checkPhrases(count) {
        assert.deepEqual(
          await levels(),
          Array.from({ length: highlightCount }, (_, i) =>
            i < count ? 100 : 0,
          ),
          id + " step " + count,
        );
      }
      async function checkWave(direction) {
        const [frame] = await Promise.all([
          page.waitForFunction(
            () => {
              const values = Array.from(
                document.querySelectorAll("#about [data-highlight]"),
                (node) =>
                  parseFloat(
                    getComputedStyle(node).getPropertyValue("--highlight"),
                  ),
              );
              if (
                values[0] === 100 &&
                values.at(-1) === 0 &&
                values.some((value) => value > 0 && value < 100)
              )
                return values;
            },
            null,
            { timeout: 3000 },
          ),
          step(direction, 1000),
        ]);
        const values = await frame.jsonValue();
        assert.deepEqual(
          values,
          values.toSorted((a, b) => b - a),
        );
        await checkPhrases(direction > 0 ? highlightCount : 0);
      }
      assert.ok(highlightCount > 0);
      await checkPhrases(0);
      await checkWave(1);
      if (!touch) {
        for (const size of [height - 100, height]) {
          await page.setViewportSize({ width, height: size });
          await page.waitForTimeout(750);
          checkAboutCenter(await measure("resize"), size);
          await checkPhrases(highlightCount);
        }
      }
      if (tallAbout) {
        await depart(1, 1000);
        await checkAboutEdge("bottom", 1);
        await page.waitForTimeout(1000);
      } else await depart(1, 3700);
      const prices = await measure("prices");
      assert.ok(Math.abs(prices.items["#prices"][0]) < 40);
      assert.ok(prices.items["#prices"][2] >= 2);
      await shot("prices");
      async function scrollPriceList(direction) {
        const list = page.locator("#prices");
        const overflow = await list.evaluate(
          (el) => el.scrollHeight - el.clientHeight,
        );
        if (!touch || overflow <= 1) return;
        // Cover the full overflow plus touch slop without relying on a fling.
        await travel(direction * (overflow + 48), 1000);
        const offset = await list.evaluate((el) => el.scrollTop);
        assert.ok(Math.abs(offset - (direction > 0 ? overflow : 0)) < 2);
        assert.equal(await page.evaluate(() => scrollY), prices.scroll);
      }
      await scrollPriceList(1);
      await depart(1, 1200);
      const footer = await measure("contacts");
      assert.ok(
        Math.abs(
          footer.items["#contacts"][0] + footer.items["#contacts"][1] - height,
        ) < 4,
      );
      await travel(
        Math.max(-height * 0.86, prices.scroll - footer.scroll),
        1300,
      );
      // The falling objects are still entering. Do not interrupt them or
      // remember the extra input as a request to leave after the fall.
      if (!touch) await wheel(-120);
      await page.waitForTimeout(2300);
      const back = await measure("prices-back");
      assert.ok(Math.abs(back.items["#prices"][0]) < 40);
      await scrollPriceList(-1);
      await depart(-1, 2600);
      if (tallAbout) await checkAboutEdge("bottom", -1);
      checkAboutCenter(await measure("about-back"), height);
      await checkPhrases(highlightCount);
      await shot("about-from-below");
      await checkWave(-1);
      await depart(-1, 1300);
      if (tallAbout) await checkAboutEdge("top", -1);
      assert.ok(
        Math.abs((await measure("gallery-back")).items["#portfolio"][0]) < 4,
      );
      await travel(-height * 0.86);
      assert.equal(await page.evaluate(() => scrollY), height);
      // Late wheel inertia or a second swipe must not schedule another step.
      if (touch) {
        await step(-1, 210);
        await step(-1, 2000);
      } else {
        await wheel(-120);
        await page.waitForTimeout(210);
        await wheel(-1);
        await page.waitForTimeout(2000);
      }
      assert.equal(await page.evaluate(() => scrollY), close.scroll);
      await step(-1);
      assert.equal(await page.evaluate(() => scrollY), 0);
      await touch?.detach();
    } else {
      await scroll((await align("#prices")) + 16, 2400);
      await measure("prices");
      await shot("prices");
    }
    console.log(id, errors);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
