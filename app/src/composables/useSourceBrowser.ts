import { computed } from "vue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { fetchSourceBrowser, setSourceBrowser } from "../api/operations";
import type { SourceBrowser } from "../api/types";
import { useBackendStore } from "../stores/backend";
import { queryKeys } from "./queryKeys";

/** How often the download's progress is read while it runs. */
export const BROWSER_POLL_MS = 700;

/** The hidden browser some sources need: whether it is there, and how far its download is. */
export function useSourceBrowser() {
  const backend = useBackendStore();
  return useQuery({
    queryKey: queryKeys.sourceBrowser(),
    queryFn: ({ signal }) => fetchSourceBrowser(signal),
    enabled: computed(() => backend.ready),
    staleTime: 0,
    refetchInterval: (q) => (q.state.data?.state === "DOWNLOADING" ? BROWSER_POLL_MS : false),
  });
}

/** Turns it on (which downloads it) or off. */
export function useSetSourceBrowser() {
  const queryClient = useQueryClient();
  const key = queryKeys.sourceBrowser();
  return useMutation({
    mutationFn: async (enabled: boolean) => {
      // a poll that was under way would put the old state back
      await queryClient.cancelQueries({ queryKey: key });
      return setSourceBrowser(enabled);
    },
    scope: { id: "sourceBrowser" },
    onSuccess: (browser) => queryClient.setQueryData<SourceBrowser>(key, browser),
    onError: () => void queryClient.invalidateQueries({ queryKey: key }),
  });
}
