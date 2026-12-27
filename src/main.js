import "@fontsource-variable/golos-text";
import "ona-gothic";
import "./styles.css";
import { createSSRApp, nextTick } from "vue";
import App from "./App.vue";
import { makeI18n, preferredLocale } from "./i18n.js";
import { setupAnimations } from "./animations.js";

const i18n = makeI18n();
createSSRApp(App).use(i18n).mount("#app");
const locale = preferredLocale();
i18n.global.locale.value = locale;
document.documentElement.lang = locale;
nextTick(() => setupAnimations(i18n.global.t));
