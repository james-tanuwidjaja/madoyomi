import { api } from "../client";
import type { LocalVideoFolder } from "../types";

/*
 * The folders of the user's own videos (Settings, Local videos). What is in them is browsed as the built-in source
 * `LOCAL_VIDEOS_SOURCE_ID`, and its episodes play with `playDownloadedEpisode`.
 */

const FOLDER_FIELDS = `
  key
  path
  reachable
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

interface FoldersPayload {
  localVideoFolders: LocalVideoFolder[];
}

export async function fetchLocalVideoFolders(signal?: AbortSignal): Promise<LocalVideoFolder[]> {
  const data = await api.gql<FoldersPayload>(LOCAL_VIDEO_FOLDERS_QUERY, undefined, { signal });
  return data.localVideoFolders;
}

/** What to do with the folders; each answers with the folders as they are then. */
export type LocalVideoFolderChange =
  | { action: "add"; path: string }
  /** The folder `key` is at `path` now: its titles stay the same ones. */
  | { action: "change"; key: string; path: string }
  /** Its files stay, and so do its titles in the library. */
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
    case "remove": {
      const data = await api.gql<{ removeLocalVideoFolder: FoldersPayload }>(
        REMOVE_LOCAL_VIDEO_FOLDER_MUTATION,
        { key: change.key },
      );
      return data.removeLocalVideoFolder.localVideoFolders;
    }
  }
}
