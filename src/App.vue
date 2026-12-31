<script setup>
import { h, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";

import favicon from "../assets/icons/favicon.svg?raw";
import trackUrl from "../assets/audio/kai-angel-andy-warhol-clip.mp3";
import { hasEnglish, selectLocale } from "./i18n.js";

const { t, locale } = useI18n();

// Reuse the outlined wordmark without the favicon background.
const logoPath = favicon.match(/<path[^>]*\sd="([^"]+)"/)[1];

const bookingLink = {
  href: "https://t.me/m1ssm4kima",
  target: "_blank",
  rel: "noopener noreferrer",
  class:
    "label inline-block solid-link engaged:bg-white engaged:text-ink engaged:inset-ring-1 engaged:inset-ring-ink px-8 py-3 short-landscape:py-1.5",
};

const track = ref(null);
const playing = ref(false);
const remaining = ref("00:31");

onMounted(() => {
  track.value.src = trackUrl;
});

async function toggleTrack() {
  const audio = track.value;
  if (!audio.paused) {
    audio.pause();
    return;
  }
  if (audio.error) audio.load();
  try {
    await audio.play();
  } catch (error) {
    if (error.name !== "AbortError") {
      playing.value = false;
      remaining.value = "—:—";
      console.warn("Track playback failed", error);
    }
  }
}

function updateTime(event) {
  const audio = event.target;
  if (!Number.isFinite(audio.duration)) return;
  const duration = Math.ceil(audio.duration);
  const seconds = audio.ended
    ? duration
    : Math.ceil(audio.duration - audio.currentTime);
  remaining.value = [Math.floor(seconds / 60), seconds % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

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

function PriceItem(_, { slots }) {
  return h(
    "li",
    {
      class: [
        "grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 py-5 group-has-[canvas]/stage:price-target",
        "[&>span]:text-body [&>span]:tracking-tight",
        "[&>small]:row-start-2 [&>small]:text-caption [&>small]:text-muted",
        "[&>b]:col-start-2 [&>b]:row-span-2 [&>b]:row-start-1 [&>b]:whitespace-nowrap [&>b]:font-normal [&>b]:tracking-tight [&>b]:text-lead [&>b]:leading-none",
      ],
    },
    slots.default(),
  );
}
</script>
<template>
  <div
    id="preloader"
    data-content-group="hero"
    data-content-title="Hero"
    class="intro-screen fixed z-40 select-none touch-none [[data-loading]_&]:grid after:pointer-events-none after:absolute after:inset-0 after:bg-[url(../assets/images/decor/grain.svg)] after:opacity-5"
    lang="en"
    role="status"
  >
    <div class="loading-logo relative" aria-hidden="true">
      <svg class="size-full" viewBox="0 0 1000 1000">
        <defs><path id="ona-mark" :d="logoPath" /></defs>
        <use href="#ona-mark" opacity=".25" />
        <use
          href="#ona-mark"
          class="logo-fill [clip-path:inset(var(--unfilled)_0_0)] [--unfilled:100%]"
        />
      </svg>
      <canvas
        width="400"
        height="400"
        class="absolute inset-0 size-full opacity-0"
      ></canvas>
    </div>
    <Copy as="span" path="preloader.connecting" />
  </div>
  <Copy
    as="a"
    path="header.logo"
    data-content-group="logo"
    data-content-title="Logo"
    href="#top"
    class="fixed left-(--container-inset) top-0 z-20 grid size-[1.5em] place-items-center solid-link font-gothic text-logo leading-none"
    :aria-label="t('home.header.logoLabel')"
  />
  <main id="top">
    <section
      data-content-group="hero"
      data-content-title="Hero"
      class="poster group/hero h-[max(100svh,32rem)] low-hero:h-svh relative isolate bg-white min-h-svh overflow-hidden"
      :aria-label="t('home.hero.label')"
    >
      <div
        class="hero-camera absolute inset-0 grid place-items-center py-(--section-padding) lg:grid-cols-[1fr_auto_1fr] lg:[align-content:end] lg:items-baseline lg:px-(--container-inset)"
      >
        <div
          class="cover absolute left-1/2 aspect-4/3 -translate-x-1/2 origin-[50%_85%] animate-breathe"
        >
          <span
            class="wing wing-left absolute inset-0 pointer-events-none before:right-[calc(50%+var(--wing-offset))] before:origin-[92%_55%]"
            aria-hidden="true"
          ></span>
          <span
            class="wing wing-right absolute inset-0 pointer-events-none before:left-[calc(50%+var(--wing-offset))] before:origin-[8%_55%]"
            aria-hidden="true"
          ></span>
        </div>
        <Copy
          as="h1"
          path="hero.title"
          class="metallic-title leading-[1.36] [text-box:trim-end_text_alphabetic] lg:relative z-10 whitespace-nowrap font-gothic max-lg:absolute max-lg:bottom-(--title-bottom) lg:col-start-2 lg:row-start-1"
        />
        <Copy
          as="span"
          path="hero.name"
          class="corner-label label max-lg:left-(--container-inset) lg:col-start-1 lg:justify-self-start"
        />
        <span
          class="corner-label label max-lg:right-(--container-inset) lg:col-start-3 lg:justify-self-end"
        >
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
      </div>
      <div
        class="scroll-hint intro-screen pointer-events-none absolute group-[.is-zooming]/hero:grid"
        lang="en"
      >
        <div class="loading-logo relative" aria-hidden="true">
          <svg class="size-full" viewBox="0 0 1000 1000">
            <use href="#ona-mark" />
          </svg>
          <canvas
            width="400"
            height="400"
            class="absolute inset-0 size-full"
          ></canvas>
        </div>
        <Copy as="p" path="hero.scrollHint" />
      </div>
    </section>
    <section
      id="portfolio"
      class="relative isolate grid h-dvh grid-rows-1 place-items-center overflow-x-clip"
    >
      <div
        class="container pointer-events-none absolute inset-x-0 max-md:-translate-y-[25vw] -z-10 flex justify-center select-none"
      >
        <Copy
          as="h2"
          path="portfolio.title"
          class="metallic-title relative not-has-[canvas]:grid not-has-[canvas]:place-content-center not-has-[canvas]:text-decor w-max shrink-0 whitespace-nowrap"
        />
      </div>
      <div
        class="strip relative w-full touch-pan-y select-none"
        role="group"
        :aria-label="t('home.portfolio.instruction')"
      ></div>
      <div
        class="container absolute inset-x-0 bottom-(--section-padding) flex flex-wrap items-center justify-center gap-[4vw] md:gap-12"
        role="group"
        :aria-label="t('home.portfolio.genre')"
      >
        <Copy
          as="button"
          path="portfolio.studio"
          lang="en"
          class="genre-button"
          data-genre="studio"
          aria-pressed="true"
        />
        <Copy
          as="button"
          path="portfolio.pregnancy"
          lang="en"
          class="genre-button"
          data-genre="pregnancy"
          aria-pressed="false"
        />
        <Copy
          as="button"
          path="portfolio.outside"
          lang="en"
          class="genre-button"
          data-genre="outside"
          aria-pressed="false"
        />
      </div>
    </section>
    <section
      id="about"
      class="container relative isolate grid items-center gap-10 md:min-h-screen md:grid-cols-2 md:[--column-gap:min(6vw,var(--container-width)*0.06)] md:gap-(--column-gap)"
    >
      <figure class="relative mx-auto w-4/5 -rotate-6 md:w-7/10">
        <audio
          ref="track"
          preload="none"
          @play="playing = true"
          @pause="playing = false"
          @timeupdate="updateTime"
          @ended="updateTime"
        ></audio>
        <button
          type="button"
          class="group/track block w-full"
          :aria-pressed="playing"
          :aria-label="t('home.about.track')"
          @click="toggleTrack"
        >
          <span
            class="portrait relative isolate block aspect-[3/4] overflow-hidden"
          >
            <span
              class="portrait-zoom pointer-events-none absolute inset-0 isolate"
              aria-hidden="true"
              hidden
            >
              <span
                v-for="channel in ['#f00', '#0f0', '#00f']"
                :key="channel"
                :style="{ backgroundColor: channel }"
                class="absolute inset-0 bg-cover bg-center bg-blend-multiply mix-blend-screen [background-image:var(--portrait-image)]"
              ></span>
            </span>
          </span>
          <span
            class="track-caption absolute bottom-full inset-x-0 flex items-center gap-2 py-2 text-caption tracking-tight max-md:gap-1 max-md:text-[clamp(12px,3.5vw,18px)] data-overlay:bottom-auto data-overlay:bg-white data-overlay:pl-8 data-overlay:pr-2"
          >
            <span aria-hidden="true" class="w-[1em] text-[.8em]">{{
              playing ? "Ⅱ" : "▶"
            }}</span>
            <Copy
              as="span"
              path="about.track"
              lang="en"
              class="underline-offset-[0.18em] group-hover/track:underline group-focus-visible/track:underline"
            />
            <span aria-hidden="true" class="ml-auto tabular-nums">{{
              remaining
            }}</span>
          </span>
        </button>
      </figure>
      <div
        class="space-y-6 [--highlight-color:var(--color-black)] [&>p]:text-black/30 text-lead leading-snug tracking-tight md:[&>p]:-ml-(--column-gap)"
      >
        <Copy
          as="h2"
          path="about.title"
          class="metallic-title relative w-max whitespace-nowrap mb-6 max-md:mx-auto max-md:-mt-[1em] md:-ml-[1.4em]"
        />
        <Copy
          as="p"
          path="about.intro"
          highlights="Анна Михайлова|С 2014 года|women"
        />
        <Copy
          as="p"
          path="about.experience"
          highlights="staff photographer|курировала курс|exhibition"
        />
        <Copy
          as="p"
          path="about.moment"
          highlights="favorite moment|«Это точно я?»"
        />
      </div>
    </section>
    <section
      id="prices"
      class="price-layout group/prices flex h-dvh flex-col compact:gap-2 short-landscape:gap-1 justify-center-safe gap-[1.5dvh] overflow-y-auto"
    >
      <Copy
        as="h2"
        path="prices.title"
        class="price-title metallic-title relative mx-auto w-fit shrink-0 whitespace-nowrap group-has-[.price-stage_canvas]/prices:mb-[calc(-0.74em-1.5dvh)] [@media(width<23rem)_and_(height<46rem)]:translate-x-2"
      />
      <div
        class="price-stage group/stage min-h-[calc(var(--stage-min,18rem)+var(--fall-space,0px))] compact:[--stage-min:13.5rem] short-landscape:[--stage-min:10rem] flex-1 overflow-x-auto overscroll-x-contain md:max-h-[calc(62.5vw+var(--fall-space,0px))]"
        role="region"
        :aria-label="t('home.prices.options')"
        tabindex="0"
      >
        <ul
          class="divide-y divide-neutral-300 mx-auto w-[88%] max-w-3xl group-has-[canvas]/stage:price-grid"
        >
          <PriceItem>
            <Copy as="span" path="prices.shortDuration" /><Copy
              as="small"
              path="prices.shortRetouch"
            /><Copy as="b" path="prices.shortCost" />
          </PriceItem>
          <PriceItem>
            <Copy as="span" path="prices.standardDuration" /><Copy
              as="small"
              path="prices.standardRetouch"
            /><Copy as="b" path="prices.standardCost" />
          </PriceItem>
          <PriceItem>
            <Copy as="span" path="prices.extendedDuration" /><Copy
              as="small"
              path="prices.extendedRetouch"
            /><Copy as="b" path="prices.extendedCost" />
          </PriceItem>
        </ul>
      </div>
      <div
        class="container price-copy relative flex shrink-0 flex-col items-start gap-3 text-left compact:gap-2 md:gap-5 short-landscape:gap-1"
      >
        <Copy
          as="p"
          path="prices.included"
          class="text-lead text-pretty leading-snug compact:leading-tight short-landscape:leading-[1.2]"
        />
        <Copy as="a" path="prices.book" v-bind="bookingLink" />
      </div>
    </section>
  </main>
  <footer
    class="relative isolate grid grid-rows-[1fr_auto_1fr] justify-items-center overflow-hidden md:min-h-screen before:left-[max(-10vw,-13svh)] after:right-[max(-10vw,-13svh)] after:-scale-x-100 after:[animation-delay:-2s]"
    id="contacts"
    :aria-label="t('home.contacts.title')"
  >
    <Copy
      as="h2"
      path="contacts.brand"
      class="metallic-title relative row-start-2 mx-auto w-fit"
    />
    <div
      class="container row-start-3 flex flex-col items-center text-center text-caption"
    >
      <Copy
        as="p"
        path="contacts.caption"
        lang="en"
        class="mt-4 tracking-tight text-lead"
      />
      <Copy
        as="a"
        path="contacts.telegram"
        lang="en"
        class="mt-12 mb-auto"
        v-bind="bookingLink"
      />
      <Copy
        as="a"
        path="contacts.credit"
        class="label mt-12 text-muted"
        href="https://d1eruki.github.io/port-heaven/"
        target="_blank"
        rel="noopener noreferrer"
      />
    </div>
  </footer>
  <dialog
    data-content-group="gallery"
    data-content-title="Photo viewer"
    class="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-white text-ink backdrop:bg-transparent"
    :aria-label="t('home.gallery.label')"
  >
    <div
      class="lightbox h-full touch-pan-y [&_picture_img]:object-contain"
    ></div>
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
