<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { ExtensionConsent } from "../api/types";
import { useSetExtensionSafety } from "../composables/useExtensions";
import { FINDINGS, type ExtensionQuestion } from "../utils/extensionQuestions";
import RiskDialog from "./RiskDialog.vue";

/**
 * What an install or update asks before it goes on: an extension whose code does things a normal one doesn't need, an
 * update from another repo than the extension's own, or one signed by someone else. `agree` carries exactly what was
 * shown; refusing keeps everything as it is.
 */
const props = defineProps<{ question: ExtensionQuestion | null }>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ agree: [consent: ExtensionConsent] }>();

const safety = useSetExtensionSafety();
const always = ref(false);
watch(open, (isOpen) => {
  if (isOpen) always.value = false;
});

const q = computed(() => props.question);
const name = computed(() => q.value?.extension.name ?? "");

const texts = computed(() => {
  switch (q.value?.type) {
    case "repo":
      return {
        title: `Update ${name.value} from another repo?`,
        description: `Version ${q.value.versionName} isn't in the repo your ${name.value} came from.`,
        whyTitle: "Why keep the one you have?",
        safe: "Keep the one I have",
        risky: "Switch repos",
      };
    case "certificate":
      return {
        title: `Update ${name.value} from someone else?`,
        description: "This update is signed with another certificate than the version you have.",
        whyTitle: "Why keep the one you have?",
        safe: "Keep the one I have",
        risky: "Update anyway",
      };
    default:
      return {
        title: `Install ${name.value}?`,
        description:
          "Madoyomi looked at this extension's code and found something a normal extension doesn't need.",
        whyTitle: "Why refuse it?",
        safe: "Refuse",
        risky: "Install anyway",
      };
  }
});

function refuse() {
  if (q.value?.type === "risky" && always.value) safety.mutate(true);
}
</script>

<template>
  <RiskDialog
    v-if="q"
    v-model:open="open"
    :title="texts.title"
    :description="texts.description"
    :why-title="texts.whyTitle"
    :safe-label="texts.safe"
    :risky-label="texts.risky"
    :risky-disabled="q.type === 'risky' && always"
    @safe="refuse"
    @risky="emit('agree', q.consent)"
  >
    <ul v-if="q.type === 'risky'" class="findings" data-testid="findings">
      <li v-for="f in q.findings" :key="f">
        <strong>{{ FINDINGS[f]?.found ?? f }}</strong>
        {{ FINDINGS[f]?.could }}
      </li>
    </ul>
    <dl v-else class="facts" data-testid="question-repos">
      <template v-for="side in [q.now, q.next]" :key="side.label">
        <dt>{{ side.label }}</dt>
        <dd>
          <strong>{{ side.repoName }}</strong>
          <span v-if="side.repoUrl" class="small">{{ side.repoUrl }}</span>
          <span class="small">
            Certificate <code>{{ side.certificate ?? "unknown" }}</code>
          </span>
        </dd>
      </template>
    </dl>

    <template #why>
      <template v-if="q.type === 'risky'">
        <p>
          An extension is a program, and it can do everything on this PC that you can: read, change
          and delete your files, or install other software. Normal extensions only read a website
          and need nothing like this.
        </p>
        <p>
          If you refuse, nothing is installed and nothing on your PC changes. Only install it if you
          know who made it and why it needs this.
        </p>
      </template>
      <template v-else>
        <p v-if="q.sameCertificate">
          Both are signed with the same certificate, so they come from the same people. From then on
          the other repo decides which updates you get.
        </p>
        <p v-else>
          The update comes from someone else than the version you have. Anyone can copy an
          extension, change it and give it a higher version number, and an extension is a program
          with full access to this PC: a harmful one could read or delete your files.
        </p>
        <p>
          If you keep yours, it goes on working as it does now. Only switch if you know these people
          and trust them.
        </p>
      </template>
    </template>

    <template v-if="q.type === 'risky'" #after>
      <label class="always">
        <input v-model="always" type="checkbox" data-testid="always-refuse" />
        <span>
          Always refuse extensions like this, without asking
          <span class="small">You can change this at any time in Settings, Sources.</span>
        </span>
      </label>
      <p class="small">
        This check is only a help and can miss things. An extension without this warning isn't
        proven to be safe.
      </p>
    </template>
  </RiskDialog>
</template>

<style scoped>
.findings {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding-left: var(--space-5);
}

.facts {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: var(--space-3) var(--space-4);
  margin: 0;
}

dt {
  color: var(--color-text-secondary);
}

dd {
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
}

.small {
  display: block;
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
}

.always {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
}

.always input {
  margin-top: 0.2em;
}
</style>
