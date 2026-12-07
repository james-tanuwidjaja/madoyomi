<script setup lang="ts">
/** The player's control icons (24×24, drawn with the current colour). */
export type PlayerIconName =
  | "back"
  | "play"
  | "pause"
  | "replay10"
  | "forward10"
  | "previous"
  | "next"
  | "volume"
  | "muted"
  | "subtitles"
  | "audio"
  | "speed"
  | "chapters"
  | "popout"
  | "fullscreen"
  | "fullscreenExit";

defineProps<{ name: PlayerIconName }>();

const PATHS: Record<PlayerIconName, string> = {
  back: "M15 5l-7 7 7 7",
  play: "M8 5v14l11-7z",
  pause: "M7 5h4v14H7zM13 5h4v14h-4z",
  replay10: "M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4M10 10v5M13 10h2v5h-2z",
  forward10: "M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4M10 10v5M13 10h2v5h-2z",
  previous: "M6 5v14M18 5L9 12l9 7z",
  next: "M18 5v14M6 5l9 7-9 7z",
  volume: "M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12",
  muted: "M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6",
  subtitles: "M3 5h18v14H3zM6 11h4M12 11h6M6 15h8M16 15h2",
  audio: "M9 18V6l11-2v12M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z",
  speed: "M12 13l4-4M5.6 18.4a9 9 0 1 1 12.8 0",
  chapters: "M4 6h16M4 12h16M4 18h10",
  popout: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  fullscreen: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  fullscreenExit: "M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5",
};
</script>

<template>
  <svg
    class="icon"
    viewBox="0 0 24 24"
    width="22"
    height="22"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="PATHS[name]" :fill="name === 'play' || name === 'pause' ? 'currentColor' : 'none'" />
  </svg>
</template>

<style scoped>
.icon {
  display: block;
  flex: none;
}
</style>
