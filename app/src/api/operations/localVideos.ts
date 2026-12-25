import { api } from "../client";
import type { LocalVideoFolder, LocalVideosSync } from "../types";

/*
 * The folders of the user's own videos (Settings, Local videos). What is in them is browsed as the built-in source
 * `LOCAL_VIDEOS_SOURCE_ID`, and its episodes play with `playDownloadedEpisode`. `syncLocalVideos` brings the library in
 * step with the folders that show in it.
 */

const FOLDER_FIELDS = `
  key
  path
  reachable
  showInLibrary
`;

export const LOCAL_VIDEO_FOLDERS_QUERY = /* GraphQL */ `
  query LocalVideoFolders {
    localVideoFolders {
      ${FOLDER_FIELDS}
    }
  }
`;

export const ADD_LOCAL_VIDEO_FOLDER_MUTATION = /* GraphQL */ `
  mutation AddLocalVideoFolder($path: String!) {
    addLocalVideoFolder(input: { path: $path }) {
      localVideoFolders {
        ${FOLDER_FIELDS}
      }
    }
  }
`;

export const CHANGE_LOCAL_VIDEO_FOLDER_MUTATION = /* GraphQL */ `
  mutation ChangeLocalVideoFolder($key: String!, $path: String!) {
    changeLocalVideoFolder(input: { key: $key, path: $path }) {
      localVideoFolders {
        ${FOLDER_FIELDS}
      }
    }
  }
`;

export const REMOVE_LOCAL_VIDEO_FOLDER_MUTATION = /* GraphQL */ `
  mutation RemoveLocalVideoFolder($key: String!) {
    removeLocalVideoFolder(input: { key: $key }) {
      localVideoFolders {
        ${FOLDER_FIELDS}
      }
    }
  }
`;

export const SHOW_LOCAL_VIDEO_FOLDER_MUTATION = /* GraphQL */ `
  mutation ShowLocalVideoFolder($key: String!, $inLibrary: Boolean!) {
    showLocalVideoFolder(input: { key: $key, inLibrary: $inLibrary }) {
      localVideoFolders {
        ${FOLDER_FIELDS}
      }
    }
  }
`;

export const SYNC_LOCAL_VIDEOS_MUTATION = /* GraphQL */ `
  mutation SyncLocalVideos {
    syncLocalVideos(input: {}) {
      added
      removed
      updated
    }
  }
`;

interface FoldersPayload {
  localVideoFolders: LocalVideoFolder[];
}

export async function fetchLocalVideoFolders(signal?: AbortSignal): Promise<LocalVideoFolder[]> {
  const data = await api.gql<FoldersPayload>(LOCAL_VIDEO_FOLDERS_QUERY, undefined, { signal });
  return data.localVideoFolders;
}

/** Reads the folders again and adds, updates and takes out their titles in the library. */
export async function syncLocalVideos(): Promise<LocalVideosSync> {
  const data = await api.gql<{ syncLocalVideos: LocalVideosSync }>(SYNC_LOCAL_VIDEOS_MUTATION);
  return data.syncLocalVideos;
}

/** What to do with the folders; each answers with the folders as they are then. */
export type LocalVideoFolderChange =
  | { action: "add"; path: string }
  /** The folder `key` is at `path` now: its titles stay the same ones. */
  | { action: "change"; key: string; path: string }
  /** Its titles are in the library by themselves, or leave it. */
  | { action: "show"; key: string; inLibrary: boolean }
  /** Its titles leave the library; its files stay. */
  | { action: "remove"; key: string };

export async function changeLocalVideoFolders(
  change: LocalVideoFolderChange,
): Promise<LocalVideoFolder[]> {
  switch (change.action) {
    case "add": {
      const data = await api.gql<{ addLocalVideoFolder: FoldersPayload }>(
        ADD_LOCAL_VIDEO_FOLDER_MUTATION,
        { path: change.path },
      );
      return data.addLocalVideoFolder.localVideoFolders;
    }
    case "change": {
      const data = await api.gql<{ changeLocalVideoFolder: FoldersPayload }>(
        CHANGE_LOCAL_VIDEO_FOLDER_MUTATION,
        { key: change.key, path: change.path },
      );
      return data.changeLocalVideoFolder.localVideoFolders;
    }
    case "show": {
      const data = await api.gql<{ showLocalVideoFolder: FoldersPayload }>(
        SHOW_LOCAL_VIDEO_FOLDER_MUTATION,
        { key: change.key, inLibrary: change.inLibrary },
      );
      return data.showLocalVideoFolder.localVideoFolders;
    }
    case "remove": {
      const data = await api.gql<{ removeLocalVideoFolder: FoldersPayload }>(
        REMOVE_LOCAL_VIDEO_FOLDER_MUTATION,
        { key: change.key },
      );
      return data.removeLocalVideoFolder.localVideoFolders;
    }
  }
}
