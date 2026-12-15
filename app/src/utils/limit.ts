/** Thrown for a task whose `skip()` said yes when its turn came: it never ran. */
export class LimiterSkipped extends Error {
  constructor() {
    super("Skipped: no longer wanted");
    this.name = "LimiterSkipped";
  }
}

export interface LimitOptions {
  /** Asked when the task's turn comes; true drops it (it rejects with {@link LimiterSkipped}). */
  skip?: () => boolean;
}

export interface Limiter {
  run<T>(task: () => Promise<T>, options?: LimitOptions): Promise<T>;
  /** Tasks running now. */
  readonly active: number;
  /** Tasks waiting for a turn. */
  readonly waiting: number;
}

/**
 * Runs at most `max` tasks at a time, the others in the order they came. A task that fails (or throws before its
 * promise) frees its turn like one that succeeds.
 */
export function createLimiter(max: number): Limiter {
  const limit = Math.max(1, Math.floor(max));
  const queue: (() => void)[] = [];
  let active = 0;

  function next() {
    while (active < limit && queue.length) queue.shift()!();
  }

  function run<T>(task: () => Promise<T>, options: LimitOptions = {}): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      queue.push(() => {
        if (options.skip?.()) {
          reject(new LimiterSkipped());
          return;
        }
        active++;
        let result: Promise<T>;
        try {
          result = task();
        } catch (e) {
          result = Promise.reject(e);
        }
        result.then(resolve, reject).finally(() => {
          active--;
          next();
        });
      });
      next();
    });
  }

  return {
    run,
    get active() {
      return active;
    },
    get waiting() {
      return queue.length;
    },
  };
}
