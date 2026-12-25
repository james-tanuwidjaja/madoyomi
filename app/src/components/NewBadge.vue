<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useNewFeaturesStore } from "../stores/newFeatures";
import type { NewFeatureId } from "../utils/newFeatures";

/**
 * Marks where a new feature (utils/newFeatures.ts) is, beside its name: the New badge until the user has seen it here,
 * and the glow when a click in the notification led here. The badge stays while its page is open.
 */
const props = defineProps<{ feature: NewFeatureId }>();
const features = useNewFeaturesStore();
const isNew = ref(features.isUnshown(props.feature));
const anchor = ref<HTMLElement | null>(null);

const GLOW_MS = 3000;
let observer: IntersectionObserver | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

const area = () => anchor.value?.closest<HTMLElement>(".row, .card, [data-feature-area]");

onMounted(() => {
  const el = area();
  if (!el || !isNew.value || typeof IntersectionObserver === "undefined") return;
  observer = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    features.markShown(props.feature);
    observer?.disconnect();
  });
  observer.observe(el);
});

onMounted(() => {
  watch(
    () => features.target === props.feature,
    async (aimed) => {
      if (!aimed) return;
      // the section of Settings it's in has just opened
      await nextTick();
      glow();
    },
    { immediate: true, flush: "post" },
  );
});

onBeforeUnmount(() => {
  observer?.disconnect();
  clearTimeout(timer);
});

function glow() {
  const el = area();
  if (!el) return;
  features.arrived();
  el.scrollIntoView?.({ block: "center" });
  el.querySelector<HTMLElement>("button, select, input, a[href]")?.focus({ preventScroll: true });
  clearTimeout(timer);
  el.classList.remove("feature-glow");
  // a second click on the same one starts it again
  void el.offsetWidth;
  el.classList.add("feature-glow");
  timer = setTimeout(() => el.classList.remove("feature-glow"), GLOW_MS);
}
</script>

<template>
  <span ref="anchor" class="new-badge" :data-feature="feature">
    <span v-if="isNew" class="badge new">New</span>
  </span>
</template>

<style scoped>
.new-badge:not(:empty) {
  margin-left: var(--space-2);
}

.badge {
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
  font-weight: var(--font-weight-semibold);
  line-height: 20px;
}
</style>
