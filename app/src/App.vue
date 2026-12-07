<script setup lang="ts">
import { RouterView, useRoute } from "vue-router";
import AppShell from "./components/AppShell.vue";
import BackendGate from "./components/BackendGate.vue";
import { useBackGestures } from "./composables/useBack";

// The reader takes the whole window: its route is `bare`, without the shell.
const route = useRoute();
// The mouse's back button and Alt+← go back, on every page
useBackGestures();
</script>

<template>
  <BackendGate>
    <RouterView v-if="route.meta.bare" />
    <AppShell v-else>
      <RouterView />
    </AppShell>
  </BackendGate>
</template>
