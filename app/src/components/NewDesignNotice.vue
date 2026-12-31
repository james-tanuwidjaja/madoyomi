<script setup lang="ts">
import { ref } from "vue";
import { NEW_DESIGN_URL, OLD_VERSION } from "../stores/changelog";
import { openExternal } from "../utils/openExternal";
import GoBackQuestion from "./GoBackQuestion.vue";

/**
 * For people who have just updated from the old design: what changed, a link to see it on the user guide's site, and
 * the way back to 0.6.0, which asks first. It stays in Settings (OldDesignRow).
 */
const asking = ref(false);
</script>

<template>
  <section class="notice" aria-label="The new design" data-testid="new-design">
    <template v-if="!asking">
      <h3>Madoyomi has a new design</h3>
      <p>
        The whole app looks different from {{ OLD_VERSION }}, and some things have moved. The user
        guide shows the new design and where to find everything.
      </p>
      <p>
        All new versions will build on this design. If you prefer the old one, you can go back to
        {{ OLD_VERSION }}, but it won't get new features or fixes, not even security fixes. You can
        also do that later, in Settings &rarr; General.
      </p>
      <div class="actions">
        <a
          class="btn btn-accent"
          :href="NEW_DESIGN_URL"
          data-action="see-new-design"
          @click.prevent="openExternal(NEW_DESIGN_URL)"
          >See the new design</a
        >
        <button type="button" class="btn" data-action="ask-go-back" @click="asking = true">
          Go back to {{ OLD_VERSION }}&hellip;
        </button>
      </div>
    </template>
    <template v-else>
      <h3>Go back to {{ OLD_VERSION }}?</h3>
      <GoBackQuestion @keep="asking = false" />
    </template>
  </section>
</template>

<style scoped>
.notice {
  display: grid;
  gap: var(--space-3);
  padding: 20px;
  border-radius: var(--radius-md);
  background: var(--color-accent-soft);
}

h3,
p {
  margin: 0;
}

h3 {
  font-size: var(--font-size-body-large);
  font-weight: var(--font-weight-semibold);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-1);
}
</style>
