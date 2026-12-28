<script setup>
import { h } from "vue";
import { useI18n } from "vue-i18n";

import { hasEnglish, selectLocale } from "./i18n.js";

const { t, locale } = useI18n();

// Vue escapes editable text. Only original phrases still present get emphasis.
function Copy({ as, path, highlights }) {
  const value = t("home." + path);
  const nodes = [];
  function append(text) {
    for (const [index, line] of text.split(/\r?\n/).entries()) {
      if (index) nodes.push(h("br"));
      if (line) nodes.push(line);
    }
  }
  let start = 0;
  for (const phrase of highlights?.split("|") ?? []) {
    const index = value.indexOf(phrase, start);
    if (index < 0) continue;
    append(value.slice(start, index));
    nodes.push(h("span", { "data-highlight": "" }, phrase));
    start = index + phrase.length;
  }
  append(value.slice(start));
  return h(as, { "data-content": "home." + path }, nodes);
}
Copy.props = ["as", "path", "highlights"];
</script>
<template>
  <Copy
    as="a"
    path="header.logo"
    data-content-group="logo"
    data-content-title="Logo"
    href="#top"
    class="fixed left-[4vw] top-0 z-20 grid size-[1.5em] place-items-center bg-black text-white font-gothic text-[clamp(2.25rem,3.2vw,4rem)] leading-none"
    :aria-label="t('home.header.logoLabel')"
  />
  <div id="smooth-wrapper">
    <div id="smooth-content" class="relative">
      <main id="top">
        <section
          data-content-group="hero"
          data-content-title="Hero"
          class="poster relative isolate bg-white grid min-h-svh place-items-center overflow-hidden"
          :aria-label="t('home.hero.label')"
        >
          <div class="hero-camera absolute inset-0">
            <div class="cover">
              <span class="wing wing-left" aria-hidden="true"></span>
              <span class="wing wing-right" aria-hidden="true"></span>
            </div>
          </div>
          <Copy as="p" class="scroll-hint label" path="hero.scrollHint" />
          <Copy
            as="h1"
            path="hero.title"
            class="metallic-title lg:relative z-10 whitespace-nowrap font-gothic max-lg:absolute max-lg:bottom-(--title-bottom) lg:col-start-2 lg:row-start-1"
          />
          <Copy
            as="span"
            path="hero.name"
            class="corner-label label absolute left-[4vw]"
          />
          <span class="corner-label label absolute right-[4vw]">
            <button
              v-if="hasEnglish"
              type="button"
              class="mr-3 py-3"
              :lang="locale === 'ru' ? 'en' : 'ru'"
              :aria-label="locale === 'ru' ? 'English' : 'Русский'"
              @click="selectLocale(locale === 'ru' ? 'en' : 'ru')"
            >
              {{ locale === "ru" ? "EN" : "RU" }}
            </button>
            <Copy
              as="a"
              path="header.book"
              class="py-4"
              href="https://t.me/m1ssm4kima"
              target="_blank"
              rel="noopener noreferrer"
            />
          </span>
        </section>
        <section
          id="portfolio"
          class="relative isolate grid h-dvh grid-rows-1 place-items-center overflow-x-clip"
        >
          <div
            class="pointer-events-none absolute inset-x-4 md:inset-x-24 -z-10 flex justify-center select-none"
          >
            <Copy
              as="h2"
              path="portfolio.title"
              data-fit-title
              class="metallic-title w-max shrink-0 whitespace-nowrap"
            />
          </div>
          <div
            class="strip relative w-full touch-pan-y select-none"
            role="group"
            :aria-label="t('home.portfolio.instruction')"
          ></div>
          <div
            class="genres absolute inset-x-0 bottom-24 flex items-center justify-center gap-[4vw] md:gap-12"
            role="group"
            :aria-label="t('home.portfolio.genre')"
          >
            <Copy
              as="button"
              path="portfolio.studio"
              data-genre="studio"
              aria-pressed="true"
            />
            <Copy
              as="button"
              path="portfolio.pregnancy"
              data-genre="pregnancy"
              aria-pressed="false"
            />
            <Copy
              as="button"
              path="portfolio.outside"
              data-genre="outside"
              aria-pressed="false"
            />
          </div>
        </section>
        <section
          id="about"
          class="relative isolate mx-auto grid max-w-[110rem] items-center gap-10 px-[8vw] py-24 md:min-h-screen md:grid-cols-2 md:gap-[6vw]"
        >
          <figure class="relative mx-auto w-4/5 -rotate-6">
            <div class="portrait aspect-[3/4]"></div>
          </figure>
          <div
            class="space-y-6 text-lg leading-snug tracking-tight md:text-[clamp(1.2rem,1.65vw,2rem)]"
          >
            <Copy
              as="h2"
              path="about.title"
              class="metallic-title relative w-max whitespace-nowrap mb-6 max-md:mx-auto max-md:-mt-[1em] md:-ml-[1.4em]"
            />
            <Copy
              as="p"
              path="about.intro"
              highlights="Анна Михайлова|С 2014 года|женские портреты"
            />
            <Copy
              as="p"
              path="about.experience"
              highlights="штатным фотографом|Buon Giorno|Daily Studio|куратором курса|выставку «Предвкушение красоты»"
            />
          </div>
        </section>
        <section
          id="prices"
          class="flex h-dvh flex-col justify-center-safe gap-[1.5dvh] overflow-y-auto py-24"
        >
          <Copy
            as="h2"
            path="prices.title"
            class="metallic-title relative mx-auto w-fit shrink-0"
          />
          <div
            class="price-stage min-h-72 flex-1 overflow-x-auto overscroll-x-contain md:max-h-[62.5vw]"
            role="region"
            :aria-label="t('home.prices.options')"
            tabindex="0"
          >
            <ul class="divide-y divide-neutral-300 mx-auto w-[88%] max-w-3xl">
              <li>
                <Copy as="span" path="prices.shortDuration" /><Copy
                  as="small"
                  path="prices.shortRetouch"
                /><Copy as="b" path="prices.shortCost" />
              </li>
              <li>
                <Copy as="span" path="prices.standardDuration" /><Copy
                  as="small"
                  path="prices.standardRetouch"
                /><Copy as="b" path="prices.standardCost" />
              </li>
              <li>
                <Copy as="span" path="prices.extendedDuration" /><Copy
                  as="small"
                  path="prices.extendedRetouch"
                /><Copy as="b" path="prices.extendedCost" />
              </li>
            </ul>
          </div>
          <div
            class="mx-auto grid w-[90%] max-w-6xl shrink-0 items-start gap-3 md:grid-cols-2 md:gap-x-[7vw] md:gap-y-5"
          >
            <Copy
              as="p"
              path="prices.included"
              class="max-w-prose text-sm leading-snug md:text-base xl:text-lg"
            />
            <div class="md:row-span-2">
              <Copy as="h3" path="prices.extra" class="label mb-2" />
              <dl
                class="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm text-neutral-700 lg:text-base"
              >
                <Copy as="dt" path="prices.studio" />
                <Copy as="dd" path="prices.studioCost" />
                <Copy as="dt" path="prices.makeup" />
                <Copy as="dd" path="prices.makeupCost" />
                <Copy as="dt" path="prices.style" />
                <Copy as="dd" path="prices.styleCost" />
              </dl>
            </div>
            <Copy
              as="a"
              path="prices.book"
              class="label inline-block justify-self-start bg-ink px-8 py-3 text-white"
              href="https://t.me/m1ssm4kima"
              target="_blank"
              rel="noopener noreferrer"
            />
          </div>
        </section>
      </main>
      <footer
        class="relative isolate flex flex-col items-center justify-center gap-12 overflow-hidden py-24 md:min-h-screen"
        id="contacts"
      >
        <Copy
          as="div"
          path="contacts.brand"
          class="metallic-title relative font-gothic text-[14vw] leading-tight"
        />
        <Copy as="h2" path="contacts.title" class="sr-only" />
        <div class="label flex gap-10">
          <Copy
            as="a"
            path="contacts.telegram"
            href="https://t.me/m1ssm4kima"
            target="_blank"
            rel="noopener noreferrer"
          /><Copy
            as="a"
            path="contacts.vk"
            href="https://vk.com/nyura_mikhaylova"
            target="_blank"
            rel="noopener noreferrer"
          />
        </div>
        <Copy as="a" path="contacts.top" class="label text-muted" href="#top" />
      </footer>
    </div>
  </div>
  <dialog
    data-content-group="gallery"
    data-content-title="Photo viewer"
    class="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-white text-ink"
    :aria-label="t('home.gallery.label')"
  >
    <div class="lightbox h-full touch-pan-y"></div>
    <Copy
      as="button"
      path="gallery.close"
      class="close label absolute right-4 top-4 bg-white p-3"
      autofocus
    />
    <div
      class="label absolute inset-x-0 bottom-0 mx-auto flex w-fit items-center gap-5 bg-white p-3"
    >
      <Copy as="button" path="gallery.previous" data-step="-1" /><output
        aria-live="polite"
      ></output
      ><Copy as="button" path="gallery.next" data-step="1" />
    </div>
  </dialog>
</template>
