<script setup lang="ts">
import { computed } from "vue";
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from "reka-ui";
import type { MediaKind, MigrationOptions } from "../api/types";
import { useMigrationOptionsStore } from "../stores/migrationOptions";
import { formatCount } from "../utils/format";
import ErrorNotice from "./ErrorNotice.vue";

/*
 * The last step of a migration, for one title (`from` and `to`) or several (`count`): what to carry over (kept on
 * this device for next time), then Migrate (the old title leaves the library) or Copy (it stays). The parent runs
 * it on `confirm` and closes the dialog when it is done; `pending` and `error` are its state.
 */
const props = defineProps<{
  kind: MediaKind;
  from?: { title: string; sourceName: string };
  to?: { title: string; sourceName: string };
  count?: number;
  pending?: boolean;
  error?: unknown;
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ confirm: [keepOld: boolean] }>();

const store = useMigrationOptionsStore();
const items = computed(() => (props.kind === "anime" ? "episodes" : "chapters"));
const done = computed(() => (props.kind === "anime" ? "watched" : "read"));

const boxes = computed<{ key: keyof MigrationOptions; label: string; hint: string }[]>(() => [
  {
    key: "progress",
    label: "Progress",
    hint: `${done.value[0]!.toUpperCase()}${done.value.slice(1)} marks, bookmarks and where you stopped, matched by ${props.kind === "anime" ? "episode" : "chapter"} number`,
  },
  { key: "categories", label: "Categories", hint: "The categories the old title is in" },
  {
    key: "history",
    label: "History",
    hint: `When you last ${props.kind === "anime" ? "watched" : "read"} the matched ${items.value}`,
  },
  {
    key: "deleteDownloads",
    label: "Delete the old downloads",
    hint: `Deletes the ${items.value} downloaded from the old source`,
  },
]);

const description = computed(() => {
  if (props.count !== undefined) {
    return `${formatCount(props.count, "title", "titles")} will move to the matches you picked.`;
  }
  if (props.from && props.to) {
    return `\u201c${props.from.title}\u201d from ${props.from.sourceName} to \u201c${props.to.title}\u201d from ${props.to.sourceName}.`;
  }
  return "";
});
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="dialog-overlay" />
      <DialogContent class="dialog" data-testid="migrate-dialog">
        <DialogTitle class="dialog-title">
          {{ count !== undefined ? "Migrate titles" : "Migrate title" }}
        </DialogTitle>
        <DialogDescription class="dialog-description">{{ description }}</DialogDescription>

        <fieldset class="boxes">
          <legend>Carry over</legend>
          <label v-for="b in boxes" :key="b.key" class="box" :data-option="b.key">
            <input v-model="store.options[b.key]" type="checkbox" :disabled="pending" />
            <span>
              <span class="label">{{ b.label }}</span>
              <span class="hint">{{ b.hint }}</span>
            </span>
          </label>
        </fieldset>

        <p class="note">
          Migrate takes the old title out of your library. Copy keeps it there too.
        </p>

        <ErrorNotice v-if="error" title="Couldn't migrate" :error="error" />

        <div class="dialog-actions">
          <DialogClose class="btn" data-action="migrate-cancel" :disabled="pending">
            Cancel
          </DialogClose>
          <button
            type="button"
            class="btn"
            data-action="migrate-copy"
            :disabled="pending"
            @click="emit('confirm', true)"
          >
            {{ count !== undefined ? "Copy all" : "Copy" }}
          </button>
          <button
            type="button"
            class="btn btn-accent"
            data-action="migrate-confirm"
            :disabled="pending"
            @click="emit('confirm', false)"
          >
            {{ pending ? "Migrating\u2026" : count !== undefined ? "Migrate all" : "Migrate" }}
          </button>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.boxes {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  border: 0;
}

.boxes legend {
  margin-bottom: var(--space-2);
  padding: 0;
  font-weight: var(--font-weight-semibold);
}

.box {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  cursor: pointer;
}

.box input {
  margin: 3px 0 0;
}

.label {
  display: block;
}

.hint {
  display: block;
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
}

.note {
  margin: 0;
  color: var(--color-text-secondary);
}
</style>
