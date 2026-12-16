import { onBeforeUnmount, toValue, watch, type MaybeRefOrGetter } from "vue";
import { useQueryClient } from "@tanstack/vue-query";
import { readerLeftChapter, readerOpenedChapter } from "../api/operations";
import { queryKeys } from "./queryKeys";

/*
 * The reader's part in Download ahead and Delete after reading (Settings > Downloads, since 0.4.0): it tells the
 * backend when a chapter opens (the backend queues the next unread ones if the setting is on and the manga is in the
 * library) and when the reader leaves one, for another chapter or by closing (the backend deletes its download if
 * the setting is on and the chapter is read and not bookmarked). A chapter is left only once its progress is saved
 * (`settled`), so a read mark made on the last page counts. Failures are only logged: neither is worth an error.
 */
export interface ReaderDownloadsOptions {
  mangaId: MaybeRefOrGetter<number>;
  chapterId: MaybeRefOrGetter<number>;
  /** Waits for the reading progress's saves (useReadingProgress's `settled`). */
  settled: () => Promise<void>;
  opened?: (chapterId: number) => Promise<unknown>;
  left?: (chapterId: number) => Promise<boolean>;
}

export function useReaderDownloads(opts: ReaderDownloadsOptions) {
  const queryClient = useQueryClient();
  const opened = opts.opened ?? readerOpenedChapter;
  const left = opts.left ?? readerLeftChapter;

  function open(id: number) {
    if (id <= 0) return;
    opened(id).catch((e: unknown) => console.debug("readerOpenedChapter failed", id, e));
  }

  function leave(id: number, mangaId: number) {
    if (id <= 0) return;
    void opts
      .settled()
      .then(() => left(id))
      .then((deleted) => {
        // the chapter list's Downloaded badge
        if (deleted) void queryClient.invalidateQueries({ queryKey: queryKeys.chapters(mangaId) });
      })
      .catch((e: unknown) => console.debug("readerLeftChapter failed", id, e));
  }

  watch(
    () => toValue(opts.chapterId),
    (id, before) => {
      if (before !== undefined && before !== id) leave(before, toValue(opts.mangaId));
      open(id);
    },
    { immediate: true },
  );

  onBeforeUnmount(() => leave(toValue(opts.chapterId), toValue(opts.mangaId)));
}
