import { computed, toValue, type MaybeRefOrGetter } from "vue";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/vue-query";
import {
  changeLocalVideoFolders,
  fetchLocalVideoFolders,
  syncLocalVideos,
  type LocalVideoFolderChange,
} from "../api/operations";
import {
  LOCAL_VIDEOS_SOURCE_ID,
  type LocalVideoFolder,
  type LocalVideosSync,
  type MediaKind,
} from "../api/types";
import { useBackendStore } from "../stores/backend";
import { queryKeys } from "./queryKeys";

/** How often a folder that is out of reach is looked at again. */
const FOLDER_GONE_POLL_MS = 10_000;

/** The chosen folders of the user's own videos, and whether each is there. */
export function useLocalVideoFolders(enabled: MaybeRefOrGetter<boolean> = true) {
  const backend = useBackendStore();
  return useQuery({
    queryKey: queryKeys.localVideoFolders(),
    queryFn: ({ signal }) => fetchLocalVideoFolders(signal),
    enabled: computed(() => backend.ready && toValue(enabled)),
    staleTime: 0,
    refetchInterval: (q) => (q.state.data?.some((f) => !f.reachable) ? FOLDER_GONE_POLL_MS : false),
  });
}

// what a sync, or a folder that doesn't show there any more, changes
function invalidateLibrary(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.library("anime") });
  void queryClient.invalidateQueries({ queryKey: queryKeys.categories("anime") });
  void queryClient.invalidateQueries({ queryKey: queryKeys.updates("anime") });
  void queryClient.invalidateQueries({ queryKey: queryKeys.updateMarks("anime") });
}

function syncQuery(queryClient: QueryClient) {
  return {
    queryKey: queryKeys.localVideosSync(),
    queryFn: async (): Promise<LocalVideosSync> => {
      const changes = await syncLocalVideos();
      if (changes.added || changes.removed || changes.updated) invalidateLibrary(queryClient);
      // the open pages of titles with new episodes
      if (changes.updated) void queryClient.invalidateQueries({ queryKey: ["api", "anime"] });
      return changes;
    },
  };
}

/**
 * Brings the anime library in step with the video folders while the Library shows `kind` anime: on each visit, at most
 * every 30 seconds. It is a mutation on the server, wrapped in a query for its staleness, as browsing is. The library
 * shows what it has meanwhile, and a sync that fails is tried again on the next visit.
 */
export function useLocalVideosSync(kind: MaybeRefOrGetter<MediaKind>) {
  const queryClient = useQueryClient();
  const backend = useBackendStore();
  return useQuery({
    ...syncQuery(queryClient),
    enabled: computed(() => backend.ready && toValue(kind) === "anime"),
    staleTime: 30_000,
  });
}

/**
 * Adds, changes, shows, hides or removes a folder. The library follows, and what was browsed of the local videos is read
 * again after it.
 */
export function useChangeLocalVideoFolders() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: LocalVideoFolderChange) => changeLocalVideoFolders(change),
    onSuccess: async (folders) => {
      queryClient.setQueryData<LocalVideoFolder[]>(queryKeys.localVideoFolders(), folders);
      void queryClient.invalidateQueries({ queryKey: queryKeys.globalSearch() });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.sourceFilters("anime", LOCAL_VIDEOS_SOURCE_ID),
      });
      invalidateLibrary(queryClient);
      // a sync that runs read the folders before the change
      await queryClient.cancelQueries({ queryKey: queryKeys.localVideosSync() });
      void queryClient.prefetchQuery({ ...syncQuery(queryClient), staleTime: 0 });
    },
  });
}
