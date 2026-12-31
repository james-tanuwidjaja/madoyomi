<script setup lang="ts">
import { computed, ref } from "vue";
import {
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogRoot,
  AlertDialogTitle,
} from "reka-ui";
import {
  useAddRepo,
  useExtensionStores,
  useMoveRepoToHttps,
  useRefreshRepos,
  useRemoveRepo,
  useRepoRefreshState,
  type AddRepoOutcome,
} from "../composables/useExtensions";
import { isApiError } from "../api/client";
import { useEventsStore, type RealtimeEvent } from "../stores/events";
import { useBackendStore } from "../stores/backend";
import type { ExtensionStore, MediaKind, RepoIndexFormat } from "../api/types";
import { mediaKindOf } from "../api/types";
import { describeError } from "../api/errorText";
import { formatEpochSeconds, formatTime } from "../utils/format";
import PageLayout from "../components/PageLayout.vue";
import ErrorNotice from "../components/ErrorNotice.vue";
import RiskDialog from "../components/RiskDialog.vue";

/*
 * Repos: where extensions come from. Add one by URL (its kind detected, or chosen), remove one
 * (adding trusts its signing key, removing withdraws that; an http address is asked about first, and one that is added
 * can move to https), refresh a kind's repos or all of them, and follow the
 * live repo and install events.
 */
const stores = useExtensionStores();
const refresh = useRefreshRepos();
const refreshing = useRepoRefreshState();
const add = useAddRepo();
const remove = useRemoveRepo();
const move = useMoveRepoToHttps();
const events = useEventsStore();
const backend = useBackendStore();

const KINDS: MediaKind[] = ["anime", "manga"];

const groups = computed(() =>
  KINDS.map((kind) => ({
    kind,
    repos: (stores.data.value ?? [])
      .filter((s) => mediaKindOf(s.type) === kind)
      .sort((a, b) => a.name.localeCompare(b.name)),
  })),
);

const isRefreshing = (kind: MediaKind) => refreshing.value.has(kind) || refreshing.value.has("all");

// Adding
const url = ref("");
const kindChoice = ref<MediaKind | "auto">("auto");
const format = ref<RepoIndexFormat>("AUTO");
const added = ref<(AddRepoOutcome & { typed: string }) | null>(null);

// An http address is added only after the user's yes
const httpOpen = ref(false);
const httpUrl = ref("");
const needsHttpAnswer = (e: unknown) => isApiError(e) && e.code === "HTTP_REPO";

async function submit(allowHttp = false) {
  const typed = url.value.trim();
  if (!typed) return;
  added.value = null;
  try {
    const outcome = await add.mutateAsync({
      indexUrl: typed,
      kind: kindChoice.value,
      format: format.value === "AUTO" ? undefined : format.value,
      allowHttp: allowHttp || undefined,
    });
    added.value = { ...outcome, typed };
    url.value = "";
  } catch (e) {
    // shown below, from add.error, unless it waits for an answer
    if (!needsHttpAnswer(e)) return;
    const details = (e as { details?: { indexUrl?: unknown } }).details;
    httpUrl.value = String(details?.indexUrl ?? typed);
    httpOpen.value = true;
  }
}

/** The repo whose move to https was asked for last, for its error. */
const movingUrl = ref<string | null>(null);

function moveToHttps(repo: ExtensionStore) {
  movingUrl.value = repo.indexUrl;
  move.mutate(repo);
}

// Removing, after a confirmation
const removing = ref<ExtensionStore | null>(null);
const removeError = ref<unknown>(null);

function askRemove(repo: ExtensionStore) {
  removeError.value = null;
  removing.value = repo;
}

async function confirmRemove() {
  const repo = removing.value;
  if (!repo) return;
  removing.value = null;
  try {
    await remove.mutateAsync(repo);
    if (added.value?.store.indexUrl === repo.indexUrl) added.value = null;
  } catch (e) {
    removeError.value = e;
  }
}

function signingKeyState(repo: ExtensionStore): { label: string; tone: string; title: string } {
  if (repo.signingKeyTrusted) {
    return { label: "Signing key trusted", tone: "ok", title: repo.signingKey };
  }
  if (!repo.signingKey) {
    return {
      label: "No signing key",
      tone: "warn",
      title: "The repo names no signing key, so each of its extensions needs your trust.",
    };
  }
  return {
    label: "Signing key not trusted",
    tone: "warn",
    title: "Remove and re-add the repo to trust its key.",
  };
}

function describe(e: RealtimeEvent): string {
  if (e.kind === "storeRefreshed") {
    const r = e.event;
    return r.ok
      ? `Repo refreshed: ${r.indexUrl} (${r.extensionCount} extensions)`
      : `Repo refresh failed: ${r.indexUrl}: ${r.error ?? "unknown error"}`;
  }
  const p = e.event;
  return `${p.pkgName}: ${p.state}${p.message ? ` (${p.message})` : ""}`;
}
</script>

<template>
  <PageLayout
    title="Repos"
    subtitle="Where extensions come from. Madoyomi ships with none."
    back="/extensions"
  >
    <template #actions>
      <button
        type="button"
        class="btn"
        data-action="refresh-repos"
        :disabled="refreshing.size > 0 || !stores.data.value?.length"
        @click="refresh.mutate(undefined)"
      >
        {{ refreshing.has("all") ? "Refreshing…" : "Refresh all" }}
      </button>
    </template>

    <form class="add" data-testid="add-repo" @submit.prevent="submit()">
      <h2>Add a repo</h2>
      <div class="callout warn" role="note" data-testid="repo-warning">
        <p class="warning-title">Extensions are programs with full access to this PC.</p>
        <p>
          Adding a repo trusts its signing key: all of its extensions, now and later, can be
          installed and run without another prompt. A harmful one could read, change or delete your
          files, or install other software. Madoyomi doesn't check repos or their extensions, so
          only add a repo if you know who runs it and trust them.
        </p>
      </div>
      <div class="add-row">
        <input
          v-model="url"
          class="field url"
          type="url"
          spellcheck="false"
          required
          placeholder="https://…/index.min.json or …/index.pb"
          aria-label="Repo index URL"
          data-testid="repo-url"
        />
        <select v-model="kindChoice" class="field" aria-label="Repo type" data-testid="repo-kind">
          <option value="auto">Detect the type</option>
          <option value="anime">Anime (Aniyomi)</option>
          <option value="manga">Manga (Mihon)</option>
        </select>
        <button
          type="submit"
          class="btn btn-accent"
          data-action="add-repo"
          :disabled="add.isPending.value || !url.trim()"
        >
          {{ add.isPending.value ? "Adding…" : "Add" }}
        </button>
      </div>
      <details class="advanced">
        <summary>Index format</summary>
        <label>
          Read the index as
          <select v-model="format" class="field" data-testid="repo-format">
            <option value="AUTO">Detect (and follow repo.json's index_v2)</option>
            <option value="JSON">JSON (index.min.json)</option>
            <option value="PROTOBUF">Protobuf (index.pb)</option>
          </select>
        </label>
      </details>

      <ErrorNotice
        v-if="add.error.value && !httpOpen"
        title="Couldn't add the repo"
        :error="add.error.value"
      />
      <p v-else-if="added" class="added" role="status" data-testid="repo-added">
        {{ added.existed ? "Updated" : "Added" }} <strong>{{ added.store.name }}</strong> as
        {{ added.kind === "anime" ? "an anime" : "a manga" }} repo{{
          added.detected ? " (type detected)" : ""
        }}, with {{ added.store.extensions.totalCount }} extensions.
        <template v-if="added.store.indexUrl !== added.typed">
          It is stored as <code>{{ added.store.indexUrl }}</code
          >, where its index resolved to.
        </template>
      </p>
    </form>

    <ErrorNotice
      v-if="refresh.error.value"
      title="The refresh failed"
      :error="refresh.error.value"
      @retry="refresh.mutate(undefined)"
    />
    <ErrorNotice v-if="removeError" title="Couldn't remove the repo" :error="removeError" />

    <ErrorNotice
      v-if="stores.isError.value"
      :error="stores.error.value"
      @retry="stores.refetch()"
    />
    <p v-else-if="stores.isPending.value" class="muted">
      {{ backend.ready ? "Loading repos…" : "Waiting for the backend…" }}
    </p>
    <template v-else>
      <section
        v-for="g in groups"
        :key="g.kind"
        class="group"
        :data-kind="g.kind"
        :aria-labelledby="`repos-${g.kind}`"
      >
        <header class="group-header">
          <h2 :id="`repos-${g.kind}`">{{ g.kind === "anime" ? "Anime" : "Manga" }} repos</h2>
          <button
            v-if="g.repos.length > 0"
            type="button"
            class="btn btn-small"
            :data-action="`refresh-${g.kind}`"
            :title="`Refreshes every ${g.kind} repo (the backend refreshes a kind at a time)`"
            :disabled="refreshing.size > 0"
            @click="refresh.mutate(g.kind)"
          >
            {{ isRefreshing(g.kind) ? "Refreshing…" : `Refresh ${g.kind} repos` }}
          </button>
        </header>
        <p v-if="g.repos.length === 0" class="muted">No {{ g.kind }} repos yet.</p>
        <ul v-else class="list" :data-testid="`repo-list-${g.kind}`">
          <li
            v-for="repo in g.repos"
            :key="repo.indexUrl"
            class="row"
            data-testid="repo-row"
            :data-url="repo.indexUrl"
          >
            <div class="row-main">
              <p class="row-title">
                {{ repo.name || repo.indexUrl }}
                <span class="badge">{{ mediaKindOf(repo.type) }}</span>
                <span
                  class="badge"
                  :class="signingKeyState(repo).tone"
                  :title="signingKeyState(repo).title"
                  data-testid="repo-key"
                >
                  {{ signingKeyState(repo).label }}
                </span>
                <span v-if="repo.isPlainHttp" class="badge warn">Not recommended</span>
              </p>
              <p class="row-sub" :title="repo.indexUrl">{{ repo.indexUrl }}</p>
              <template v-if="repo.isPlainHttp">
                <p class="row-warning" data-testid="repo-http">
                  Its address starts with http, which isn't protected: someone on your network could
                  change its list on the way and give you a harmful extension.
                </p>
                <p
                  v-if="move.error.value && movingUrl === repo.indexUrl"
                  class="row-error"
                  role="alert"
                  data-testid="repo-move-error"
                >
                  It couldn't be moved to https, so it stays as it was:
                  {{ describeError(move.error.value).message }}
                </p>
              </template>
              <p v-if="repo.lastError" class="row-error" data-testid="repo-error">
                The last refresh failed, so its last good list is kept: {{ repo.lastError }}
              </p>
            </div>
            <div class="row-meta">
              <p>{{ repo.extensions.totalCount }} extensions</p>
              <p class="muted">Refreshed {{ formatEpochSeconds(repo.lastRefreshedAt) }}</p>
            </div>
            <button
              v-if="repo.isPlainHttp"
              type="button"
              class="btn btn-small btn-tonal"
              data-action="move-to-https"
              title="Uses the same address with https, if the repo has one with the same signing key"
              :disabled="move.isPending.value"
              @click="moveToHttps(repo)"
            >
              {{
                move.isPending.value && movingUrl === repo.indexUrl
                  ? "Moving\u2026"
                  : "Move to https"
              }}
            </button>
            <button
              type="button"
              class="btn btn-small"
              data-action="remove-repo"
              :disabled="remove.isPending.value"
              @click="askRemove(repo)"
            >
              Remove
            </button>
          </li>
        </ul>
      </section>
    </template>

    <section class="events" aria-labelledby="events-title">
      <h2 id="events-title">Live events</h2>
      <p v-if="events.recent.length === 0" class="muted">
        Nothing yet. Repo refreshes and extension installs show up here as they happen.
      </p>
      <ol v-else class="event-list" data-testid="event-list">
        <li v-for="(e, i) in events.recent" :key="`${e.at}-${i}`">
          <span class="muted">{{ formatTime(e.at) }}</span> {{ describe(e) }}
        </li>
      </ol>
    </section>

    <RiskDialog
      v-model:open="httpOpen"
      title="Add a repo whose address isn't secure?"
      why-title="Why not add it?"
      safe-label="Don't add it"
      risky-label="Add anyway"
      @safe="add.reset()"
      @risky="submit(true)"
    >
      <p>
        <code class="dialog-url">{{ httpUrl }}</code>
        starts with http, not https.
      </p>
      <template #why>
        <p>
          Nothing protects what is sent over http. Someone on the same network, like a public Wi-Fi,
          could change the repo's list on its way to you and give you a harmful extension instead of
          the real one. Extensions are programs with full access to this PC.
        </p>
        <p>
          Many repos also have an https address. Try the same address with https at the start first.
        </p>
      </template>
    </RiskDialog>

    <AlertDialogRoot
      :open="removing !== null"
      @update:open="(open: boolean) => !open && (removing = null)"
    >
      <AlertDialogPortal>
        <AlertDialogOverlay class="dialog-overlay" />
        <AlertDialogContent class="dialog" data-testid="remove-repo-dialog">
          <AlertDialogTitle class="dialog-title">Remove {{ removing?.name }}?</AlertDialogTitle>
          <AlertDialogDescription class="dialog-description">
            Its extensions that aren't installed leave the list. Installed ones stay, but those
            signed with this repo's key stop loading until you trust them yourself or add the repo
            again.
          </AlertDialogDescription>
          <p class="dialog-url">
            <code>{{ removing?.indexUrl }}</code>
          </p>
          <div class="dialog-actions">
            <AlertDialogCancel class="btn" data-action="cancel-remove">Cancel</AlertDialogCancel>
            <button
              type="button"
              class="btn btn-accent"
              data-action="confirm-remove"
              @click="confirmRemove"
            >
              Remove
            </button>
          </div>
        </AlertDialogContent>
      </AlertDialogPortal>
    </AlertDialogRoot>
  </PageLayout>
</template>

<style scoped>
h2 {
  margin: 0;
  font-size: var(--font-size-body-large);
  font-weight: var(--font-weight-semibold);
}

p {
  margin: 0;
}

.add {
  display: grid;
  gap: var(--space-3);
  padding: 20px;
  border: 1px solid var(--color-border);
  border-radius: 24px;
}

.add-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.url {
  flex: 1;
  min-width: 280px;
}

.advanced summary {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
  cursor: pointer;
}

.advanced label {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.warning-title {
  margin-bottom: var(--space-1);
  color: var(--color-warning);
  font-weight: var(--font-weight-semibold);
}

.row-warning {
  color: var(--color-warning);
  font-size: var(--font-size-caption);
}

.added {
  color: var(--color-success);
  overflow-wrap: anywhere;
}

.added code {
  color: var(--color-text);
}

.group {
  display: grid;
  gap: var(--space-2);
}

.group-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.list,
.event-list {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: 14px 14px 14px 18px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.row-main {
  flex: 1;
  min-width: 0;
}

.row-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-weight: var(--font-weight-semibold);
}

.row-title .badge {
  text-transform: none;
}

.row-title .badge:first-of-type {
  text-transform: capitalize;
}

.row-sub {
  overflow: hidden;
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
  text-overflow: ellipsis;
  white-space: nowrap;
  user-select: all;
}

.row-error {
  color: var(--color-danger);
  font-size: var(--font-size-caption);
}

.row-meta {
  flex: none;
  text-align: right;
  font-size: var(--font-size-caption);
}

.muted {
  color: var(--color-text-tertiary);
}

.events {
  display: grid;
  gap: var(--space-2);
}

.event-list {
  font-family: var(--font-family-mono);
  font-size: var(--font-size-caption);
}

.dialog-url {
  overflow-wrap: anywhere;
}
</style>
