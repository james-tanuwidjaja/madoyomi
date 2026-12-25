import { computed, ref, toValue, type MaybeRefOrGetter } from "vue";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { deleteMangaMeta, fetchMangaReaderMeta, setMangaMeta } from "../api/operations";
import type { Manga, MangaReaderMeta } from "../api/types";
import { useBackendStore } from "../stores/backend";
import { useReaderStore } from "../stores/reader";
import type { ReadingDirection } from "../utils/pagedNav";
import type { PageShape } from "../utils/pageShape";
import {
  MANGA_DIRECTION_KEY,
  MANGA_MODE_KEY,
  MANGA_SHAPE_KEY,
  needsShape,
  parseMangaMeta,
  parseMangaShape,
  resolveDirection,
  resolveReaderMode,
  statedDirection,
  type ReaderMode,
  type TitleTraits,
} from "../utils/readerSettings";
import { queryKeys } from "./queryKeys";

/*
 * A manga's reader settings: its own mode and direction from its meta (upstream's `setMangaMeta`,
 * tied to the database's manga id and kept in backups), resolved against what its source states, its source's name, the
 * shape of its pages (kept in the meta too, once the reader has looked), its genres and the global settings on this
 * device (utils/readerSettings.ts). Changes show at once and are written in order; a write
 * that fails reads the meta again and sets `error`.
 */

export function useMangaReaderSettings(
  mangaId: MaybeRefOrGetter<number>,
  manga: MaybeRefOrGetter<Manga | null | undefined>,
) {
  const backend = useBackendStore();
  const store = useReaderStore();
  const queryClient = useQueryClient();
  const id = () => toValue(mangaId);

  const query = useQuery({
    queryKey: computed(() => queryKeys.mangaReaderMeta(id())),
    queryFn: ({ signal }) => fetchMangaReaderMeta(id(), signal),
    enabled: computed(() => backend.ready && id() > 0),
    staleTime: 5 * 60_000,
  });

  const own = computed(() => parseMangaMeta(query.data.value?.meta ?? []));
  const traits = computed<TitleTraits>(() => ({
    genres: toValue(manga)?.genre ?? [],
    sourceName: query.data.value?.sourceName ?? null,
    stated: query.data.value?.stated ?? null,
    shape: parseMangaShape(query.data.value?.meta ?? []),
  }));
  const resolved = computed(() =>
    resolveReaderMode({ ...traits.value, manga: own.value.mode, prefs: store.prefs }),
  );
  /** What the manga gets without a mode of its own (the mode for webtoons or for manga). */
  const fallbackMode = computed(
    () => resolveReaderMode({ ...traits.value, manga: null, prefs: store.prefs }).mode,
  );
  const mode = computed(() => resolved.value.mode);
  const origin = computed(() => resolved.value.origin);
  const smart = computed(() => store.prefs.webtoonDetection === "smart");
  /** The direction its source states, which only the smart detection follows. */
  const sourceDirection = computed(() =>
    smart.value ? statedDirection(traits.value.stated) : null,
  );
  /** The direction without one of its own. */
  const fallbackDirection = computed(() =>
    resolveDirection(null, store.prefs.direction, sourceDirection.value),
  );
  const direction = computed(() => resolveDirection(own.value.direction, fallbackDirection.value));
  /** The meta was read (or couldn't be: the defaults then), so the mode won't change under the reader. */
  const ready = computed(() => query.isSuccess.value || query.isError.value);
  /** The mode depends on the shape of the manga's pages, and the reader hasn't looked at them yet. */
  const wantsShape = computed(
    () =>
      query.isSuccess.value && smart.value && own.value.mode === null && needsShape(traits.value),
  );
  const error = ref<unknown>(null);

  let chain: Promise<unknown> = Promise.resolve();

  function cache(mid: number, key: string, value: string | null) {
    queryClient.setQueryData<MangaReaderMeta>(queryKeys.mangaReaderMeta(mid), (old) => {
      const meta = (old?.meta ?? []).filter((m) => m.key !== key);
      if (value !== null) meta.push({ key, value });
      return {
        mangaId: mid,
        sourceName: old?.sourceName ?? null,
        stated: old?.stated ?? null,
        meta,
      };
    });
  }

  /** Sets (a string) or removes (null) one key: in the cache at once, then on the backend, in order. */
  function write(key: string, value: string | null) {
    const mid = id();
    const qk = queryKeys.mangaReaderMeta(mid);
    cache(mid, key, value);
    error.value = null;
    chain = chain
      .then(() => (value === null ? deleteMangaMeta(mid, key) : setMangaMeta(mid, key, value)))
      .catch((e: unknown) => {
        error.value = e;
        void queryClient.invalidateQueries({ queryKey: qk });
      });
    return chain;
  }

  /** Keeps the shape of the manga's pages. When it can't be saved, only the next reader has to look again. */
  function setShape(shape: PageShape) {
    const mid = id();
    cache(mid, MANGA_SHAPE_KEY, shape);
    chain = chain
      .then(() => setMangaMeta(mid, MANGA_SHAPE_KEY, shape))
      .catch((e: unknown) => console.debug("couldn't keep the shape of the pages", mid, e));
  }

  return {
    /** The mode the reader shows, and where it came from. */
    mode,
    origin,
    direction,
    fallbackMode,
    fallbackDirection,
    /** The direction without one of its own is the source's. */
    directionStated: computed(() => sourceDirection.value !== null),
    wantsShape,
    setShape,
    /** The manga's own values (null: it follows the defaults). */
    own,
    ready,
    error,
    setMode: (m: ReaderMode | null) => write(MANGA_MODE_KEY, m),
    setDirection: (d: ReadingDirection | null) => write(MANGA_DIRECTION_KEY, d),
    /** The manga follows the defaults again. */
    reset: () => Promise.all([write(MANGA_MODE_KEY, null), write(MANGA_DIRECTION_KEY, null)]),
  };
}
