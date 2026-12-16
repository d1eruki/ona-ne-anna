import { contentOverrides } from "@d1eruki/content-manifest/overrides";
import { parse } from "parse5";
import { readFileSync } from "node:fs";

const clean = (text) => text.replace(/[ \n\r\t]+/g, " ").trim();
const textOf = (node) =>
  node.nodeName === "#text"
    ? node.value
    : (node.childNodes ?? []).map(textOf).join("");

export function textBindings(html) {
  const bindings = [];
  function visit(node) {
    const id = node.attrs?.find((attr) => attr.name === "data-content")?.value;
    if (id) {
      const { startTag, endTag } = node.sourceCodeLocation;
      const highlights = node.childNodes
        .filter((child) =>
          child.attrs?.some((attr) => attr.name === "data-highlight"),
        )
        .map((child) => clean(textOf(child)));
      bindings.push({
        key: "ru.home." + id,
        sourceValue: clean(textOf(node)),
        highlights,
        start: startTag.endOffset,
        end: endTag.startOffset,
      });
      return;
    }
    node.childNodes?.forEach(visit);
  }
  visit(parse(html, { sourceCodeLocationInfo: true }));
  return bindings;
}

function escaped(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/\r?\n/g, "<br>");
}

// Reapply only original phrases still present in the edited paragraph.
function renderText(value, highlights) {
  let start = 0,
    result = "";
  for (const phrase of highlights) {
    const index = value.indexOf(phrase, start);
    if (index < 0) continue;
    result +=
      escaped(value.slice(start, index)) +
      "<span data-highlight>" +
      escaped(phrase) +
      "</span>";
    start = index + phrase.length;
  }
  return result + escaped(value.slice(start));
}

export function adminContent() {
  const file = new URL("../content-manifest.json", import.meta.url);
  const changes = contentOverrides(JSON.parse(readFileSync(file, "utf8")));
  const text = new Map(
    changes.filter((f) => f.type === "text").map((f) => [f.key, f.value]),
  );
  const images = Object.fromEntries(
    changes
      .filter((f) => f.type === "image")
      .map((f) => ["../" + f.sourceValue, f.value]),
  );
  return {
    name: "ona-admin-content",
    config: () => ({ define: { __ADMIN_IMAGES__: JSON.stringify(images) } }),
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        if (!text.size) return html;
        for (const { key, start, end, highlights } of textBindings(
          html,
        ).reverse()) {
          if (text.has(key))
            html =
              html.slice(0, start) +
              renderText(text.get(key), highlights) +
              html.slice(end);
        }
        return html;
      },
    },
  };
}
