import chainUrl from "../assets/audio/chain.wav";

let context, buffer, loading;

export function audioContext() {
  if (window.AudioContext) context ??= new AudioContext();
  return context;
}

export function setupChainAudio() {
  if (!window.AudioContext) return;
  async function unlock(event) {
    if (!event.isTrusted || (buffer && context.state === "running")) return;
    try {
      audioContext();
      if (context.state !== "running") await context.resume();
      if (buffer || loading) return;
      loading = true;
      const response = await fetch(chainUrl);
      if (!response.ok) throw new Error("Chain audio unavailable");
      buffer = await context.decodeAudioData(await response.arrayBuffer());
    } catch (error) {
      console.warn("Chain sound unavailable", error);
      loading = false;
    }
  }
  // Wheel input alone cannot unlock audio in every browser.
  window.addEventListener("wheel", unlock, { once: true, passive: true });
  for (const type of ["pointerdown", "pointerup", "keydown"])
    window.addEventListener(type, unlock, { capture: true });
}

// BigSoundBank CC0: 0359, 0360, 0361, 0357, 0358. Each row is one
// recording, ordered from gentle to sharp. Three 0359 hits follow.
const recordings = [
  [0, 1, 2, 3, 4],
  [5, 6, 7],
  [8, 9, 10],
  [11, 12, 13],
  [14, 15],
];
const clipDuration = 0.24;
const hitsStart = 16 * clipDuration;
const hitDuration = 0.14;
let previous,
  next = 0;

function play(offset, duration, gain, rate) {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const volume = context.createGain();
  volume.gain.value = gain;
  source.connect(volume).connect(context.destination);
  source.start(context.currentTime, offset, duration);
}

function ready() {
  return buffer && !document.hidden && context.state === "running";
}

export function landTag(index) {
  if (!ready()) return;
  // Each hook has its own impact. Leave room for it before the chain settles.
  play(hitsStart + index * hitDuration, hitDuration, 0.36, 0.92);
  next = context.currentTime + 0.2;
}

export function rattle(strength) {
  if (!ready() || strength < 0.12 || context.currentTime < next) return;
  const level = Math.min(1, strength);
  const choices = recordings.filter((row) => row !== previous);
  const row = choices[Math.floor(Math.random() * choices.length)];
  previous = row;
  const clip =
    row[Math.floor((level * 0.7 + Math.random() * 0.3) * row.length)];
  next = context.currentTime + 0.36 - level * 0.17 + Math.random() * 0.06;
  play(
    clip * clipDuration,
    clipDuration,
    level * 0.46,
    0.94 + Math.random() * 0.12,
  );
}
