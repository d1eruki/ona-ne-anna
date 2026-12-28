import { createI18n } from "vue-i18n";
import { alt } from "./content/media.json";
import ru from "./locales/ru.json";
import en from "./locales/en.json";

const altPaths = new Map(
  Object.entries(alt).map(([key, image]) => [image, key.split(".").slice(1)]),
);

// A missing description stays empty even when other copy falls back to Russian.
export function imageAlt(image, locale) {
  const messages = locale === "en" ? en : ru;
  return (
    altPaths.get(image)?.reduce((value, part) => value?.[part], messages) ?? ""
  );
}

// Site copy is literal text, including @, | and braces.
function literalMessages(tree) {
  if (typeof tree === "string") return () => tree;
  return Object.fromEntries(
    Object.entries(tree).map(([k, v]) => [k, literalMessages(v)]),
  );
}

export function makeI18n() {
  return createI18n({
    legacy: false,
    locale: "ru",
    fallbackLocale: "ru",
    messages: { ru: literalMessages(ru), en: literalMessages(en) },
    missing(locale, key) {
      if (locale === "ru") throw new Error("Missing text for " + key);
    },
    missingWarn: false,
    fallbackWarn: false,
  });
}

function hasTranslation(value) {
  if (typeof value === "string") return value.trim().length > 0;
  return (
    value !== null &&
    typeof value === "object" &&
    Object.values(value).some(hasTranslation)
  );
}

export const hasEnglish = hasTranslation(en);

// Rebuild the canvas text and scroll positions with the newly selected copy.
export function selectLocale(locale) {
  try {
    localStorage.setItem("locale", locale);
    if (history.state?.locale)
      history.replaceState({ ...history.state, locale }, "");
  } catch {
    history.replaceState({ ...history.state, locale }, "");
  }
  location.reload();
}

export function preferredLocale() {
  let saved = history.state?.locale;
  try {
    saved ??= localStorage.getItem("locale");
  } catch {
    // Storage is unavailable in some browsing contexts.
  }
  const available = hasEnglish ? ["ru", "en"] : ["ru"];
  for (const lang of [
    saved,
    ...(navigator.languages ?? []),
    navigator.language,
  ]) {
    const base = lang?.split("-")[0].toLowerCase();
    if (available.includes(base)) return base;
  }
  return "ru";
}

export function pageMetadata(t) {
  return {
    title: t("home.seo.title"),
    description: t("home.seo.description"),
    siteName: t("home.seo.siteName"),
    socialDescription: t("home.seo.socialDescription"),
  };
}
