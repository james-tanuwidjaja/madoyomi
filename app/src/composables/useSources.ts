import { computed, toValue, type MaybeRefOrGetter } from "vue";
import { useInfiniteQuery, useQuery, useQueryClient, type QueryClient } from "@tanstack/vue-query";
import { useBackendStore } from "../stores/backend";
import { browseSource, fetchSourceFilters, fetchSources } from "../api/operations";
import {
  LOCAL_VIDEOS_SOURCE_ID,
  type BrowseType,
  type FilterChange,
  type MediaKind,
} from "../api/types";
import { queryKeys, type BrowseKey } from "./queryKeys";

/** The sources of `kind`'s installed extensions. They change with installs, which invalidate this. */
export function useSources(kind: MaybeRefOrGetter<MediaKind>) {
  const backend = useBackendStore();
  return useQuery({
    queryKey: computed(() => queryKeys.sources(toValue(kind))),
    queryFn: ({ signal }) => fetchSources(toValue(kind), signal),
    enabled: computed(() => backend.ready),
    staleTime: 5 * 60_000,
  });
}

/**
 * A source's filter list. It only changes with the extension (an update invalidates `sources`, and this with it), and for
 * the local videos with the folders on the disk (each first page of {@link useSourceBrowse} reads it again).
 */
export function useSourceFilters(
  kind: MaybeRefOrGetter<MediaKind>,
  sourceId: MaybeRefOrGetter<string | null>,
) {
  const backend = useBackendStore();
  return useQuery({
    queryKey: computed(() => queryKeys.sourceFilters(toValue(kind), toValue(sourceId) ?? "")),
    queryFn: ({ signal }) => fetchSourceFilters(toValue(kind), toValue(sourceId)!, signal),
    enabled: computed(() => backend.ready && !!toValue(sourceId)),
    staleTime: Infinity,
  });
}

/*
 * Sources whose settings changed since their last browse. The server loads a new instance of such a source at its
 * next browse and only then stores the instance's `baseUrl` (a mirror setting changes it), so the source list is
 * read again after that browse.
 */
const changedSources = new Set<string>();

/** Marks a source whose preferences changed (composables/usePreferences.ts). */
export function markSourceChanged(kind: MediaKind, sourceId: string) {
  changedSources.add(`${kind}:${sourceId}`);
}

/** After a browse or search of a source answered: reads the source list again if the source was marked changed. */
export function noteBrowsed(queryClient: QueryClient, kind: MediaKind, sourceId: string) {
  if (changedSources.delete(`${kind}:${sourceId}`)) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.sources(kind), exact: true });
  }
}

export interface BrowseParams {
  kind: MediaKind;
  sourceId: string;
  type: BrowseType;
  query?: string;
  filters?: FilterChange[];
}

function browseKey(p: BrowseParams): BrowseKey {
  return {
    kind: p.kind,
    sourceId: p.sourceId,
    type: p.type,
    query: p.type === "SEARCH" ? (p.query ?? "") : null,
    filters: p.filters?.length ? p.filters : null,
  };
}

/**
 * A source's popular, latest or search results, page by page. Browsing is a mutation on the server
 * (it stores the entries), wrapped here in an infinite query: page N+1 is asked for while the last page says
 * `hasNextPage`. A change of kind, source, type, query or filters starts over at page 1.
 *
 * The request isn't aborted when the view goes away: the server has done the work by then, and the page stays
 * cached for a return visit (5 min). The local videos are shown from the cache too, but read from the disk again on each
 * visit, together with their filters (the folders).
 */
export function useSourceBrowse(params: MaybeRefOrGetter<BrowseParams | null>) {
  const queryClient = useQueryClient();
  const backend = useBackendStore();
  const key = computed(() => {
    const p = toValue(params);
    return p ? browseKey(p) : null;
  });
  return useInfiniteQuery({
    queryKey: computed(() => queryKeys.browse(key.value)),
    queryFn: async ({ queryKey, pageParam }) => {
      const k = queryKey[2] as BrowseKey;
      const page = await browseSource({
        kind: k.kind,
        sourceId: k.sourceId,
        type: k.type,
        page: pageParam,
        query: k.query ?? undefined,
        filters: k.filters ?? undefined,
      });
      noteBrowsed(queryClient, k.kind, k.sourceId);
      if (k.sourceId === LOCAL_VIDEOS_SOURCE_ID && pageParam === 1) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.sourceFilters(k.kind, k.sourceId),
        });
      }
      return page;
    },
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.hasNextPage ? pages.length + 1 : undefined),
    enabled: computed(() => backend.ready && key.value !== null),
    staleTime: computed(() => (key.value?.sourceId === LOCAL_VIDEOS_SOURCE_ID ? 0 : 5 * 60_000)),
    gcTime: 10 * 60_000,
  });
}
