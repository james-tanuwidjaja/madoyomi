<script setup lang="ts">
/** The icons of the player's and the reader's controls (24x24, drawn with the current colour). */
export type PlayerIconName =
  | "back"
  | "play"
  | "pause"
  | "replay10"
  | "forward10"
  | "previous"
  | "stop"
  | "next"
  | "volume"
  | "muted"
  | "subtitles"
  | "audio"
  | "chapters"
  | "episodes"
  | "settings"
  | "popout"
  | "fullscreen"
  | "fullscreenExit"
  | "single"
  | "double"
  | "strip"
  | "stripGap"
  | "rtl"
  | "ltr"
  | "shift"
  | "list";

defineProps<{ name: PlayerIconName }>();

const PATHS: Record<PlayerIconName, string> = {
  back: "M20 12H4M10.5 5.5L4 12l6.5 6.5",
  play: "M8 5.5l11 6.5-11 6.5z",
  pause: "M8 6v12M15.8 6v12",
  replay10: "M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4",
  forward10: "M20 12a8 8 0 1 1-2.5-5.8M20 4v4h-4",
  previous: "M6 5.5v13M18 6l-8.5 6 8.5 6z",
  stop: "M7 7h10v10H7z",
  next: "M18 5.5v13M6 6l8.5 6L6 18z",
  volume: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11",
  muted: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5",
  subtitles:
    "M5 5.5h14A1.5 1.5 0 0 1 20.5 7v10a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17V7A1.5 1.5 0 0 1 5 5.5zM7 11.5h3M13 11.5h4M7 15h6M16 15h1",
  audio:
    "M9 17.5v-11l10-2v11M9 17.5a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M19 15.5a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0",
  chapters: "M7 4.5h10V20l-5-3.8L7 20z",
  episodes: "M4 6.5h16M4 12h16M4 17.5h9M16.5 15v5l4-2.5z",
  settings:
    "M4 7h8.8M17.2 7H20M4 17h2.8M11.2 17H20M12.8 7a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0M6.8 17a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0",
  popout:
    "M13.5 4.5h6v6M19.5 4.5L11 13M10 5.5H6A1.5 1.5 0 0 0 4.5 7v11A1.5 1.5 0 0 0 6 19.5h11a1.5 1.5 0 0 0 1.5-1.5v-4",
  fullscreen: "M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15",
  fullscreenExit: "M9 4.5V9H4.5M19.5 9H15V4.5M15 19.5V15h4.5M4.5 15H9v4.5",
  single: "M7 4h10v16H7z",
  double: "M3.5 5H11v14H3.5zM13 5h7.5v14H13z",
  strip: "M7 3v18M17 3v18M7 9h10M7 15h10",
  stripGap: "M7 3h10v4.5H7zM7 9.75h10v4.5H7zM7 16.5h10V21H7z",
  rtl: "M19 9H5M9.5 4.5L5 9l4.5 4.5M5 19h14",
  ltr: "M5 9h14M14.5 4.5L19 9l-4.5 4.5M5 19h14",
  shift: "M8.5 5h7v14h-7zM4 7.5v9M20 7.5v9",
  list: "M4 6.5h16M4 12h16M4 17.5h10",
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
    :stroke-width="name === 'pause' ? 3.6 : 1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="PATHS[name]" :fill="name === 'play' || name === 'stop' ? 'currentColor' : 'none'" />
    <text v-if="name === 'replay10' || name === 'forward10'" x="12" y="15.2">10</text>
  </svg>
</template>

<style scoped>
.icon {
  display: block;
  flex: none;
}

text {
  fill: currentColor;
  font-size: 8.5px;
  font-weight: var(--font-weight-bold);
  stroke: none;
  text-anchor: middle;
}
</style>
