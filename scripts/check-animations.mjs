import assert from "node:assert/strict";
import { parse } from "parse5";
import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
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
    assert.equal(typeof text, "string", key);
    return [image, text];
  }),
);
assert.equal(descriptions.size, Object.keys(media.alt).length);
assert.deepEqual(
  new Set(descriptions.keys()),
  new Set(Object.keys(media.assets)),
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
let browser;
try {
  browser = await chromium.launch({
    channel:
      process.env.CHROME_CHANNEL ||
      (existsSync(chromium.executablePath()) ? undefined : "chrome"),
    args: ["--enable-unsafe-swiftshader"],
  });
  for (const [width, height, reduced] of [
    [1440, 900, false],
    [390, 844, false],
    [390, 844, true],
  ]) {
    const id = width + (reduced ? "-reduced" : "");
    const page = await browser.newPage({
      viewport: { width, height },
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
    if (!reduced) {
      await scroll(height, 3200);
      const hero = await measure("hero");
      await shot("hero");
      assert.notEqual(initial.zoom, hero.zoom);
      assert.equal(hero.spacers, 3);
      assert.ok(hero.items[".poster"][2] >= 2);
      await scroll(height * 2, 2800);
    } else assert.equal(initial.spacers, 0);
    const align = async (selector) =>
      page.evaluate((sel) => {
        const el = document.querySelector(sel),
          box = el.getBoundingClientRect();
        return Math.ceil(box.top + scrollY + (box.height - innerHeight) / 2);
      }, selector);
    await scroll(await align("#portfolio"));
    await measure("gallery");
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
    const selected = page
      .locator(".strip:not([inert]) button:not([hidden])")
      .first();
    const selectedAlt = await selected.locator("img").getAttribute("alt");
    await selected.evaluate((el) => el.click());
    await page.waitForSelector("dialog[open]");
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
    await scroll((await align("#about")) + 6, 3200);
    const about = await measure("about");
    if (!reduced) assert.ok(about.items["#about"][2] >= 2);
    await shot("about");
    for (let tries = 0; tries < 4; tries++) {
      await scroll((await align("#prices")) + 16, 2400);
      if (
        await page
          .locator("#prices")
          .evaluate((el) => Math.abs(el.getBoundingClientRect().top) < 40)
      )
        break;
    }
    const prices = await measure("prices");
    if (!reduced) {
      assert.ok(Math.abs(prices.items["#prices"][0]) < 40);
      assert.ok(prices.items["#prices"][2] >= 2);
    }
    await shot("prices");
    console.log(id, errors);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
