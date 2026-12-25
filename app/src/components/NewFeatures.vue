<script setup lang="ts">
import { useRouter } from "vue-router";
import { useChangelogStore } from "../stores/changelog";
import { useNewFeaturesStore } from "../stores/newFeatures";
import type { NEW_FEATURES } from "../utils/newFeatures";
import AppIcon from "./AppIcon.vue";

/**
 * The notification in the corner after an update: the new features that weren't clicked yet, each with a dot. A click
 * closes it, so it doesn't cover what it leads to, and goes to where the feature is, which glows (NewBadge). The rail
 * keeps an indicator while one is left, which opens it again. An update with no new feature only says so, with the way
 * to what changed.
 */
type Feature = (typeof NEW_FEATURES)[number];
const features = useNewFeaturesStore();
const changelog = useChangelogStore();
const router = useRouter();

async function go(feature: Feature) {
  features.open = false;
  features.markOpened(feature.id);
  await router.push(feature.to);
  features.aim(feature.id);
}

function seeAll() {
  features.seeAll();
  features.open = false;
}
</script>

<template>
  <section
    v-if="features.open"
    class="new-features"
    aria-labelledby="new-features-title"
    data-testid="new-features"
  >
    <header>
      <h2 id="new-features-title" role="status">
        {{
          features.updated
            ? `Madoyomi was updated to ${changelog.version}`
            : "New features in Madoyomi"
        }}
      </h2>
      <button
        type="button"
        class="btn btn-plain btn-icon"
        data-action="close-new-features"
        aria-label="Close"
        title="Close"
        @click="features.open = false"
      >
        <AppIcon name="close" />
      </button>
    </header>
    <template v-if="features.unopened.length">
      <p>Click a new feature to see where it is.</p>
      <ul>
        <li v-for="f in features.unopened" :key="f.id">
          <button type="button" class="feature" :data-new-feature="f.id" @click="go(f)">
            <span class="dot-place">
              <span class="new-dot" data-testid="new-dot">
                <span class="sr-only">New:</span>
              </span>
            </span>
            <span class="text">
              <span class="title">{{ f.title }}</span>
              <span class="summary">{{ f.text }}</span>
            </span>
            <AppIcon class="arrow" name="chevron" :size="16" />
          </button>
        </li>
      </ul>
    </template>
    <div class="actions">
      <button
        v-if="features.unopened.length"
        type="button"
        class="btn btn-plain"
        data-action="see-all-features"
        @click="seeAll"
      >
        Mark all as seen
      </button>
      <button type="button" class="btn" data-action="show-all-changes" @click="changelog.show()">
        All changes
      </button>
    </div>
  </section>
</template>

<style scoped>
.new-features {
  position: fixed;
  right: var(--space-5);
  bottom: var(--space-5);
  z-index: 44;
  display: grid;
  gap: var(--space-3);
  width: min(400px, calc(100vw - 2 * var(--space-5)));
  max-height: calc(100vh - 2 * var(--space-5));
  padding: var(--space-4);
  overflow: auto;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface-raised);
  box-shadow: var(--shadow-flyout);
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

h2,
p,
ul {
  margin: 0;
}

h2 {
  font-size: var(--font-size-body-large);
  font-weight: var(--font-weight-semibold);
}

p,
.summary {
  color: var(--color-text-secondary);
}

ul {
  display: grid;
  gap: var(--space-1);
  padding: 0;
  list-style: none;
}

.feature {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  width: 100%;
  padding: var(--space-2);
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.feature:hover {
  background: var(--color-fill);
}

.dot-place {
  flex: none;
  display: grid;
  place-items: center;
  width: 16px;
}

.text {
  display: grid;
  flex: 1;
  gap: 2px;
  min-width: 0;
}

.title {
  font-weight: var(--font-weight-semibold);
}

.summary {
  font-size: var(--font-size-caption);
}

.arrow {
  flex: none;
  color: var(--color-text-tertiary);
  transform: rotate(-90deg);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
}
</style>
