<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from "vue";
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from "reka-ui";
import { parseThemeCode, themeCode, type CustomTheme } from "../utils/customTheme";

/**
 * A colour theme as a code (utils/customTheme.ts): with a theme, its code to copy; without one, a box to paste a code
 * in. What was pasted goes to the editor (`imported`), which shows it before anything is saved.
 */
const props = defineProps<{ theme: CustomTheme | null }>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ imported: [theme: CustomTheme] }>();

const code = computed(() => (props.theme ? themeCode(props.theme) : ""));
const pasted = ref("");
const wrong = ref(false);
const copied = ref(false);
const codeEl = useTemplateRef<HTMLTextAreaElement>("codeEl");

watch(open, (isOpen) => {
  if (!isOpen) return;
  pasted.value = "";
  wrong.value = false;
  copied.value = false;
});

async function copy() {
  // selected too, so Ctrl+C copies it where the page has no clipboard access
  codeEl.value?.focus();
  codeEl.value?.select();
  try {
    await navigator.clipboard.writeText(code.value);
    copied.value = true;
  } catch {
    copied.value = false;
  }
}

function preview() {
  const theme = parseThemeCode(pasted.value);
  wrong.value = !theme;
  if (!theme) return;
  open.value = false;
  emit("imported", theme);
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="dialog-overlay" />
      <DialogContent class="dialog" data-testid="theme-code-dialog">
        <template v-if="theme">
          <DialogTitle class="dialog-title">Share {{ theme.name }}</DialogTitle>
          <DialogDescription class="dialog-description">
            Anyone can paste this code into Madoyomi (Settings &rarr; General &rarr; Import) to get
            the theme. It holds only its name and colours.
          </DialogDescription>
          <textarea
            ref="codeEl"
            class="field code"
            readonly
            rows="3"
            aria-label="Theme code"
            :value="code"
          />
          <div class="dialog-actions">
            <DialogClose class="btn">Close</DialogClose>
            <button type="button" class="btn btn-accent" data-action="copy-theme" @click="copy">
              {{ copied ? "Copied" : "Copy code" }}
            </button>
          </div>
        </template>
        <template v-else>
          <DialogTitle class="dialog-title">Import a theme</DialogTitle>
          <DialogDescription class="dialog-description">
            Paste the code of a theme someone shared, or one of yours from another PC. You see it
            before it's saved.
          </DialogDescription>
          <textarea
            v-model="pasted"
            class="field code"
            rows="3"
            spellcheck="false"
            aria-label="Theme code"
            placeholder="madoyomi-theme:1:&hellip;"
            :aria-invalid="wrong || undefined"
            @input="wrong = false"
            @keydown.enter.prevent="preview"
          />
          <p v-if="wrong" class="wrong" role="alert">
            That isn't a Madoyomi theme code. Copy the whole line, from madoyomi-theme to the end.
          </p>
          <div class="dialog-actions">
            <DialogClose class="btn">Cancel</DialogClose>
            <button
              type="button"
              class="btn btn-accent"
              data-action="preview-theme"
              :disabled="!pasted.trim()"
              @click="preview"
            >
              Preview it
            </button>
          </div>
        </template>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.code {
  width: 100%;
  font-family: var(--font-family-mono);
  font-size: 13px;
  overflow-wrap: anywhere;
  resize: none;
}

.wrong {
  margin: 0;
  color: var(--color-danger);
}
</style>
