import "@fontsource-variable/golos-text";
import { createSSRApp, nextTick } from "vue";
import App from "./App.vue";
import { makeI18n, pageMetadata, preferredLocale } from "./i18n.js";
import { setupAnimations } from "./animations.js";

const i18n = makeI18n();
createSSRApp(App).use(i18n).mount("#app");
const locale = preferredLocale();
i18n.global.locale.value = locale;
document.documentElement.lang = locale;
const seo = pageMetadata(i18n.global.t);
document.title = seo.title;
document.querySelector('meta[name="description"]').content = seo.description;
document.querySelector('meta[property="og:title"]').content = seo.title;
document.querySelector('meta[property="og:description"]').content =
  seo.socialDescription;
document.querySelector('meta[property="og:site_name"]').content = seo.siteName;
nextTick(() => setupAnimations(i18n.global.t)).catch((error) => {
  document.documentElement.removeAttribute("data-loading");
  console.error("Page initialization failed", error);
});
