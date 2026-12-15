import { describe, expect, it } from "vitest";
import { createLimiter, LimiterSkipped } from "../limit";

/** A task that ends when told to. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("createLimiter", () => {
  it("never runs more than N tasks at once, the rest in order", async () => {
    const limiter = createLimiter(2);
    const started: number[] = [];
    let peak = 0;
    const tasks = Array.from({ length: 5 }, () => deferred<number>());
    const results = tasks.map((d, i) =>
      limiter.run(() => {
        started.push(i);
        peak = Math.max(peak, limiter.active);
        return d.promise;
      }),
    );

    expect(started).toEqual([0, 1]);
    expect(limiter.waiting).toBe(3);
    tasks[1]!.resolve(1);
    await tick();
    expect(started).toEqual([0, 1, 2]);
    tasks.forEach((d, i) => d.resolve(i));
    expect(await Promise.all(results)).toEqual([0, 1, 2, 3, 4]);
    expect(peak).toBe(2);
    expect(limiter.active).toBe(0);
  });

  it("settles every task, and a rejection doesn't stall the rest", async () => {
    const limiter = createLimiter(1);
    const boom = new Error("boom");
    const results = await Promise.allSettled([
      limiter.run(() => Promise.reject(boom)),
      limiter.run(() => {
        throw boom;
      }),
      limiter.run(() => Promise.resolve("ok")),
    ]);
    expect(results).toEqual([
      { status: "rejected", reason: boom },
      { status: "rejected", reason: boom },
      { status: "fulfilled", value: "ok" },
    ]);
    expect(limiter.active).toBe(0);
  });

  it("drops a task that is no longer wanted when its turn comes, without running it", async () => {
    const limiter = createLimiter(1);
    const first = deferred<string>();
    let wanted = true;
    let ran = false;
    const a = limiter.run(() => first.promise);
    const b = limiter.run(
      async () => {
        ran = true;
        return "b";
      },
      { skip: () => !wanted },
    );
    const c = limiter.run(async () => "c");

    wanted = false;
    first.resolve("a");
    expect(await a).toBe("a");
    await expect(b).rejects.toBeInstanceOf(LimiterSkipped);
    expect(await c).toBe("c");
    expect(ran).toBe(false);
  });
});
