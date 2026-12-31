<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from "reka-ui";
import { validateBackup } from "../api/operations";
import type {
  BackupExtensionMatch,
  BackupExtensionSearch,
  BackupReport,
  BackupRepoReport,
  RestoreMode,
} from "../api/types";
import { mediaKindOf } from "../api/types";
import { useFindBackupExtensions, useRestoreBackup } from "../composables/useBackups";
import {
  animeSummary,
  mangaSummary,
  matchDefaults,
  matchKey,
  matchSourcesText,
  missingSourceText,
  restoreDefaults,
  settingsSummary,
  shortHash,
} from "../utils/backups";
import { clockTime } from "../utils/updates";
import ErrorNotice from "./ErrorNotice.vue";

/**
 * Restoring a backup file: what it holds, checked against this install first (`validateMadoyomiBackup`),
 * then merge or replace, what to restore, and the trust prompt for what it would add: the repos (adding one trusts
 * its signing key), the certificates the user had trusted, and the extensions reinstalled from their repos. Only what
 * stays checked is added, trusted or installed. Restore starts it in the background and closes; Settings shows the
 * progress.
 *
 * A `.tachibk` names its repos and sources but not its extensions: "Find extensions" looks for them in the repos added
 * here and in the backup's repos that are ticked. None of the backup's repos is ticked, or contacted, before the user
 * does that.
 */
const props = defineProps<{ name: string | null }>();
const open = defineModel<boolean>("open", { required: true });

const restore = useRestoreBackup();
const report = ref<BackupReport | null>(null);
const loadError = ref<unknown>(null);
const loading = ref(false);
const mode = ref<RestoreMode>("MERGE");
const library = ref(true);
const settings = ref(true);
/** Also the programs and folders the backup names: only when the user asks for it. */
const pcSettings = ref(false);
const repos = ref(new Set<string>());
const certificates = ref(new Set<string>());
const extensions = ref(new Set<string>());
const find = useFindBackupExtensions();
const search = ref<BackupExtensionSearch | null>(null);
/** The ticked matches, by `matchKey`. */
const matches = ref(new Set<string>());

watch(
  () => [open.value, props.name] as const,
  async ([isOpen, name]) => {
    if (!isOpen || !name) return;
    restore.reset();
    find.reset();
    search.value = null;
    matches.value = new Set();
    report.value = null;
    loadError.value = null;
    loading.value = true;
    mode.value = "MERGE";
    library.value = true;
    settings.value = true;
    pcSettings.value = false;
    try {
      const r = await validateBackup(name);
      if (props.name !== name) return;
      report.value = r;
      const d = restoreDefaults(r);
      repos.value = new Set(d.repos);
      certificates.value = new Set(d.certificates);
      extensions.value = new Set(d.extensions);
    } catch (e) {
      loadError.value = e;
    } finally {
      loading.value = false;
    }
  },
  { immediate: true },
);

const isMadoyomi = computed(() => report.value?.format === "MADOYOMI");
/** A Madoyomi backup always says how much anime it has; a .tachibk only when it has some (Aniyomi's, since 0.4.0). */
const hasAnime = computed(
  () =>
    isMadoyomi.value ||
    (report.value?.anime ?? 0) +
      (report.value?.seasons ?? 0) +
      (report.value?.animeCategories ?? 0) >
      0,
);
const searchedRepo = (r: BackupRepoReport) =>
  search.value?.repos.find((s) => s.indexUrl === r.indexUrl && s.kind === r.kind);
/** The search can find that a repo of the backup is one added here, under another URL. */
const newRepos = computed(
  () => report.value?.repos.filter((r) => !r.added && !searchedRepo(r)?.added) ?? [],
);
const newCertificates = computed(() => report.value?.certificates.filter((c) => !c.trusted) ?? []);
const newExtensions = computed(() => report.value?.extensions.filter((e) => !e.installed) ?? []);
const hasTrust = computed(
  () => newRepos.value.length + newCertificates.value.length + newExtensions.value.length > 0,
);
/** Whether there is something to look for: a .tachibk's missing sources, unless they were part of its app. */
const canSearch = computed(
  () =>
    report.value?.format === "TACHIYOMI" &&
    report.value.missingSources.some((s) => !s.extension && !s.builtIn),
);
/** What the search says about the repos added here (the backup's say it in their own line). */
const searchNotes = computed(() =>
  (search.value?.repos ?? [])
    .filter((r) => r.added)
    .flatMap((r) => {
      if (r.error) return [`Couldn't read ${r.name || r.indexUrl}: ${r.error}`];
      return r.extensionsWithoutSources > 0 ? [`${r.name || r.indexUrl}: ${unlisted(r)}`] : [];
    }),
);
const unlisted = (r: { extensionsWithoutSources: number }) =>
  `${r.extensionsWithoutSources} of its extensions don't say which sources they have, so they can't be found this way.`;
const canInstall = (m: BackupExtensionMatch) => m.repoAdded || repos.value.has(m.repoUrl);
const trusting = computed(() => repos.value.size + certificates.value.size > 0);

function toggle(set: Set<string>, key: string, on: boolean) {
  if (on) set.add(key);
  else set.delete(key);
}

function toggleRepo(url: string, on: boolean) {
  toggle(repos.value, url, on);
  if (on) return;
  // its extensions can't be installed without it
  for (const m of search.value?.matches ?? []) {
    if (!canInstall(m)) matches.value.delete(matchKey(m));
  }
}

/** The key that adding the repo trusts; the backup may not name one, and the repo says it once it was read. */
function repoKeyText(r: BackupRepoReport): string {
  if (r.signingKey) return `trusts the key ${shortHash(r.signingKey)}`;
  const found = searchedRepo(r);
  if (found?.signingKey) {
    return `trusts the key ${shortHash(found.signingKey)}, which the backup doesn't name`;
  }
  if (found && !found.error) return "it names no signing key, so its extensions need your trust";
  return "the backup doesn't name its key: adding it trusts the one the repo names now";
}

async function findExtensions() {
  const name = props.name;
  const read = report.value;
  if (!name || !read) return;
  try {
    const found = await find.mutateAsync({ name, repos: [...repos.value] });
    // closed or reopened meanwhile
    if (report.value !== read) return;
    search.value = found;
    // nothing to add from one that is added already, or that can't be used
    for (const r of read.repos) {
      const now = searchedRepo(r);
      if (now?.added || now?.error) repos.value.delete(r.indexUrl);
    }
    matches.value = new Set(matchDefaults(found));
  } catch {
    // shown below the button, from find.error
  }
}

const checked = (e: Event) => (e.target as HTMLInputElement).checked;

async function confirm() {
  const name = props.name;
  if (!name || !report.value) return;
  try {
    await restore.mutateAsync({
      name,
      mode: mode.value,
      library: library.value,
      settings: settings.value,
      pcSettings: settings.value && pcSettings.value,
      repos: [...repos.value],
      certificates: [...certificates.value],
      extensions: [...extensions.value],
      matches: (search.value?.matches ?? [])
        .filter((m) => matches.value.has(matchKey(m)))
        .map(({ pkgName, kind, repoUrl }) => ({ pkgName, kind, repoUrl })),
    });
    open.value = false;
  } catch {
    // shown below, from restore.error
  }
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="dialog-overlay" />
      <DialogContent class="dialog restore-dialog" data-testid="restore-dialog">
        <DialogTitle class="dialog-title">Restore this backup?</DialogTitle>
        <DialogDescription class="dialog-description">
          <code>{{ name }}</code>
          <template v-if="report?.createdAt">
            · made {{ clockTime(report.createdAt) }}
            <template v-if="report.appVersion">by Madoyomi {{ report.appVersion }}</template>
          </template>
        </DialogDescription>

        <p v-if="loading" class="muted">Reading the backup…</p>
        <ErrorNotice v-else-if="loadError" title="Couldn't read this backup" :error="loadError" />

        <template v-else-if="report">
          <p v-if="!isMadoyomi" class="note" data-testid="restore-tachibk">
            A Mihon, Komikku, Aniyomi or Suwayomi backup: its library, categories, chapters,
            episodes and history are read (an Aniyomi backup's anime too), and the links to its
            extension repos, not its settings.
          </p>
          <dl class="facts" data-testid="restore-summary">
            <template v-if="hasAnime">
              <dt>Anime</dt>
              <dd data-testid="restore-anime">{{ animeSummary(report) }}</dd>
            </template>
            <dt>Manga</dt>
            <dd data-testid="restore-manga">{{ mangaSummary(report) }}</dd>
            <template v-if="isMadoyomi">
              <dt>Settings</dt>
              <dd data-testid="restore-settings-summary">{{ settingsSummary(report) }}</dd>
            </template>
          </dl>

          <div v-if="report.missingSources.length" class="missing" data-testid="restore-missing">
            <p class="label">Sources not installed here</p>
            <ul>
              <li v-for="s in report.missingSources" :key="`${s.kind}-${s.id}`">
                {{ s.name || `Source ${s.id}` }} ({{ mediaKindOf(s.kind) }}, {{ s.entries }}
                {{ s.entries === 1 ? "entry" : "entries" }}):
                {{ missingSourceText(s, search, canSearch) }}
              </li>
            </ul>
          </div>

          <fieldset class="choices">
            <legend>Restore</legend>
            <label class="choice">
              <input v-model="mode" type="radio" value="MERGE" data-testid="mode-merge" />
              <span>
                <strong>Merge</strong>
                <span class="hint"
                  >Keeps what is here and adds the backup's. Watched and read marks are kept from
                  both, the newer position wins.</span
                >
              </span>
            </label>
            <label class="choice">
              <input v-model="mode" type="radio" value="REPLACE" data-testid="mode-replace" />
              <span>
                <strong>Replace</strong>
                <span class="hint"
                  >The library, categories, progress and history become the backup's. Entries it
                  doesn't have leave the library (nothing is deleted).</span
                >
              </span>
            </label>
            <label class="choice">
              <input v-model="library" type="checkbox" data-testid="restore-library" />
              <span>Library, categories, progress and history</span>
            </label>
            <label v-if="isMadoyomi" class="choice">
              <input v-model="settings" type="checkbox" data-testid="restore-settings" />
              <span
                >Settings (player, reader, updates, downloads, backups) and source settings</span
              >
            </label>
            <label
              v-if="isMadoyomi && report.pcSettings.length"
              class="choice"
              data-testid="restore-pc-settings"
            >
              <input
                v-model="pcSettings"
                type="checkbox"
                :disabled="!settings"
                data-testid="restore-pc-settings-box"
              />
              <span>
                Programs and folders named in the backup
                <span class="badge warn">Not recommended</span>
                <span v-for="line in report.pcSettings" :key="line" class="hint">{{ line }}</span>
                <span class="hint"
                  >Left as they are on this PC unless you tick this. A backup from someone else
                  could make Madoyomi start a program or use a folder you didn't choose, so only
                  tick it for a backup you made yourself.</span
                >
              </span>
            </label>
          </fieldset>

          <fieldset v-if="hasTrust || canSearch" class="choices" data-testid="restore-trust">
            <legend>Extensions and trust</legend>
            <div class="warning" role="note">
              <p class="warning-title">Extensions are programs with full access to this PC.</p>
              <p>
                Adding a repo trusts its signing key, and the extensions signed with it run inside
                Madoyomi's backend with your rights.
                <template v-if="isMadoyomi">Keep checked only what you trusted before.</template>
                <template v-else
                  >A backup can link to any repo: tick only those you know and trust.</template
                >
              </p>
            </div>
            <label v-for="r in newRepos" :key="`${r.kind}-${r.indexUrl}`" class="choice">
              <input
                type="checkbox"
                :checked="repos.has(r.indexUrl)"
                :disabled="find.isPending.value"
                :data-repo="r.indexUrl"
                @change="toggleRepo(r.indexUrl, checked($event))"
              />
              <span>
                Add the {{ mediaKindOf(r.kind) }} repo <strong>{{ r.name || r.indexUrl }}</strong>
                <span v-if="r.isPlainHttp" class="badge warn">Not recommended</span>
                <span v-if="r.isPlainHttp" class="hint warn" data-testid="restore-http"
                  >Its address starts with http, which isn't protected: someone on your network
                  could change its list on the way and give you a harmful extension.</span
                >
                <span class="hint" :title="r.signingKey"
                  >{{ r.indexUrl }} &middot; {{ repoKeyText(r) }}</span
                >
                <span v-if="searchedRepo(r)?.error" class="hint problem" role="alert"
                  >Couldn't use it: {{ searchedRepo(r)?.error }}</span
                >
                <span v-else-if="searchedRepo(r)?.extensionsWithoutSources" class="hint">{{
                  unlisted(searchedRepo(r)!)
                }}</span>
              </span>
            </label>
            <div v-if="canSearch" class="find" data-testid="restore-find">
              <button
                type="button"
                class="btn"
                data-action="find-extensions"
                :disabled="find.isPending.value"
                @click="findExtensions"
              >
                {{ find.isPending.value ? "Looking\u2026" : "Find extensions" }}
              </button>
              <p class="hint">
                Looks for the sources that aren't installed in the repos you added to
                Madoyomi<template v-if="newRepos.length"
                  >, and in the ones ticked above. A repo from the backup is contacted only if you
                  tick it</template
                >.
              </p>
              <ErrorNotice
                v-if="find.error.value"
                title="Couldn't look for the extensions"
                :error="find.error.value"
              />
              <div role="status">
                <p v-if="search" class="found" data-testid="restore-found">
                  {{
                    search.matches.length === 0
                      ? "No extension found."
                      : `Found ${search.matches.length} ${search.matches.length === 1 ? "extension" : "extensions"}:`
                  }}
                </p>
                <p v-for="note in searchNotes" :key="note" class="hint">{{ note }}</p>
              </div>
            </div>
            <label v-for="m in search?.matches ?? []" :key="matchKey(m)" class="choice">
              <input
                type="checkbox"
                :checked="matches.has(matchKey(m))"
                :disabled="!canInstall(m) || find.isPending.value"
                :data-match="m.pkgName"
                @change="toggle(matches, matchKey(m), checked($event))"
              />
              <span>
                Install <strong>{{ m.name || m.pkgName }}</strong> ({{ mediaKindOf(m.kind) }}
                {{ m.versionName }}) from {{ m.repoName || m.repoUrl }}
                <span class="hint">{{ matchSourcesText(m) }}</span>
                <span v-if="!canInstall(m)" class="hint">Tick its repo above to install it.</span>
                <span v-else-if="!m.trusted" class="hint"
                  >Its certificate won't be trusted: it installs but doesn't run until you trust
                  it.</span
                >
              </span>
            </label>
            <label v-for="c in newCertificates" :key="c.hash" class="choice">
              <input
                type="checkbox"
                :checked="certificates.has(c.hash)"
                :data-certificate="c.hash"
                @change="toggle(certificates, c.hash, checked($event))"
              />
              <span>
                Trust the certificate <code :title="c.hash">{{ shortHash(c.hash) }}</code>
                <span class="hint">You trusted it in the install the backup came from.</span>
              </span>
            </label>
            <label v-for="e in newExtensions" :key="e.pkgName" class="choice">
              <input
                type="checkbox"
                :checked="extensions.has(e.pkgName)"
                :disabled="!e.inRepo"
                :data-extension="e.pkgName"
                @change="toggle(extensions, e.pkgName, checked($event))"
              />
              <span>
                Reinstall <strong>{{ e.name || e.pkgName }}</strong> ({{ mediaKindOf(e.kind) }}
                {{ e.versionName }})
                <span v-if="!e.inRepo" class="hint">No repo here or in the backup lists it.</span>
                <span v-else-if="!e.trustedAfterRestore" class="hint"
                  >Its certificate won't be trusted: it installs but doesn't run until you trust
                  it.</span
                >
              </span>
            </label>
          </fieldset>
        </template>

        <ErrorNotice
          v-if="restore.error.value"
          title="Couldn't start the restore"
          :error="restore.error.value"
        />

        <div class="dialog-actions">
          <DialogClose class="btn" data-action="cancel-restore">Cancel</DialogClose>
          <button
            type="button"
            class="btn btn-accent"
            data-action="confirm-restore"
            :disabled="!report || restore.isPending.value || (!library && !settings && !hasTrust)"
            @click="confirm"
          >
            {{ restore.isPending.value ? "Starting…" : trusting ? "Trust and restore" : "Restore" }}
          </button>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.restore-dialog {
  max-height: calc(100vh - 4rem);
  overflow-y: auto;
}

.facts {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: var(--space-2) var(--space-4);
  margin: 0;
}

dt {
  color: var(--color-text-secondary);
}

dd {
  min-width: 0;
  margin: 0;
}

.choices {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  border: none;
}

legend {
  margin-bottom: var(--space-2);
  font-weight: var(--font-weight-semibold);
}

.choice {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
}

.choice input {
  margin-top: 0.2em;
}

.hint {
  display: block;
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
  overflow-wrap: anywhere;
}

.hint.warn {
  color: var(--color-warning);
}

.problem {
  color: var(--color-danger);
}

.find .hint,
.found {
  margin: var(--space-1) 0 0;
}

.missing ul {
  margin: 0;
  padding-left: var(--space-5);
}

.label {
  margin: 0 0 var(--space-1);
  color: var(--color-text-secondary);
}

.note {
  margin: 0;
  color: var(--color-text-secondary);
}

.warning {
  padding: 14px 18px;
  border-radius: var(--radius-md);
  background: var(--color-warning-surface);
}

.warning p {
  margin: 0;
}

.warning-title {
  margin-bottom: var(--space-1) !important;
  color: var(--color-warning);
  font-weight: var(--font-weight-semibold);
}

.muted {
  color: var(--color-text-tertiary);
}
</style>
