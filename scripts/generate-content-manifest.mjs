import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  generateContentManifest,
  scanSources,
} from "@d1eruki/content-manifest";
import { textBindings } from "./admin-content.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const sections = {
  header: "Шапка",
  hero: "Первый экран",
  portfolio: "Портфолио",
  about: "Обо мне",
  prices: "Цены",
  contacts: "Контакты",
  gallery: "Просмотр фотографий",
  studio: "Студия",
  pregnancy: "Беременность",
  outside: "На локации",
};
function locationFor(section) {
  if (section === "header")
    return { landmark: "header", section: sections.header };
  if (section === "contacts")
    return { landmark: "footer", section: sections.contacts };
  return { pagePath: "/", section: "Главная", group: sections[section] };
}
const fields = textBindings(
  readFileSync(new URL("../index.html", import.meta.url), "utf8"),
).map(({ key, sourceValue }) => ({
  key,
  type: "text",
  ...locationFor(key.split(".")[2]),
  sourceValue,
}));
const { candidates } = scanSources({ root, sources: ["src/main.js"] });
// Preserve existing editor keys when the portrait assets are renamed.
const portraitKeys = new Map([
  ["hero-body.png", "handless-body"],
  ["hero-hand.png", "left-hand"],
  ["about-portrait.jpg", "portrait"],
]);
for (const { type, sourceValue } of candidates) {
  if (type !== "image" || !sourceValue.startsWith("assets/images/")) continue;
  const [, , folder, file] = sourceValue.split("/");
  const portrait = file === "about-portrait.jpg";
  const section = portrait ? "about" : folder === "decor" ? "hero" : folder;
  const name = portraitKeys.get(file) ?? file.replace(/\.[^.]+$/, "");
  fields.push({
    key: `image.home.${section}.${name}`,
    type,
    sourceValue,
    ...locationFor(section),
  });
}
if (process.argv.length === 2) {
  generateContentManifest({ root, fields, sources: [] });
} else if (process.argv.length === 3 && process.argv[2] === "--audit") {
  console.log(JSON.stringify({ candidates, fields }, null, 2));
} else
  throw new Error(
    "Usage: node scripts/generate-content-manifest.mjs [--audit]",
  );
