<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { invoke } from "@tauri-apps/api/core";
import { SwitchRoot, SwitchThumb } from "reka-ui";
import { LOCAL_VIDEOS_SOURCE_ID, type LocalVideoFolder } from "../api/types";
import { useChangeLocalVideoFolders, useLocalVideoFolders } from "../composables/useLocalVideos";
import { useBackendStore } from "../stores/backend";
import { useMediaKindStore } from "../stores/mediaKind";
import { revealFolder } from "../utils/folders";
import ErrorNotice from "./ErrorNotice.vue";
import NewBadge from "./NewBadge.vue";

/**
 * Settings, Local videos: the folders of the user's own videos, picked with the shell's folder picker. "Change..."
 * says where a folder is now (it moved, or its drive got another letter), so its titles stay the same ones; "Remove"
 * takes it off the list and touches no file. A folder that isn't there says so. "Show in library" (on by default) keeps
 * the folder's titles in the library by themselves.
 */
const backend = useBackendStore();
const mediaKind = useMediaKindStore();
const folders = useLocalVideoFolders();
const change = useChangeLocalVideoFolders();

const managed = computed(() => backend.mode === "tauri");
const list = computed(() => folders.data.value ?? []);
const pickError = ref<string | null>(null);

async function pick(title: string, start: string | null): Promise<string | null> {
  pickError.value = null;
  change.reset();
  try {
    return await invoke<string | null>("pick_folder", { title, start });
  } catch (e) {
    pickError.value = e instanceof Error ? e.message : String(e);
    return null;
  }
}

async function add() {
  const path = await pick("Choose a folder of videos", null);
  if (path) change.mutate({ action: "add", path });
}

async function relocate(folder: LocalVideoFolder) {
  const path = await pick("Where is this folder now?", folder.path);
  if (path) change.mutate({ action: "change", key: folder.key, path });
}
</script>

<template>
  <div class="card" data-testid="local-videos">
    <div class="row">
      <div class="text">
        <span>Your video folders<NewBadge feature="local-videos-library" /></span>
        <span class="summary">
          Films and series you already have on this PC. They are in your library by themselves, in
          their own tab, and in Browse as
          <RouterLink
            :to="`/browse/${LOCAL_VIDEOS_SOURCE_ID}`"
            data-action="open-local-videos"
            @click="mediaKind.set('anime')"
            >Local videos</RouterLink
          >, subfolders included. Your files are only read: never moved, changed or deleted.
        </span>
      </div>
      <button
        v-if="managed"
        type="button"
        class="btn"
        data-action="add-video-folder"
        :disabled="!backend.ready || change.isPending.value"
        @click="add"
      >
        Add a folder&hellip;
      </button>
    </div>
    <div v-for="f in list" :key="f.key" class="folder" data-testid="video-folder">
      <div class="line">
        <code class="path">{{ f.path }}</code>
        <div v-if="managed" class="actions">
          <button
            type="button"
            class="btn"
            data-action="open-video-folder"
            :disabled="!f.reachable"
            @click="revealFolder(f.path)"
          >
            Show in Explorer
          </button>
          <button
            type="button"
            class="btn"
            data-action="change-video-folder"
            title="The folder is somewhere else now"
            :disabled="change.isPending.value"
            @click="relocate(f)"
          >
            Change&hellip;
          </button>
          <button
            type="button"
            class="btn"
            data-action="remove-video-folder"
            title="Takes it off this list, and its titles out of your library. The files stay"
            :disabled="change.isPending.value"
            @click="change.mutate({ action: 'remove', key: f.key })"
          >
            Remove
          </button>
        </div>
      </div>
      <p
        v-if="!f.reachable"
        class="summary danger"
        role="alert"
        data-testid="video-folder-unreachable"
      >
        This folder isn't reachable (is its drive unplugged?). Its titles stay in your library and
        play again once it is back. If it moved, choose Change&hellip;
      </p>
      <div class="line">
        <div class="text">
          <span :id="`show-in-library-${f.key}`">Show in library</span>
          <span class="summary">{{
            f.showInLibrary
              ? "New titles are added, and ones whose files are gone leave. A title you remove stays out."
              : "Add the titles you want from Browse."
          }}</span>
        </div>
        <SwitchRoot
          :model-value="f.showInLibrary"
          class="switch"
          :aria-labelledby="`show-in-library-${f.key}`"
          data-testid="show-in-library"
          :disabled="change.isPending.value"
          @update:model-value="
            (on: boolean) => change.mutate({ action: 'show', key: f.key, inLibrary: on })
          "
        >
          <SwitchThumb class="switch-thumb" />
        </SwitchRoot>
      </div>
    </div>
    <p
      v-if="folders.isSuccess.value && list.length === 0"
      class="row muted"
      data-testid="no-video-folders"
    >
      No folder chosen yet.
    </p>
  </div>
  <p v-if="pickError" class="summary danger" role="alert">
    Couldn't open the folder picker: {{ pickError }}
  </p>
  <ErrorNotice
    v-if="change.error.value"
    title="The folders weren't changed"
    :error="change.error.value"
  />
  <ErrorNotice
    v-else-if="folders.isError.value"
    title="Couldn't read the folders"
    :error="folders.error.value"
    @retry="folders.refetch()"
  />
</template>

<style scoped>
.card {
  display: grid;
}

.card > * + * {
  border-top: 1px solid var(--color-border);
}

.row,
.line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  margin: 0;
}

.row,
.folder {
  padding: 18px 24px;
}

.folder {
  display: grid;
  gap: var(--space-2);
}

.text {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.summary {
  margin: 0;
  color: var(--color-text-tertiary);
  font-size: 13px;
}

.muted {
  color: var(--color-text-tertiary);
}

.danger {
  color: var(--color-danger);
}

.path {
  padding: 6px var(--space-3);
  border-radius: var(--radius-xs);
  background: var(--color-fill);
  font-family: var(--font-family-mono);
  font-size: var(--font-size-caption);
  overflow-wrap: anywhere;
  user-select: all;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
}

.btn {
  flex: none;
  white-space: nowrap;
}

.text > span:first-child {
  font-weight: var(--font-weight-semibold);
}
</style>
