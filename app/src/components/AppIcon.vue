<script lang="ts">
/** Line icons on a 24 px grid: each is one path. */
const ICONS = {
  library:
    "M5 3.5h2A1.5 1.5 0 0 1 8.5 5v14A1.5 1.5 0 0 1 7 20.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5zM10 3.5h2A1.5 1.5 0 0 1 13.5 5v14a1.5 1.5 0 0 1-1.5 1.5h-2A1.5 1.5 0 0 1 8.5 19V5A1.5 1.5 0 0 1 10 3.5zM14.6 5.6l3-.8a1 1 0 0 1 1.2.7l3 12.9a1 1 0 0 1-.7 1.2l-2.6.7a1 1 0 0 1-1.2-.7z",
  updates: "M18 9a6 6 0 0 0-12 0c0 6-2.5 7.5-2.5 7.5h17S18 15 18 9zM10 20a2.2 2.2 0 0 0 4 0",
  history: "M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M12 7.5V12l3 2",
  browse: "M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M15.5 8.5l-2 5-5 2 2-5z",
  extensions:
    "M9.5 5a2 2 0 0 1 4 0v1.5H17A1.5 1.5 0 0 1 18.5 8v3H17a2 2 0 0 0 0 4h1.5v3a1.5 1.5 0 0 1-1.5 1.5h-3.5V18a2 2 0 0 0-4 0v1.5H6A1.5 1.5 0 0 1 4.5 18v-3.5H6a2 2 0 0 0 0-4H4.5V8A1.5 1.5 0 0 1 6 6.5h3.5z",
  downloads: "M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14",
  settings:
    "M4 7h8.8M17.2 7H20M4 17h2.8M11.2 17H20M12.8 7a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0M6.8 17a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0",
  help: "M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M9.6 9.5a2.5 2.5 0 0 1 4.9.7c0 1.7-2.5 2-2.5 3.6M12 16.7v.05",
  back: "M20 12H4M10.5 5.5L4 12l6.5 6.5",
  search: "M4.5 11a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M16 16l4.5 4.5",
  refresh: "M19.5 12a7.5 7.5 0 1 1-2.2-5.3L20 9.3M20 4.5v4.8h-4.8",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  chevron: "M6.5 9.5L12 15l5.5-5.5",
  check: "M5 12.5l4.5 4.5L19 7.5",
  sort: "M7.5 5v14M4 15.5L7.5 19l3.5-3.5M13.5 7H20M13.5 12H18M13.5 17h2.5",
  filter: "M4 7h16M7 12h10M10 17h4",
  folder:
    "M3.5 7A1.5 1.5 0 0 1 5 5.5h4L11 8h8a1.5 1.5 0 0 1 1.5 1.5V17a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17z",
  swap: "M4 8.5h15M15.5 5L19 8.5 15.5 12M20 15.5H5M8.5 12L5 15.5 8.5 19",
  trash: "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7",
  bookmark: "M7 4.5h10V20l-5-3.8L7 20z",
  close: "M6 6l12 12M18 6L6 18",
  edit: "M5 19l1-4L16 5l3 3L9 18zM13.8 7.2l3 3",
  rename:
    "M12 5v14M9.5 4.5A2.5 2.5 0 0 1 12 7a2.5 2.5 0 0 1 2.5-2.5M9.5 19.5A2.5 2.5 0 0 0 12 17a2.5 2.5 0 0 0 2.5 2.5",
  play: "M8 5.5l10 6.5-10 6.5z",
  external:
    "M13.5 4.5h6v6M19.5 4.5L11 13M10 5.5H6A1.5 1.5 0 0 0 4.5 7v11A1.5 1.5 0 0 0 6 19.5h11a1.5 1.5 0 0 0 1.5-1.5v-4",
  plus: "M12 5v14M5 12h14",
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  top: "M5 4.5h14M12 20V9M6.5 14L12 8.5l5.5 5.5",
  star: "M12 4l2.5 5.1 5.6.8-4.05 3.95.95 5.6L12 16.8 7 19.45l.95-5.6L3.9 9.9l5.6-.8z",
  sparkle: "M11 4l1.9 5.1L18 11l-5.1 1.9L11 18l-1.9-5.1L4 11l5.1-1.9zM18.5 16v4.5M16.25 18.25h4.5",
  select: "M4 6.5l1.8 1.8L9 5M4 13l1.8 1.8L9 11.5M12.5 7H20M12.5 13.5H20M6 19.5h14",
} as const;

export type IconName = keyof typeof ICONS;
</script>

<script setup lang="ts">
/** One of the app's icons, drawn with `currentColor`. `filled` fills its shape (a bookmark that is set). */
withDefaults(defineProps<{ name: IconName; size?: number; filled?: boolean }>(), { size: 20 });
</script>

<template>
  <svg
    class="app-icon"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    :fill="filled ? 'currentColor' : 'none'"
    stroke="currentColor"
    :stroke-width="name === 'more' ? 3 : 1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="ICONS[name]" />
  </svg>
</template>

<style scoped>
.app-icon {
  flex: none;
}
</style>
