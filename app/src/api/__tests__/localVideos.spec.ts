import { afterEach, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ gql: vi.fn() }));

vi.mock("../client", async (importOriginal) => {
  const real = await importOriginal<typeof import("../client")>();
  return { ...real, api: { ...real.api, gql: client.gql } };
});

import {
  ADD_LOCAL_VIDEO_FOLDER_MUTATION,
  CHANGE_LOCAL_VIDEO_FOLDER_MUTATION,
  changeLocalVideoFolders,
  fetchLocalVideoFolders,
  REMOVE_LOCAL_VIDEO_FOLDER_MUTATION,
  SHOW_LOCAL_VIDEO_FOLDER_MUTATION,
  SYNC_LOCAL_VIDEOS_MUTATION,
  syncLocalVideos,
} from "../operations/localVideos";

afterEach(() => vi.clearAllMocks());

const localVideoFolders = [
  { key: "Videos", path: "D:\\Videos", reachable: true, showInLibrary: true },
];

it("reads the folders, and gives them as they are after each change", async () => {
  client.gql.mockResolvedValueOnce({ localVideoFolders });
  expect(await fetchLocalVideoFolders()).toEqual(localVideoFolders);

  client.gql.mockResolvedValueOnce({ addLocalVideoFolder: { localVideoFolders } });
  expect(await changeLocalVideoFolders({ action: "add", path: "D:\\Videos" })).toEqual(
    localVideoFolders,
  );
  expect(client.gql).toHaveBeenLastCalledWith(ADD_LOCAL_VIDEO_FOLDER_MUTATION, {
    path: "D:\\Videos",
  });

  client.gql.mockResolvedValueOnce({ changeLocalVideoFolder: { localVideoFolders } });
  await changeLocalVideoFolders({ action: "change", key: "Videos", path: "E:\\Videos" });
  expect(client.gql).toHaveBeenLastCalledWith(CHANGE_LOCAL_VIDEO_FOLDER_MUTATION, {
    key: "Videos",
    path: "E:\\Videos",
  });

  client.gql.mockResolvedValueOnce({ showLocalVideoFolder: { localVideoFolders } });
  await changeLocalVideoFolders({ action: "show", key: "Videos", inLibrary: false });
  expect(client.gql).toHaveBeenLastCalledWith(SHOW_LOCAL_VIDEO_FOLDER_MUTATION, {
    key: "Videos",
    inLibrary: false,
  });

  client.gql.mockResolvedValueOnce({ removeLocalVideoFolder: { localVideoFolders: [] } });
  expect(await changeLocalVideoFolders({ action: "remove", key: "Videos" })).toEqual([]);
  expect(client.gql).toHaveBeenLastCalledWith(REMOVE_LOCAL_VIDEO_FOLDER_MUTATION, {
    key: "Videos",
  });
});

it("brings the library in step with the folders", async () => {
  const changes = { added: 2, removed: 1, updated: 0 };
  client.gql.mockResolvedValueOnce({ syncLocalVideos: changes });
  expect(await syncLocalVideos()).toEqual(changes);
  expect(client.gql).toHaveBeenCalledWith(SYNC_LOCAL_VIDEOS_MUTATION);
});
