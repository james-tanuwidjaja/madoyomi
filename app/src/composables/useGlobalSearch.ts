import { computed, toValue, type MaybeRefOrGetter } from "vue";
import { useQueries, useQueryClient } from "@tanstack/vue-query";
import { browseSource } from "../api/operations";
import type { MediaKind } from "../api/types";
import { useBackendStore } from "../stores/backend";
import { createLimiter } from "../utils/limit";
import { queryKeys } from "./queryKeys";
import { noteBrowsed } from "./useSources";

/** How many sources a global search asks at once; the others wait their turn. */
export const GLOBAL_SEARCH_CONCURRENCY = 5;

/** One for the app: two searches (a new query, the other kind) share the same turns. */
const limiter = createLimiter(GLOBAL_SEARCH_CONCURRENCY);

/**
 * Global search: page 1 of `query` on each of `sourceIds`, one query per source (key
 * `queryKeys.globalSearch(kind, sourceId, query)`), at most {@link GLOBAL_SEARCH_CONCURRENCY} at a time. Each row
 * fills in when its source answers. An empty query asks nothing.
 *
 * Like a source page, a search is a mutation on the server (it stores the entries), so it isn't aborted when the
 * page goes away; the answers stay cached for 5 minutes (opening an entry and coming back searches nothing again).
 * A search still waiting for its turn when nothing shows it any more (a new query, the other kind, another page) is
 * dropped instead; it runs again if its row comes back.
 *
 * Returns each source's result by id.
 */
export function useGlobalSearch(
  kind: MaybeRefOrGetter<MediaKind>,
  query: MaybeRefOrGetter<string>,
  sourceIds: MaybeRefOrGetter<readonly string[]>,
) {
  const queryClient = useQueryClient();
  const backend = useBackendStore();

  const ids = computed(() => (toValue(query).trim() ? [...toValue(sourceIds)] : []));
  const results = useQueries({
    queries: () => {
      const k = toValue(kind);
      const q = toValue(query).trim();
      return ids.value.map((sourceId) => {
        const queryKey = queryKeys.globalSearch(k, sourceId, q);
        const unwatched = () =>
          (queryClient.getQueryCache().find({ queryKey, exact: true })?.getObserversCount() ??
            0) === 0;
        return {
          queryKey,
          queryFn: () =>
            limiter.run(
              async () => {
                const page = await browseSource({
                  kind: k,
                  sourceId,
                  type: "SEARCH",
                  page: 1,
                  query: q,
                });
                noteBrowsed(queryClient, k, sourceId);
                return page;
              },
              { skip: unwatched },
            ),
          enabled: backend.ready,
          staleTime: 5 * 60_000,
          gcTime: 10 * 60_000,
        };
      });
    },
  });

  return computed(() => {
    const byId = new Map<string, (typeof results.value)[number]>();
    ids.value.forEach((id, i) => {
      const r = results.value[i];
      if (r) byId.set(id, r);
    });
    return byId;
  });
}
