<script setup lang="ts">
import { ref, useId, watch } from "vue";
import { parseHex } from "../utils/color";

/**
 * One colour of a theme: a swatch that opens the colour picker, the colour as a hex code to type or paste, and
 * optionally some colours to start from. The slot is the line under the label.
 */
const props = defineProps<{ label: string; swatches?: readonly string[] }>();
const color = defineModel<string>({ required: true });

const id = useId();
const typed = ref(color.value);
const wrong = ref(false);

watch(color, (c) => {
  // not while the same colour is being typed another way (#f80, FF8800)
  if (parseHex(typed.value) !== c) typed.value = c;
  wrong.value = false;
});

function onType() {
  const hex = parseHex(typed.value);
  wrong.value = false;
  if (hex) color.value = hex;
}

function onLeave() {
  if (parseHex(typed.value)) typed.value = color.value;
  else wrong.value = true;
}
</script>

<template>
  <div class="color-field">
    <input :id="id" v-model="color" type="color" class="well" />
    <div class="about">
      <label :for="id">{{ props.label }}</label>
      <span class="hint"><slot /></span>
    </div>
    <input
      v-model="typed"
      class="field hex"
      maxlength="9"
      spellcheck="false"
      autocomplete="off"
      :aria-label="`${props.label} as a hex code`"
      :aria-invalid="wrong || undefined"
      @input="onType"
      @change="onLeave"
    />
    <p v-if="wrong" class="wrong" role="alert">Write it as six digits or letters, like #ff8a5c.</p>
    <div v-if="props.swatches" class="swatches" role="group" :aria-label="`${props.label} ideas`">
      <button
        v-for="c in props.swatches"
        :key="c"
        type="button"
        class="swatch"
        :style="{ background: c }"
        :aria-label="c"
        :aria-pressed="c === color"
        :title="c"
        @click="color = c"
      />
    </div>
  </div>
</template>

<style scoped>
.color-field {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) 104px;
  align-items: center;
  gap: 6px var(--space-3);
}

.well {
  width: 44px;
  height: 44px;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--color-control-border);
  border-radius: 14px;
  background: none;
  cursor: pointer;
}

.well::-webkit-color-swatch-wrapper {
  padding: 0;
}

.well::-webkit-color-swatch {
  border: 0;
}

.about {
  display: grid;
}

.hint {
  color: var(--color-text-tertiary);
  font-size: var(--font-size-caption);
}

.hex {
  width: 104px;
  font-family: var(--font-family-mono);
  font-size: 13px;
}

.wrong {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--color-danger);
  font-size: 13px;
}

.swatches {
  display: flex;
  flex-wrap: wrap;
  grid-column: 1 / -1;
  gap: 7px;
}

.swatch {
  width: 26px;
  height: 26px;
  padding: 0;
  border: 1px solid var(--color-control-border);
  border-radius: 50%;
  cursor: pointer;
}

.swatch[aria-pressed="true"] {
  outline: 2px solid var(--color-focus);
  outline-offset: 1px;
}
</style>
