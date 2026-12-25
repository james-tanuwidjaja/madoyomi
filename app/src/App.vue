<script setup lang="ts">
import { RouterView, useRoute } from "vue-router";
import AppShell from "./components/AppShell.vue";
import BackendGate from "./components/BackendGate.vue";
import CloseDialog from "./components/CloseDialog.vue";
import PlayerWindowNotice from "./components/PlayerWindowNotice.vue";
import { useBackGestures } from "./composables/useBack";
import { usePlayerRouting } from "./composables/usePlayerRouting";

// The reader takes the whole window: its route is `bare`, without the shell.
const route = useRoute();
// The mouse's back button and Alt+← go back, on every page
useBackGestures();
// A session in the Madoyomi window opens the player view, wherever it was started from
usePlayerRouting();
</script>

<template>
  <BackendGate>
    <RouterView v-if="route.meta.bare" />
    <AppShell v-else>
      <RouterView />
    </AppShell>
  </BackendGate>
  <PlayerWindowNotice />
  <CloseDialog />
</template>

<style>
/*
 * The player view (episodes in the Madoyomi window): mpv draws under the page, so the page is transparent and
 * everything but the player (teleported to <body>) is hidden while it is open.
 */
html.player-active,
html.player-active body {
  overflow: hidden;
  background: transparent !important;
}

html.player-active #app {
  visibility: hidden;
}
</style>
