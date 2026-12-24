import { computed, toValue, type MaybeRefOrGetter } from "vue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  changeLocalVideoFolders,
  fetchLocalVideoFolders,
  type LocalVideoFolderChange,
} from "../api/operations";
import { LOCAL_VIDEOS_SOURCE_ID, type LocalVideoFolder } from "../api/types";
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

/** Adds, changes or removes a folder. What was browsed of the local videos is read again after it. */
export function useChangeLocalVideoFolders() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: LocalVideoFolderChange) => changeLocalVideoFolders(change),
    onSuccess: (folders) => {
      queryClient.setQueryData<LocalVideoFolder[]>(queryKeys.localVideoFolders(), folders);
      void queryClient.invalidateQueries({ queryKey: queryKeys.globalSearch() });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.sourceFilters("anime", LOCAL_VIDEOS_SOURCE_ID),
      });
    },
  });
}
