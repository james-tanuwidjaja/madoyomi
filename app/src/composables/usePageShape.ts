import { computed, onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter } from "vue";
import { pageShape, samplePages, shapeOf, type PageShape, type PageSize } from "../utils/pageShape";

/*
 * Looks at the first pages a title opens on, once, to tell a webtoon from a book (utils/pageShape.ts). While `needed`,
 * the reader waits for the answer: `sample` is the pages to load for it, and after `SHAPE_WAIT_MS` it goes on with what
 * the pages loaded by then say, so a slow source can't hold it up. `onShape` gets the answer, to be kept. Without one
 * (no page could be measured, or the wait ended before the pages said anything) the next reader looks again.
 */

/** The longest the reader waits, from when the chapter's page list is in. */
export const SHAPE_WAIT_MS = 3000;

export interface PageShapeOptions {
  /** Another title starts over. */
  title: MaybeRefOrGetter<number>;
  /** The title's shape is wanted and not known yet. */
  needed: MaybeRefOrGetter<boolean>;
  /** The page the chapter opens on; null until its page list is in. */
  position: MaybeRefOrGetter<number | null>;
  pageCount: MaybeRefOrGetter<number>;
  /** A page's size: null when it failed or can't be measured, undefined while it loads. */
  size: (index: number) => PageSize | null | undefined;
  onShape: (shape: PageShape) => void;
}

export function usePageShape(opts: PageShapeOptions) {
  /** This reader has its answer, or gave up waiting. */
  const settled = ref(false);
  /** The pages looked at, fixed when looking starts: turning pages meanwhile doesn't change them. */
  const sample = ref<number[] | null>(null);
  let timer: ReturnType<typeof setTimeout> | null = null;

  const looking = computed(() => toValue(opts.needed) && !settled.value);

  const measured = () =>
    (sample.value ?? []).map((i) => opts.size(i)).filter((s): s is PageSize => !!s);

  function settle(shape: PageShape | null) {
    settled.value = true;
    if (shape) opts.onShape(shape);
  }

  function stop() {
    if (timer) clearTimeout(timer);
    timer = null;
    sample.value = null;
  }

  watch(
    () => toValue(opts.title),
    () => {
      stop();
      settled.value = false;
    },
  );

  watch(
    [looking, () => toValue(opts.position), () => toValue(opts.pageCount)] as const,
    ([on, position, count]) => {
      if (!on || position === null || count === 0) return stop();
      if (sample.value) return;
      sample.value = samplePages(position, count);
      timer = setTimeout(() => {
        const shape = shapeOf(measured());
        settle(shape === "unclear" ? null : shape);
      }, SHAPE_WAIT_MS);
    },
    { immediate: true },
  );

  watch(
    () => (sample.value ? pageShape(sample.value.map((i) => opts.size(i))) : null),
    (shape) => {
      if (shape) settle(measured().length > 0 ? shape : null);
    },
    { immediate: true },
  );

  onScopeDispose(stop);

  return {
    /** The reader should wait: the answer can still change its mode. */
    looking,
    /** The pages to load for it, most urgent first; null when it isn't looking. */
    sample: computed(() => (looking.value ? sample.value : null)),
  };
}
