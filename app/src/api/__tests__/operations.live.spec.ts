// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  buildClientSchema,
  getIntrospectionQuery,
  parse,
  validate,
  type IntrospectionQuery,
} from "graphql";

import { ApiError, createApiClient } from "../client";
import { createSubscriptionClient } from "../ws";
import * as operations from "../operations";
import type { Filter, Preference, SourceBase, SourcePreferenceChange } from "../types";
import { changeFor, changeTaken, preferenceValue } from "../../utils/preferences";
import { releaseDate } from "../../utils/releaseDate";
import {
  defaultFilterState,
  filterChanges,
  withFilterValue,
  type FilterState,
} from "../../utils/filters";

/*
 * Live check against a running server (hand-written types, checked here instead of
 * generated). Skipped unless both are set, e.g. for a server from tools/run-server.ps1 or Start-MadoyomiServer:
 *
 *   $env:MADOYOMI_LIVE_URL = 'http://127.0.0.1:<port>'; $env:MADOYOMI_LIVE_TOKEN = '<its MADOYOMI_TOKEN>'
 *   pnpm vitest run src/api/__tests__/operations.live.spec.ts
 *
 * It validates every operation document of src/api/operations against the server's schema (introspection), runs the
 * real client with and without the token, and receives `extensionStoreRefreshed` through the real WebSocket client
 * (Node's WebSocket, which, like a browser's, fails the handshake if a requested subprotocol isn't echoed). The repo
 * refresh needs at least one repo in the server's data dir. The repo-kind check fetches yuzono's index (internet
 * access) and writes nothing: the server refuses the add before storing anything. The filtered search needs an
 * installed, trusted source of either kind (it skips when there is none) and the source's site. The details/library
 * check refreshes the first Popular entry of one source per kind and adds it to the library and removes it again
 * (it puts back an entry that was already there). The preference check changes one preference of a configurable
 * source per kind and puts it back.
 */

// TypeScript 6 loads no @types by default, so `process` is reached through globalThis.
const env =
  (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const baseUrl = env.MADOYOMI_LIVE_URL?.replace(/\/+$/, "");
const token = env.MADOYOMI_LIVE_TOKEN;

/** The source's defaults with one filter changed: a select's next option, else a sort, else a tri-state included. */
function someFilterChanged(filters: Filter[]): FilterState {
  const state = defaultFilterState(filters);
  const leaves: {
    f: Exclude<Filter, { __typename: "GroupFilter" }>;
    path: [number] | [number, number];
  }[] = [];
  filters.forEach((f, i) => {
    if (f.__typename === "GroupFilter")
      f.filters.forEach((c, j) => leaves.push({ f: c, path: [i, j] }));
    else leaves.push({ f, path: [i] });
  });
  const select = leaves.find((l) => l.f.__typename === "SelectFilter" && l.f.values.length > 1);
  if (select && select.f.__typename === "SelectFilter") {
    return withFilterValue(
      state,
      select.path,
      (select.f.selectDefault + 1) % select.f.values.length,
    );
  }
  const sort = leaves.find((l) => l.f.__typename === "SortFilter" && l.f.values.length > 0);
  if (sort && sort.f.__typename === "SortFilter") {
    const d = sort.f.sortDefault;
    return withFilterValue(state, sort.path, {
      index: d?.index ?? 0,
      ascending: !(d?.ascending ?? false),
    });
  }
  const tri = leaves.find((l) => l.f.__typename === "TriStateFilter");
  return tri ? withFilterValue(state, tri.path, "INCLUDE") : state;
}

const documents = Object.entries(operations).filter(
  (e): e is [string, string] =>
    typeof e[1] === "string" && /_(QUERY|MUTATION|SUBSCRIPTION)$/.test(e[0]),
);

describe.skipIf(!baseUrl || !token)("operations against the live server", () => {
  const client = createApiClient(() => ({ baseUrl: baseUrl!, token: token! }));

  it("finds the documents to check", () => {
    expect(documents.length).toBeGreaterThanOrEqual(31);
  });

  it("validates every operation document against the server's schema", async () => {
    const introspection = await client.gql<IntrospectionQuery>(getIntrospectionQuery());
    // assumeValid: upstream's schema has two input types without fields (DownloadChangedInput,
    // LibraryUpdateStatusChangedInput), which graphql-js rejects as a schema; our documents are still validated.
    const schema = buildClientSchema(introspection, { assumeValid: true });

    const problems = documents.flatMap(([name, doc]) =>
      validate(schema, parse(doc)).map((e) => `${name}: ${e.message}`),
    );
    expect(problems).toEqual([]);
  });

  it("is refused without the right token", async () => {
    const wrong = createApiClient(() => ({ baseUrl: baseUrl!, token: "not-the-token" }));
    const e = await wrong.gql(operations.EXTENSION_STORES_QUERY).catch((x: unknown) => x);

    expect(e).toBeInstanceOf(ApiError);
    expect((e as ApiError).code).toBe("UNAUTHORIZED");
    expect((e as ApiError).status).toBe(401);
  });

  it("runs the list queries", async () => {
    const stores = await client.gql<{ extensionStores: { nodes: unknown[] } }>(
      operations.EXTENSION_STORES_QUERY,
    );
    expect(Array.isArray(stores.extensionStores.nodes)).toBe(true);
    for (const doc of [operations.ANIME_SOURCES_QUERY, operations.MANGA_SOURCES_QUERY]) {
      await expect(client.gql(doc)).resolves.toBeTruthy();
    }
    await expect(client.gql(operations.EXTENSIONS_QUERY, { type: "ANIME" })).resolves.toBeTruthy();
  });

  // The Repos screen detects a repo's kind by trying one and, on this error, the other.
  it("refuses a repo added as the wrong kind with REPO_TYPE_MISMATCH and the packages", async () => {
    const e = await client
      .gql(operations.ADD_REPO_MUTATION, {
        indexUrl: "https://raw.githubusercontent.com/yuzono/anime-repo/repo/index.min.json",
        type: "MANGA",
        format: null,
      })
      .catch((x: unknown) => x);

    expect(e).toBeInstanceOf(ApiError);
    expect((e as ApiError).code).toBe("REPO_TYPE_MISMATCH");
    const details = (e as ApiError).details as { packages?: unknown };
    expect(Array.isArray(details.packages)).toBe(true);
    expect((details.packages as string[]).length).toBeGreaterThan(0);
  }, 60_000);

  // The source page's filter sheet: FilterRenderer's state, through filterChanges, is a change
  // list the real server takes, and the filtered search finds entries. A filter-only search has an empty query: the
  // sources tried apply their filters only then. Needs an installed, trusted source of a kind (it skips when there is
  // none) and the source's site. A source whose site fails (AnimeGG's own genre filter gives a 404) is recorded, and
  // the next one of the kind is tried; the kind passes when one works.
  it("runs a filtered search on an installed source of each kind", async (ctx) => {
    const report: string[] = [];
    let kindsTried = 0;
    for (const kind of ["anime", "manga"] as const) {
      const list =
        kind === "anime"
          ? (
              await client.gql<{ animeSources: { nodes: SourceBase[] } }>(
                operations.ANIME_SOURCES_QUERY,
              )
            ).animeSources.nodes
          : (await client.gql<{ sources: { nodes: SourceBase[] } }>(operations.MANGA_SOURCES_QUERY))
              .sources.nodes;
      const usable = list.filter(
        (s) => s.id !== "0" && s.extension.isTrusted && s.extension.isLoaded,
      );
      if (usable.length === 0) continue;
      kindsTried++;

      let worked = false;
      for (const source of usable) {
        const filters =
          kind === "anime"
            ? (
                await client.gql<{ animeSources: { nodes: { filters: Filter[] }[] } }>(
                  operations.ANIME_SOURCE_FILTERS_QUERY,
                  { id: source.id },
                )
              ).animeSources.nodes[0].filters
            : (
                await client.gql<{ source: { filters: Filter[] } }>(
                  operations.MANGA_SOURCE_FILTERS_QUERY,
                  { id: source.id },
                )
              ).source.filters;
        const changes = filterChanges(filters, someFilterChanged(filters));
        if (changes.length === 0) {
          report.push(`${kind} ${source.name}: no filter to change`);
          continue;
        }

        const search = async (filterList: unknown) => {
          const input = {
            source: source.id,
            type: "SEARCH",
            page: 1,
            query: "",
            filters: filterList,
          };
          if (kind === "anime") {
            const d = await client.gql<{ fetchSourceAnime: { animes: { id: number }[] } }>(
              operations.BROWSE_ANIME_MUTATION,
              { input },
            );
            return d.fetchSourceAnime.animes;
          }
          const d = await client.gql<{ fetchSourceManga: { mangas: { id: number }[] } }>(
            operations.BROWSE_MANGA_MUTATION,
            { input },
          );
          return d.fetchSourceManga.mangas;
        };
        const outcome = (p: Promise<{ id: number }[]>) =>
          p.then(
            (r) => ({ ok: true as const, count: r.length }),
            (e: unknown) => {
              // only the site's failure is a reason to try another source; anything else is ours
              if (e instanceof ApiError && e.code === "SOURCE_FAILED") {
                return { ok: false as const, error: `${e.code} ${e.message}` };
              }
              throw e;
            },
          );
        const plain = await outcome(search(null));
        const filtered = await outcome(search(changes));
        report.push(
          `${kind} ${source.name}: ${JSON.stringify(changes)} → ${
            filtered.ok ? `${filtered.count} entries` : filtered.error
          } (unfiltered: ${plain.ok ? plain.count : plain.error})`,
        );
        if (filtered.ok && filtered.count > 0) {
          worked = true;
          break;
        }
      }
      expect(worked, report.join("\n")).toBe(true);
    }
    console.info(report.join("\n"));
    if (kindsTried === 0) ctx.skip();
  }, 300_000);

  // The details page and the Library: a stored entry of each kind (the first of a usable
  // source's Popular) is refreshed from the source the way the page does it (anime: one call, a partial result on a
  // source failure; manga: fetchManga, then fetchChapters), then added to the library, found in the library list with
  // its time, and removed again (an entry that was already in the library is put back). The library round trip is
  // the database only; the refresh needs the source's site, and a SOURCE_FAILED is recorded as the site's.
  it("refreshes a stored entry of each kind and puts it in the library and back out", async (ctx) => {
    const report: string[] = [];
    let kindsTried = 0;
    for (const kind of ["anime", "manga"] as const) {
      const list =
        kind === "anime"
          ? (
              await client.gql<{ animeSources: { nodes: SourceBase[] } }>(
                operations.ANIME_SOURCES_QUERY,
              )
            ).animeSources.nodes
          : (await client.gql<{ sources: { nodes: SourceBase[] } }>(operations.MANGA_SOURCES_QUERY))
              .sources.nodes;
      const usable = list.filter(
        (s) => s.id !== "0" && s.extension.isTrusted && s.extension.isLoaded,
      );
      if (usable.length === 0) continue;
      kindsTried++;

      // the first usable source whose Popular has entries (a MangaDex language source can have none)
      const popular = async (sourceId: string) => {
        const input = { source: sourceId, type: "POPULAR", page: 1, query: null, filters: null };
        return kind === "anime"
          ? (
              await client.gql<{
                fetchSourceAnime: { animes: { id: number; inLibrary: boolean }[] };
              }>(operations.BROWSE_ANIME_MUTATION, { input })
            ).fetchSourceAnime.animes
          : (
              await client.gql<{
                fetchSourceManga: { mangas: { id: number; inLibrary: boolean }[] };
              }>(operations.BROWSE_MANGA_MUTATION, { input })
            ).fetchSourceManga.mangas;
      };
      let source = usable[0];
      let entries: { id: number; inLibrary: boolean }[] = [];
      for (const s of usable) {
        source = s;
        entries = await popular(s.id);
        if (entries.length > 0) break;
        report.push(`${kind} ${s.name} [${s.lang}]: Popular is empty, trying the next source`);
      }
      expect(entries.length, `${kind} Popular of every usable source`).toBeGreaterThan(0);
      const { id, inLibrary: wasInLibrary } = entries[0];

      // The refresh (and how many episodes or chapters it stored)
      let items = 0;
      if (kind === "anime") {
        const { data, errors } = await client.gqlResult<{
          fetchAnimeAndEpisodes: {
            anime: { id: number; initialized: boolean };
            episodes: unknown[];
          };
        }>(operations.FETCH_ANIME_AND_EPISODES_MUTATION, { id });
        expect(data?.fetchAnimeAndEpisodes.anime.id).toBe(id);
        items = data?.fetchAnimeAndEpisodes.episodes.length ?? 0;
        expect(
          errors.every((e) => e.code === "SOURCE_FAILED"),
          String(errors[0]),
        ).toBe(true);
        report.push(
          `anime ${source.name} #${id}: ${
            errors[0]
              ? `${errors[0].code} ${errors[0].message}`
              : `${data!.fetchAnimeAndEpisodes.episodes.length} episodes`
          }`,
        );
      } else {
        const outcome = await client
          .gql<{ fetchManga: { manga: { id: number } } }>(operations.FETCH_MANGA_MUTATION, { id })
          .then(() =>
            client.gql<{ fetchChapters: { chapters: unknown[] } }>(
              operations.FETCH_CHAPTERS_MUTATION,
              { mangaId: id },
            ),
          )
          .then(
            (d) => {
              items = d.fetchChapters.chapters.length;
              return `${items} chapters`;
            },
            (e: unknown) => {
              if (e instanceof ApiError && e.code === "SOURCE_FAILED")
                return `${e.code} ${e.message}`;
              throw e;
            },
          );
        report.push(`manga ${source.name} #${id}: ${outcome}`);
      }

      // The library
      const update =
        kind === "anime" ? operations.UPDATE_ANIME_MUTATION : operations.UPDATE_MANGA_MUTATION;
      const library = async () => {
        const d = await client.gql<
          Record<
            string,
            {
              nodes: {
                id: number;
                inLibraryAt: string;
                latestUploadAt?: string;
                latestFetchedAt?: string;
                latestUploadedChapter?: { uploadDate: string } | null;
                latestFetchedChapter?: { fetchedAt: string } | null;
              }[];
            }
          >
        >(kind === "anime" ? operations.LIBRARY_ANIME_QUERY : operations.LIBRARY_MANGA_QUERY);
        return d[kind === "anime" ? "animes" : "mangas"].nodes;
      };
      try {
        const added = await client.gql<Record<string, Record<string, { inLibrary: boolean }>>>(
          update,
          {
            id,
            inLibrary: true,
          },
        );
        expect(Object.values(added)[0][kind].inLibrary).toBe(true);
        const row = (await library()).find((e) => e.id === id);
        expect(row, `${kind} #${id} in the library list`).toBeTruthy();
        expect(Number(row!.inLibraryAt)).toBeGreaterThan(0);
        // Date fetched: with episodes or chapters stored, the entry has a date (the source's, or the fetch's)
        const released =
          kind === "anime"
            ? releaseDate(row!.latestUploadAt, row!.latestFetchedAt)
            : releaseDate(
                row!.latestUploadedChapter?.uploadDate,
                row!.latestFetchedChapter?.fetchedAt,
              );
        if (items > 0) expect(released.at, `${kind} #${id} Date fetched`).toBeGreaterThan(0);

        await client.gql(update, { id, inLibrary: false });
        expect((await library()).some((e) => e.id === id)).toBe(false);
      } finally {
        if (wasInLibrary) await client.gql(update, { id, inLibrary: true });
      }
    }
    console.info(report.join("\n"));
    if (kindsTried === 0) ctx.skip();
  }, 300_000);

  // The source settings page: one preference of a configurable source of each kind is changed
  // the way the page does it (manga: read, then change), read back, and restored. Only a switch, checkbox or list
  // that is enabled and visible is changed. The database and the source's SharedPreferences only, no site.
  it("changes a preference of a configurable source of each kind, reads it back and restores it", async (ctx) => {
    const report: string[] = [];
    let kindsTried = 0;
    for (const kind of ["anime", "manga"] as const) {
      const list =
        kind === "anime"
          ? (
              await client.gql<{ animeSources: { nodes: SourceBase[] } }>(
                operations.ANIME_SOURCES_QUERY,
              )
            ).animeSources.nodes
          : (await client.gql<{ sources: { nodes: SourceBase[] } }>(operations.MANGA_SOURCES_QUERY))
              .sources.nodes;
      const configurable = list.filter(
        (s) =>
          s.id !== "0" &&
          s.extension.isTrusted &&
          s.extension.isLoaded &&
          s.isConfigurable === true,
      );

      const read = async (id: string) =>
        kind === "anime"
          ? (
              await client.gql<{ animeSources: { nodes: { preferences: Preference[] }[] } }>(
                operations.ANIME_SOURCE_PREFERENCES_QUERY,
                { id },
              )
            ).animeSources.nodes[0].preferences
          : (
              await client.gql<{ source: { preferences: Preference[] } }>(
                operations.MANGA_SOURCE_PREFERENCES_QUERY,
                { id },
              )
            ).source.preferences;
      const change = async (id: string, c: SourcePreferenceChange) => {
        if (kind === "anime") {
          const d = await client.gql<{
            updateAnimeSourcePreference: { preferences: Preference[]; source: { id: string } };
          }>(operations.UPDATE_ANIME_SOURCE_PREFERENCE_MUTATION, {
            input: { source: id, change: c },
          });
          return d.updateAnimeSourcePreference;
        }
        await read(id); // upstream's change needs a read first (operations/preferences.ts)
        const d = await client.gql<{
          updateSourcePreference: { preferences: Preference[]; source: { id: string } };
        }>(operations.UPDATE_MANGA_SOURCE_PREFERENCE_MUTATION, {
          input: { source: id, change: c },
        });
        return d.updateSourcePreference;
      };

      for (const source of configurable) {
        const prefs = await read(source.id);
        const position = prefs.findIndex(
          (p) =>
            p.enabled &&
            p.visible &&
            (p.__typename === "SwitchPreference" ||
              p.__typename === "CheckBoxPreference" ||
              (p.__typename === "ListPreference" && p.entryValues.length > 1)),
        );
        if (position < 0) {
          report.push(`${kind} ${source.name}: no switch, checkbox or list to change`);
          continue;
        }
        kindsTried++;
        const p = prefs[position];
        const before = preferenceValue(p);
        const next =
          p.__typename === "ListPreference"
            ? p.entryValues[(p.entryValues.indexOf(before as string) + 1) % p.entryValues.length]
            : !before;
        const sent = changeFor(position, p, next);
        try {
          const r = await change(source.id, sent);
          expect(r.source.id).toBe(source.id);
          const taken = changeTaken(r.preferences[position], sent);
          const readBack = preferenceValue((await read(source.id))[position]);
          expect(readBack).toEqual(preferenceValue(r.preferences[position]));
          report.push(
            `${kind} ${source.name} #${position} ${p.key}: ${JSON.stringify(before)} → ${JSON.stringify(
              next,
            )} ${taken ? "taken" : "refused by the extension"}, read back ${JSON.stringify(readBack)}`,
          );
          // a refusal is legitimate, but the extensions tried so far take these values
          expect(taken, report.join("\n")).toBe(true);
        } finally {
          await change(source.id, changeFor(position, p, before));
        }
        expect(preferenceValue((await read(source.id))[position])).toEqual(before);
        break;
      }
    }
    console.info(report.join("\n"));
    if (kindsTried === 0) ctx.skip();
  }, 120_000);

  // The reader's image pipeline: a manga chapter's page routes, the first page through the backend
  // (the source's headers, then the cache), a prefetch of the next pages, and a page past the end as NOT_FOUND.
  // MangaPill when installed, else the first usable manga source with a Popular entry and chapters.
  // A manga's own reader settings live in its meta (upstream's setMangaMeta, strings only).
  it("keeps a manga's reader settings in its meta, gives them back with its source's name, and removes them", async (ctx) => {
    const list = (
      await client.gql<{ sources: { nodes: SourceBase[] } }>(operations.MANGA_SOURCES_QUERY)
    ).sources.nodes;
    const usable = list
      .filter((s) => s.id !== "0" && s.extension.isTrusted && s.extension.isLoaded)
      .sort((a, b) => Number(b.name === "MangaPill") - Number(a.name === "MangaPill"));
    if (usable.length === 0) return ctx.skip();
    const s = usable[0];
    const input = { source: s.id, type: "POPULAR", page: 1, query: null, filters: null };
    const mangas = (
      await client.gql<{ fetchSourceManga: { mangas: { id: number }[] } }>(
        operations.BROWSE_MANGA_MUTATION,
        { input },
      )
    ).fetchSourceManga.mangas;
    expect(mangas.length).toBeGreaterThan(0);
    const mangaId = mangas[0].id;
    type Meta = {
      manga: {
        id: number;
        meta: { key: string; value: string }[];
        source: { name: string } | null;
      };
    };
    const read = async () =>
      (await client.gql<Meta>(operations.MANGA_READER_META_QUERY, { id: mangaId })).manga;
    // the ones set here: the reader also keeps the shape of the pages it saw (madoyomi.reader.shape)
    const ours = (m: Meta["manga"]) =>
      m.meta
        .filter((x) => ["madoyomi.reader.mode", "madoyomi.reader.direction"].includes(x.key))
        .sort((a, b) => (a.key < b.key ? -1 : 1));

    const before = await read();
    expect(before.id).toBe(mangaId);
    expect(before.source?.name).toBe(s.name);
    for (const [key, value] of [
      ["madoyomi.reader.mode", "webtoon"],
      ["madoyomi.reader.direction", "ltr"],
      ["madoyomi.reader.mode", "double"],
    ]) {
      const r = await client.gql<{ setMangaMeta: { meta: { key: string; value: string } } }>(
        operations.SET_MANGA_META_MUTATION,
        { mangaId, key, value },
      );
      expect(r.setMangaMeta.meta).toEqual({ key, value });
    }
    // one value per key: the second mode replaced the first
    expect(ours(await read())).toEqual([
      { key: "madoyomi.reader.direction", value: "ltr" },
      { key: "madoyomi.reader.mode", value: "double" },
    ]);

    for (const key of ["madoyomi.reader.mode", "madoyomi.reader.direction"]) {
      await client.gql(operations.DELETE_MANGA_META_MUTATION, { mangaId, key });
    }
    // removing a key it hasn't got is no error
    await client.gql(operations.DELETE_MANGA_META_MUTATION, {
      mangaId,
      key: "madoyomi.reader.mode",
    });
    expect(ours(await read())).toEqual([]);
    console.info(
      `[live] manga meta round trip on ${s.name} manga ${mangaId}: set, replaced, read and removed`,
    );
  });

  it("reads a chapter's pages through the backend, prefetches the next ones and serves them from the cache", async (ctx) => {
    const list = (
      await client.gql<{ sources: { nodes: SourceBase[] } }>(operations.MANGA_SOURCES_QUERY)
    ).sources.nodes;
    const usable = list
      .filter((s) => s.id !== "0" && s.extension.isTrusted && s.extension.isLoaded)
      .sort((a, b) => Number(b.name === "MangaPill") - Number(a.name === "MangaPill"));
    if (usable.length === 0) return ctx.skip();
    const report: string[] = [];

    let chapter: { id: number; name: string; sourceOrder: number } | undefined;
    let sourceName = "";
    for (const s of usable.slice(0, 5)) {
      const input = { source: s.id, type: "POPULAR", page: 1, query: null, filters: null };
      const mangas = (
        await client.gql<{ fetchSourceManga: { mangas: { id: number }[] } }>(
          operations.BROWSE_MANGA_MUTATION,
          { input },
        )
      ).fetchSourceManga.mangas;
      if (mangas.length === 0) continue;
      const chapters = (
        await client.gql<{
          fetchChapters: { chapters: { id: number; name: string; sourceOrder: number }[] };
        }>(operations.FETCH_CHAPTERS_MUTATION, { mangaId: mangas[0].id })
      ).fetchChapters.chapters;
      if (chapters.length === 0) continue;
      chapter = [...chapters].sort((a, b) => a.sourceOrder - b.sourceOrder)[0];
      sourceName = s.name;
      break;
    }
    expect(chapter, "a chapter of a usable manga source").toBeTruthy();

    const direct = await client.gql<{
      fetchChapterPages: {
        pages: string[];
        chapter: { pageCount: number; lastPageRead: number; isRead: boolean };
      };
    }>(operations.FETCH_CHAPTER_PAGES_MUTATION, { chapterId: chapter!.id });
    const routes = direct.fetchChapterPages.pages;
    expect(routes.length).toBeGreaterThan(1);
    expect(direct.fetchChapterPages.chapter.pageCount).toBe(routes.length);

    const image = async (route: string) => {
      const t = performance.now();
      const r = await fetch(client.assetUrl(route)!);
      const bytes = (await r.arrayBuffer()).byteLength;
      return { r, bytes, ms: Math.round(performance.now() - t) };
    };
    const first = await image(routes[0]);
    expect(first.r.status).toBe(200);
    expect(first.r.headers.get("content-type")).toMatch(/^image\//);
    expect(first.r.headers.get("cache-control")).toBe("max-age=86400");
    const again = await image(routes[0]);
    expect(again.bytes).toBe(first.bytes);
    // The reader's way: the token in the Authorization header, not in the URL
    expect((await client.fetchAsset(routes[0])).size).toBe(first.bytes);
    report.push(
      `${sourceName} '${chapter!.name}': ${routes.length} pages; page 1 ${first.bytes} bytes in ${first.ms} ms, cached in ${again.ms} ms`,
    );

    const count = Math.min(3, routes.length - 1);
    const p = await client.gql<{
      prefetchChapterPages: { queued: number[]; cached: number[]; pageCount: number };
    }>(operations.PREFETCH_CHAPTER_PAGES_MUTATION, { chapterId: chapter!.id, from: 1, count });
    expect(
      [...p.prefetchChapterPages.queued, ...p.prefetchChapterPages.cached].sort((a, b) => a - b),
    ).toEqual(Array.from({ length: count }, (_, i) => i + 1));
    // the prefetch runs in the background: asked again, every page is cached once it is done
    await expect
      .poll(
        async () =>
          (
            await client.gql<{ prefetchChapterPages: { cached: number[] } }>(
              operations.PREFETCH_CHAPTER_PAGES_MUTATION,
              { chapterId: chapter!.id, from: 1, count },
            )
          ).prefetchChapterPages.cached.length,
        { timeout: 60_000, interval: 1_000 },
      )
      .toBe(count);
    const prefetched = await image(routes[1]);
    expect(prefetched.r.status).toBe(200);
    report.push(`prefetched pages 2-${count + 1}; page 2 then in ${prefetched.ms} ms`);

    const cache = (
      await client.gql<{ pageCache: { files: number; bytes: string } }>(operations.PAGE_CACHE_QUERY)
    ).pageCache;
    expect(cache.files).toBeGreaterThanOrEqual(count + 1);

    const past = await fetch(client.assetUrl(routes[0].replace(/\/page\/\d+$/, "/page/9999"))!);
    expect(past.status).toBe(404);
    expect(((await past.json()) as { code: string }).code).toBe("NOT_FOUND");
    report.push(
      `cache: ${cache.files} pages, ${cache.bytes} bytes; a page past the end: 404 NOT_FOUND`,
    );

    // Reading progress: upstream's updateChapter(s), clamped to the page count, then put back.
    const before = direct.fetchChapterPages.chapter;
    type Saved = { id: number; lastPageRead: number; isRead: boolean };
    try {
      const saved = (
        await client.gql<{ updateChapter: { chapter: Saved } }>(
          operations.UPDATE_CHAPTER_MUTATION,
          {
            id: chapter!.id,
            patch: { lastPageRead: 2 },
          },
        )
      ).updateChapter.chapter;
      expect(saved.lastPageRead).toBe(2);
      const clamped = (
        await client.gql<{ updateChapter: { chapter: Saved } }>(
          operations.UPDATE_CHAPTER_MUTATION,
          {
            id: chapter!.id,
            patch: { lastPageRead: 99_999 },
          },
        )
      ).updateChapter.chapter;
      expect(clamped.lastPageRead).toBe(routes.length);
      const marked = (
        await client.gql<{ updateChapters: { chapters: Saved[] } }>(
          operations.UPDATE_CHAPTERS_MUTATION,
          { ids: [chapter!.id], patch: { isRead: true } },
        )
      ).updateChapters.chapters;
      expect(marked.map((c) => [c.id, c.isRead])).toEqual([[chapter!.id, true]]);
      report.push(
        `progress: page 3 saved, 99999 clamped to ${clamped.lastPageRead}, marked read; restored`,
      );
    } finally {
      await client.gql(operations.UPDATE_CHAPTERS_MUTATION, {
        ids: [chapter!.id],
        patch: { isRead: before.isRead, lastPageRead: before.lastPageRead },
      });
    }
    console.info(report.join("\n"));
  }, 180_000);

  // The library's categories, one list per kind: upstream's for manga, Madoyomi's for anime. Two
  // categories are made, renamed, moved, given a sort in their meta, given two stored entries of the kind (any, in
  // the library or not) and taken back out; a third, flagged for new entries, gets an entry added to the library
  // and taken out again; then all three are deleted. The kind's other categories and its entries' other categories
  // are left as they were. The database only, no site.
  it("creates, renames, moves, assigns and deletes categories of each kind", async () => {
    type Category = {
      id: number;
      order: number;
      name: string;
      isDefaultCategory: boolean;
      meta: { key: string; value: string }[];
    };
    const report: string[] = [];
    for (const kind of ["anime", "manga"] as const) {
      const anime = kind === "anime";
      const list = async (): Promise<Category[]> =>
        anime
          ? (await client.gql<{ animeCategories: Category[] }>(operations.ANIME_CATEGORIES_QUERY))
              .animeCategories
          : (
              await client.gql<{ categories: { nodes: Category[] } }>(
                operations.MANGA_CATEGORIES_QUERY,
              )
            ).categories.nodes;
      const created: number[] = [];
      const create = async (name: string, isDefault = false) => {
        const d = await client.gql<Record<string, { category: Category }>>(
          anime
            ? operations.CREATE_ANIME_CATEGORY_MUTATION
            : operations.CREATE_MANGA_CATEGORY_MUTATION,
          { name, default: isDefault },
        );
        const category = Object.values(d)[0]!.category;
        created.push(category.id);
        return category;
      };
      const before = await list();
      expect(
        before.filter((c) => c.isDefaultCategory),
        `${kind}: one Default category`,
      ).toHaveLength(1);
      const tag = `live-${Date.now().toString(36)}`;
      try {
        const a = await create(`${tag} A`);
        const b = await create(`${tag} B`);
        await client.gql(
          anime
            ? operations.UPDATE_ANIME_CATEGORY_MUTATION
            : operations.UPDATE_MANGA_CATEGORY_MUTATION,
          { id: a.id, patch: { name: `${tag} A2` } },
        );
        await client.gql(
          anime
            ? operations.UPDATE_ANIME_CATEGORY_ORDER_MUTATION
            : operations.UPDATE_MANGA_CATEGORY_ORDER_MUTATION,
          { id: b.id, position: 1 },
        );
        await client.gql(
          anime
            ? operations.SET_ANIME_CATEGORY_META_MUTATION
            : operations.SET_MANGA_CATEGORY_META_MUTATION,
          { categoryId: a.id, key: "madoyomi.library.sort", value: "title:asc" },
        );
        const after = await list();
        const others = after.filter((c) => !c.isDefaultCategory).sort((x, y) => x.order - y.order);
        expect(others[0]!.id, `${kind}: moved to the first position`).toBe(b.id);
        const renamed = after.find((c) => c.id === a.id)!;
        expect(renamed.name).toBe(`${tag} A2`);
        expect(renamed.meta).toContainEqual({ key: "madoyomi.library.sort", value: "title:asc" });

        // two stored entries of the kind
        const stored = anime
          ? (
              await client.gql<{ animes: { nodes: { id: number }[] } }>(
                "{ animes(first: 2) { nodes { id } } }",
              )
            ).animes.nodes
          : (
              await client.gql<{ mangas: { nodes: { id: number }[] } }>(
                "{ mangas(first: 2) { nodes { id } } }",
              )
            ).mangas.nodes;
        const ids = stored.map((e) => e.id);
        const categoriesOf = async (id: number) =>
          anime
            ? (
                await client.gql<{ anime: { categories: { id: number }[] } }>(
                  `{ anime(id: ${id}) { categories { id } } }`,
                )
              ).anime.categories.map((c) => c.id)
            : (
                await client.gql<{ manga: { categories: { nodes: { id: number }[] } } }>(
                  `{ manga(id: ${id}) { categories { nodes { id } } } }`,
                )
              ).manga.categories.nodes.map((c) => c.id);
        const assign = anime
          ? operations.UPDATE_ANIMES_CATEGORIES_MUTATION
          : operations.UPDATE_MANGAS_CATEGORIES_MUTATION;
        if (ids.length) {
          await client.gql(assign, { ids, patch: { addToCategories: [a.id, b.id] } });
          for (const id of ids)
            expect(await categoriesOf(id)).toEqual(expect.arrayContaining([a.id, b.id]));
          await client.gql(assign, { ids, patch: { removeFromCategories: [b.id] } });
          for (const id of ids) {
            const now = await categoriesOf(id);
            expect(now).toContain(a.id);
            expect(now).not.toContain(b.id);
          }
        }

        // an entry added to the library goes into the categories flagged for new entries (upstream's GraphQL didn't
        // do it for manga; Madoyomi's MangaNewEntryCategories does). One out of the library and in no category is
        // added and taken out again, so it ends as it was but for its date added.
        const flagged = await create(`${tag} New`, true);
        const outside = anime
          ? (
              await client.gql<{
                animes: { nodes: { id: number; categories: { id: number }[] }[] };
              }>(
                "{ animes(condition: { inLibrary: false }, first: 50) { nodes { id categories { id } } } }",
              )
            ).animes.nodes.filter((e) => e.categories.length === 0)
          : (
              await client.gql<{
                mangas: { nodes: { id: number; categories: { nodes: { id: number }[] } }[] };
              }>(
                "{ mangas(condition: { inLibrary: false }, first: 50) { nodes { id categories { nodes { id } } } } }",
              )
            ).mangas.nodes.filter((e) => e.categories.nodes.length === 0);
        const added = outside[0]?.id;
        if (added !== undefined) {
          const setInLibrary = (inLibrary: boolean) =>
            client.gql(
              anime ? operations.UPDATE_ANIME_MUTATION : operations.UPDATE_MANGA_MUTATION,
              {
                id: added,
                inLibrary,
              },
            );
          try {
            await setInLibrary(true);
            expect(
              await categoriesOf(added),
              `${kind}: a new entry is in the flagged category`,
            ).toContain(flagged.id);
          } finally {
            await setInLibrary(false);
            await client.gql(assign, { ids: [added], patch: { clearCategories: true } });
          }
          expect(await categoriesOf(added)).toEqual([]);
        }

        for (const id of [a.id, b.id, flagged.id]) {
          await client.gql(
            anime
              ? operations.DELETE_ANIME_CATEGORY_MUTATION
              : operations.DELETE_MANGA_CATEGORY_MUTATION,
            { id },
          );
        }
        created.length = 0;
        const end = await list();
        expect(end.map((c) => c.id).sort()).toEqual(before.map((c) => c.id).sort());
        for (const id of ids) expect(await categoriesOf(id)).not.toContain(a.id);
        report.push(
          `${kind}: ${before.length} categories before and after, ${ids.length} entries assigned and back, ` +
            (added === undefined
              ? "no entry out of the library to add"
              : `entry ${added} added into the flagged category and back`),
        );
      } finally {
        for (const id of created) {
          await client
            .gql(
              anime
                ? operations.DELETE_ANIME_CATEGORY_MUTATION
                : operations.DELETE_MANGA_CATEGORY_MUTATION,
              { id },
            )
            .catch(() => undefined);
        }
      }
    }
    console.info(report.join("\n"));
  }, 60_000);

  // History and the library counts, for each kind: a stored episode or chapter (any, the database
  // only) gets its own position saved again through updateEpisode/updateChapter, which stamps its history; the
  // history's first item is then its entry with it, the library's lists carry the counts, and deleting the entry's
  // history takes it out of the list and leaves the marks and positions as they were. The entry's history is gone
  // afterwards (the data dir's), the rest of the history is left alone: clearAll isn't run here (server tests).
  it("records history from saved progress, lists it and deletes it, with the library's counts", async (ctx) => {
    const report: string[] = [];
    type Ep = { id: number; animeId: number; lastSecondSeen: string; isWatched: boolean };
    type Ch = { id: number; mangaId: number; lastPageRead: number; isRead: boolean };
    type Ref = { id: number };
    type HistoryNode = {
      anime?: Ref;
      manga?: Ref;
      episode?: Ref;
      chapter?: Ref;
      lastSeenAt?: string;
      lastReadAt?: string;
    };
    const episode = (
      await client.gql<{ episodes: { nodes: Ep[] } }>(
        "{ episodes(first: 1) { nodes { id animeId lastSecondSeen isWatched } } }",
      )
    ).episodes.nodes[0];
    const chapter = (
      await client.gql<{ chapters: { nodes: Ch[] } }>(
        "{ chapters(first: 1) { nodes { id mangaId lastPageRead isRead } } }",
      )
    ).chapters.nodes[0];
    if (!episode && !chapter) return ctx.skip();

    for (const kind of ["anime", "manga"] as const) {
      const target = kind === "anime" ? episode : chapter;
      if (!target) {
        report.push(`${kind}: nothing stored, skipped`);
        continue;
      }
      const entryId = kind === "anime" ? episode!.animeId : chapter!.mangaId;
      if (kind === "anime") {
        await client.gql(operations.UPDATE_EPISODES_MUTATION, {
          ids: [episode!.id],
          patch: { lastSecondSeen: episode!.lastSecondSeen },
        });
      } else {
        await client.gql(operations.UPDATE_CHAPTER_MUTATION, {
          id: chapter!.id,
          patch: { lastPageRead: chapter!.lastPageRead },
        });
      }
      const listed = await client
        .gql<Record<string, { items: HistoryNode[] }>>(
          kind === "anime" ? operations.ANIME_HISTORY_QUERY : operations.MANGA_HISTORY_QUERY,
          { limit: 50, offset: 0 },
        )
        .then((d) => d[kind === "anime" ? "animeHistory" : "mangaHistory"]!.items);
      const first = listed[0]!;
      expect((kind === "anime" ? first.anime : first.manga)!.id).toBe(entryId);
      expect((kind === "anime" ? first.episode : first.chapter)!.id).toBe(target.id);
      const at = Number(kind === "anime" ? first.lastSeenAt : first.lastReadAt);
      expect(Math.abs(at - Date.now() / 1000)).toBeLessThan(120);

      const library = await client.gql<Record<string, { nodes: Record<string, unknown>[] }>>(
        kind === "anime" ? operations.LIBRARY_ANIME_QUERY : operations.LIBRARY_MANGA_QUERY,
      );
      const nodes = library[kind === "anime" ? "animes" : "mangas"]!.nodes;
      const counted = nodes.filter(
        (n) => typeof (kind === "anime" ? n.unwatchedCount : n.unreadCount) === "number",
      ).length;
      expect(counted).toBe(nodes.length);

      const removed = (
        await client.gql<Record<string, { removed: number }>>(
          kind === "anime"
            ? operations.DELETE_ANIME_HISTORY_MUTATION
            : operations.DELETE_MANGA_HISTORY_MUTATION,
          { ids: [entryId] },
        )
      )[kind === "anime" ? "deleteAnimeHistory" : "deleteMangaHistory"]!.removed;
      expect(removed).toBeGreaterThanOrEqual(1);
      const after = await client.gql<Record<string, { items: Record<string, { id: number }>[] }>>(
        kind === "anime" ? operations.ANIME_HISTORY_QUERY : operations.MANGA_HISTORY_QUERY,
        { limit: 500, offset: 0 },
      );
      const ids = after[kind === "anime" ? "animeHistory" : "mangaHistory"]!.items.map(
        (i) => i[kind]!.id,
      );
      expect(ids).not.toContain(entryId);

      const marks =
        kind === "anime"
          ? (
              await client.gql<{ episodes: { nodes: Ep[] } }>(
                `{ episodes(condition: { id: ${episode!.id} }) { nodes { id animeId lastSecondSeen isWatched } } }`,
              )
            ).episodes.nodes[0]!
          : (
              await client.gql<{ chapters: { nodes: Ch[] } }>(
                `{ chapters(condition: { id: ${chapter!.id} }) { nodes { id mangaId lastPageRead isRead } } }`,
              )
            ).chapters.nodes[0]!;
      expect(marks).toEqual(target);
      report.push(
        `${kind}: entry ${entryId} first in history (${listed.length} shown), ${nodes.length} library entries counted, deleted (${removed} rows), marks kept`,
      );
    }
    console.info(report.join("\n"));
  }, 60_000);

  it("checks one category of each kind for new items, follows it over the WebSocket, and reads the Updates and the marks", async (ctx) => {
    const report: string[] = [];
    type Check = {
      running: boolean;
      startedAt: string;
      total: number;
      done: number;
      found: { entry: { id: number }; newCount: number }[];
      failures: { entry: { id: number }; error: string }[];
    };
    // the settings round-trip unchanged (the schedule isn't touched here)
    const settings = (
      await client.gql<{ libraryUpdateSettings: Record<string, unknown> }>(
        operations.LIBRARY_UPDATE_SETTINGS_QUERY,
      )
    ).libraryUpdateSettings;
    const same = await client.gql<{
      setLibraryUpdateSettings: { settings: Record<string, unknown> };
    }>(operations.SET_LIBRARY_UPDATE_SETTINGS_MUTATION, { notify: settings.notify });
    expect(same.setLibraryUpdateSettings.settings).toEqual(settings);

    const episode = (
      await client.gql<{ episodes: { nodes: { animeId: number }[] } }>(
        "{ episodes(first: 1) { nodes { animeId } } }",
      )
    ).episodes.nodes[0];
    const chapter = (
      await client.gql<{ chapters: { nodes: { mangaId: number }[] } }>(
        "{ chapters(first: 1) { nodes { mangaId } } }",
      )
    ).chapters.nodes[0];
    if (!episode && !chapter) return ctx.skip();

    const events: Check[] = [];
    let onConnected!: () => void;
    const connected = new Promise<void>((resolve) => (onConnected = resolve));
    const ws = createSubscriptionClient({ onConnected: () => onConnected() });
    try {
      ws.subscribe<{ libraryUpdates: Check }>(
        operations.LIBRARY_UPDATES_SUBSCRIPTION,
        {},
        { next: (d) => events.push(d.libraryUpdates) },
      );
      ws.setEndpoint(client.subscriptionUrl());
      await connected;
      await expect.poll(() => events.length, { timeout: 10_000 }).toBeGreaterThan(0);
      const idle = (await client.gql<{ libraryCheck: Check }>(operations.LIBRARY_CHECK_QUERY))
        .libraryCheck;
      if (idle.running) {
        await client.gql(operations.STOP_LIBRARY_UPDATE_MUTATION);
      }

      for (const kind of ["anime", "manga"] as const) {
        const entryId = kind === "anime" ? episode?.animeId : chapter?.mangaId;
        if (entryId === undefined) {
          report.push(`${kind}: nothing stored, skipped`);
          continue;
        }
        const anime = kind === "anime";
        const wasInLibrary = (
          await client.gql<Record<string, { inLibrary: boolean }>>(
            `{ ${kind}(id: ${entryId}) { inLibrary } }`,
          )
        )[kind]!.inLibrary;
        if (!wasInLibrary) {
          await client.gql(
            anime ? operations.UPDATE_ANIME_MUTATION : operations.UPDATE_MANGA_MUTATION,
            {
              id: entryId,
              inLibrary: true,
            },
          );
        }
        const category = (
          await client.gql<Record<string, { category: { id: number } }>>(
            anime
              ? operations.CREATE_ANIME_CATEGORY_MUTATION
              : operations.CREATE_MANGA_CATEGORY_MUTATION,
            { name: `Live check ${Date.now()}` },
          )
        )[anime ? "createAnimeCategory" : "createCategory"]!.category.id;
        try {
          await client.gql(
            anime
              ? operations.UPDATE_ANIMES_CATEGORIES_MUTATION
              : operations.UPDATE_MANGAS_CATEGORIES_MUTATION,
            { ids: [entryId], patch: { addToCategories: [category] } },
          );
          const from = events.length;
          const started = (
            await client.gql<{ startLibraryUpdate: { libraryCheck: Check } }>(
              operations.START_LIBRARY_UPDATE_MUTATION,
              { kind: anime ? "ANIME" : "MANGA", categoryId: category },
            )
          ).startLibraryUpdate.libraryCheck;
          expect(started.total).toBe(1);
          await expect
            .poll(() => events.slice(from).some((e) => !e.running && e.done === 1), {
              timeout: 90_000,
            })
            .toBe(true);
          const end = events.slice(from).find((e) => !e.running && e.done === 1)!;
          expect(events.slice(from).some((e) => e.running)).toBe(true);

          const feed = await client.gql<Record<string, { items: unknown[] }>>(
            anime ? operations.ANIME_UPDATES_QUERY : operations.MANGA_UPDATES_QUERY,
            { limit: 5, offset: 0 },
          );
          const marks = (
            await client.gql<{ updateMarks: { entryId: number; newCount: number }[] }>(
              operations.UPDATE_MARKS_QUERY,
              { kind: anime ? "ANIME" : "MANGA" },
            )
          ).updateMarks;
          const found = end.found.find((f) => f.entry.id === entryId)?.newCount ?? 0;
          if (found > 0)
            expect(marks.find((m) => m.entryId === entryId)?.newCount).toBeGreaterThanOrEqual(
              found,
            );
          await client.gql(operations.CLEAR_UPDATE_MARKS_MUTATION, {
            kind: anime ? "ANIME" : "MANGA",
            entryIds: [entryId],
          });
          const failure = end.failures.find((f) => f.entry.id === entryId)?.error;
          report.push(
            `${kind}: entry ${entryId} checked, ${found} new, ${feed[anime ? "animeUpdates" : "mangaUpdates"]!.items.length} in the feed` +
              (failure ? `, the source failed: ${failure}` : ""),
          );
        } finally {
          await client.gql(
            anime
              ? operations.DELETE_ANIME_CATEGORY_MUTATION
              : operations.DELETE_MANGA_CATEGORY_MUTATION,
            { id: category },
          );
          if (!wasInLibrary) {
            await client.gql(
              anime ? operations.UPDATE_ANIME_MUTATION : operations.UPDATE_MANGA_MUTATION,
              {
                id: entryId,
                inLibrary: false,
              },
            );
          }
        }
      }
    } finally {
      ws.dispose();
    }
    console.log(report.join("\n"));
  }, 240_000);

  it("downloads a chapter as a CBZ over the queue, follows it over the WebSocket, reads it and deletes it", async (ctx) => {
    type Item = {
      id: number;
      itemId: number;
      state: string;
      progressDone: number;
      progressTotal: number;
    };
    type Queue = { items: Item[]; mangaDone: number; lastFinishedAt: string };
    const report: string[] = [];

    // the settings round-trip unchanged
    const settings = (
      await client.gql<{ downloadSettings: Record<string, unknown> }>(
        operations.DOWNLOAD_SETTINGS_QUERY,
      )
    ).downloadSettings;
    const same = await client.gql<{ setDownloadSettings: { settings: Record<string, unknown> } }>(
      operations.SET_DOWNLOAD_SETTINGS_MUTATION,
      { autoDownload: settings.autoDownload },
    );
    expect(same.setDownloadSettings.settings).toEqual(settings);
    expect(String(settings.path)).toMatch(/downloads$/);

    const list = (
      await client.gql<{ sources: { nodes: SourceBase[] } }>(operations.MANGA_SOURCES_QUERY)
    ).sources.nodes;
    const usable = list
      .filter((s) => s.id !== "0" && s.extension.isTrusted && s.extension.isLoaded)
      .sort((a, b) => Number(b.name === "MangaPill") - Number(a.name === "MangaPill"));
    if (usable.length === 0) return ctx.skip();
    let chapters: { id: number; name: string; sourceOrder: number }[] = [];
    let mangaId = 0;
    let sourceName = "";
    for (const s of usable.slice(0, 5)) {
      const input = { source: s.id, type: "POPULAR", page: 1, query: null, filters: null };
      const mangas = (
        await client.gql<{ fetchSourceManga: { mangas: { id: number }[] } }>(
          operations.BROWSE_MANGA_MUTATION,
          { input },
        )
      ).fetchSourceManga.mangas;
      if (mangas.length === 0) continue;
      const found = (
        await client.gql<{
          fetchChapters: { chapters: { id: number; name: string; sourceOrder: number }[] };
        }>(operations.FETCH_CHAPTERS_MUTATION, { mangaId: mangas[0].id })
      ).fetchChapters.chapters;
      if (found.length < 2) continue;
      chapters = [...found].sort((a, b) => a.sourceOrder - b.sourceOrder).slice(0, 2);
      mangaId = mangas[0].id;
      sourceName = s.name;
      break;
    }
    if (chapters.length < 2) return ctx.skip();
    const [first, second] = chapters as [(typeof chapters)[0], (typeof chapters)[0]];
    // a download left from an earlier run goes first
    await client.gql(operations.DELETE_DOWNLOADS_MUTATION, {
      kind: "MANGA",
      itemIds: [first.id, second.id],
    });

    const events: Queue[] = [];
    let onConnected!: () => void;
    const connected = new Promise<void>((resolve) => (onConnected = resolve));
    const ws = createSubscriptionClient({ onConnected: () => onConnected() });
    try {
      ws.subscribe<{ downloadsChanged: Queue }>(
        operations.DOWNLOADS_CHANGED_SUBSCRIPTION,
        {},
        { next: (d) => events.push(d.downloadsChanged) },
      );
      ws.setEndpoint(client.subscriptionUrl());
      await connected;
      await expect.poll(() => events.length, { timeout: 10_000 }).toBeGreaterThan(0);
      const doneBefore = events[events.length - 1]!.mangaDone;

      const queued = (
        await client.gql<{ enqueueDownloads: { queued: number; downloadQueue: Queue } }>(
          operations.ENQUEUE_DOWNLOADS_MUTATION,
          { kind: "MANGA", itemIds: [first.id, second.id] },
        )
      ).enqueueDownloads;
      expect(queued.queued).toBe(2);
      const secondItem = queued.downloadQueue.items.find((i) => i.itemId === second.id)!;
      expect(secondItem).toBeTruthy();

      // the second waits behind the first (one per source): pause it, move it, resume it, cancel it
      const paused = (
        await client.gql<{ pauseDownloads: { changed: number; downloadQueue: Queue } }>(
          operations.PAUSE_DOWNLOADS_MUTATION,
          { ids: [secondItem.id] },
        )
      ).pauseDownloads;
      expect(paused.changed).toBe(1);
      expect(paused.downloadQueue.items.find((i) => i.id === secondItem.id)?.state).toBe("PAUSED");
      const moved = (
        await client.gql<{ reorderDownload: { downloadQueue: Queue } }>(
          operations.REORDER_DOWNLOAD_MUTATION,
          { id: secondItem.id, to: 0 },
        )
      ).reorderDownload.downloadQueue;
      expect(
        moved.items.filter((i) => i.itemId === first.id || i.itemId === second.id)[0]?.id,
      ).toBe(secondItem.id);
      await client.gql(operations.RESUME_DOWNLOADS_MUTATION, { ids: [secondItem.id] });
      const cancelled = (
        await client.gql<{ cancelDownloads: { changed: number; downloadQueue: Queue } }>(
          operations.CANCEL_DOWNLOADS_MUTATION,
          { ids: [secondItem.id] },
        )
      ).cancelDownloads;
      expect(cancelled.changed).toBe(1);
      expect(cancelled.downloadQueue.items.some((i) => i.id === secondItem.id)).toBe(false);
      await client.gql(operations.RETRY_DOWNLOADS_MUTATION, { kind: "MANGA", ids: [] });

      const t = performance.now();
      await expect
        .poll(
          () =>
            events.some(
              (e) => e.mangaDone > doneBefore && !e.items.some((i) => i.itemId === first.id),
            ),
          {
            timeout: 180_000,
            interval: 500,
          },
        )
        .toBe(true);
      const seconds = ((performance.now() - t) / 1000).toFixed(1);
      expect(
        events.some((e) => e.items.some((i) => i.itemId === first.id && i.state === "DOWNLOADING")),
      ).toBe(true);

      const chapter = (
        await client.gql<{ chapter: { isDownloaded: boolean; pageCount: number } }>(
          `{ chapter(id: ${first.id}) { isDownloaded pageCount } }`,
        )
      ).chapter;
      expect(chapter.isDownloaded).toBe(true);
      const completed = (
        await client.gql<{
          completedDownloads: { items: { itemId: number; bytes: string; progressDone: number }[] };
        }>(operations.COMPLETED_DOWNLOADS_QUERY, { kind: "MANGA", limit: 10, offset: 0 })
      ).completedDownloads.items.find((i) => i.itemId === first.id);
      expect(Number(completed?.bytes)).toBeGreaterThan(0);
      expect(completed?.progressDone).toBe(chapter.pageCount);

      // the reader's way: its pages come from the CBZ
      const pages = (
        await client.gql<{ fetchChapterPages: { pages: string[] } }>(
          operations.FETCH_CHAPTER_PAGES_MUTATION,
          { chapterId: first.id },
        )
      ).fetchChapterPages.pages;
      expect(pages.length).toBe(chapter.pageCount);
      const page = await fetch(client.assetUrl(pages[pages.length - 1]!)!);
      expect(page.status).toBe(200);
      expect(page.headers.get("content-type")).toMatch(/^image\//);
      report.push(
        `${sourceName} manga ${mangaId} '${first.name}': ${chapter.pageCount} pages, ${completed?.bytes} bytes as a CBZ in ${seconds} s`,
      );

      const deleted = (
        await client.gql<{ deleteDownloads: { deleted: number } }>(
          operations.DELETE_DOWNLOADS_MUTATION,
          { kind: "MANGA", itemIds: [first.id] },
        )
      ).deleteDownloads;
      expect(deleted.deleted).toBe(1);
      expect(
        (
          await client.gql<{ chapter: { isDownloaded: boolean } }>(
            `{ chapter(id: ${first.id}) { isDownloaded } }`,
          )
        ).chapter.isDownloaded,
      ).toBe(false);
      await client.gql(operations.CLEAR_COMPLETED_DOWNLOADS_MUTATION, { kind: "MANGA" });
    } finally {
      ws.dispose();
    }
    console.log(report.join("\n"));
  }, 300_000);

  // An episode of KickAssAnime (HLS, ffmpeg) and of AnimeGG (a direct file) downloaded through the
  // queue at the lowest preferred quality (the player settings', put back after), followed over the WebSocket, marked
  // downloaded on the episode and the anime, then deleted. The tools' check first.
  it("downloads an HLS and a direct episode over the queue, follows them over the WebSocket and deletes them", async (ctx) => {
    type Item = { id: number; itemId: number; state: string; error: string | null };
    type Queue = { items: Item[]; animeDone: number };
    const report: string[] = [];

    const tools = (
      await client.gql<{
        downloadTools: { tool: string; ok: boolean; path: string | null; message: string | null }[];
      }>(operations.DOWNLOAD_TOOLS_QUERY, {})
    ).downloadTools;
    expect(tools.map((t) => t.tool)).toEqual(["FFMPEG", "YT_DLP"]);
    report.push(...tools.map((t) => `${t.tool}: ${t.ok ? t.path : t.message}`));

    const sources = (
      await client.gql<{ animeSources: { nodes: SourceBase[] } }>(operations.ANIME_SOURCES_QUERY)
    ).animeSources.nodes.filter((s) => s.extension.isTrusted && s.extension.isLoaded);
    const wanted = ["KickAssAnime", "AnimeGG"]
      .map((name) => sources.find((s) => s.name === name))
      .filter((s): s is SourceBase => s !== undefined);
    if (wanted.length === 0) return ctx.skip();

    const playerBefore = (
      await client.gql<{ playerSettings: { preferredQuality: string } }>(
        operations.PLAYER_SETTINGS_QUERY,
      )
    ).playerSettings;
    await client.gql(operations.SET_PLAYER_SETTINGS_MUTATION, {
      patch: { preferredQuality: "P360" },
    });

    const events: Queue[] = [];
    let onConnected!: () => void;
    const connected = new Promise<void>((resolve) => (onConnected = resolve));
    const ws = createSubscriptionClient({ onConnected: () => onConnected() });
    try {
      ws.subscribe<{ downloadsChanged: Queue }>(
        operations.DOWNLOADS_CHANGED_SUBSCRIPTION,
        {},
        { next: (d) => events.push(d.downloadsChanged) },
      );
      ws.setEndpoint(client.subscriptionUrl());
      await connected;
      await expect.poll(() => events.length, { timeout: 10_000 }).toBeGreaterThan(0);

      for (const source of wanted) {
        const input = { source: source.id, type: "POPULAR", page: 1, query: null, filters: null };
        const animes = (
          await client.gql<{ fetchSourceAnime: { animes: { id: number }[] } }>(
            operations.BROWSE_ANIME_MUTATION,
            { input },
          )
        ).fetchSourceAnime.animes;
        let animeId = 0;
        let episode: { id: number; name: string } | null = null;
        for (const a of animes.slice(0, 3)) {
          const { data } = await client.gqlResult<{
            fetchAnimeAndEpisodes: {
              episodes: { id: number; name: string; sourceOrder: number }[];
            };
          }>(operations.FETCH_ANIME_AND_EPISODES_MUTATION, { id: a.id });
          const list = [...(data?.fetchAnimeAndEpisodes.episodes ?? [])].sort(
            (x, y) => x.sourceOrder - y.sourceOrder,
          );
          if (list.length > 0) {
            animeId = a.id;
            episode = list[0]!;
            break;
          }
        }
        if (!episode) {
          report.push(`${source.name}: no Popular entry with episodes`);
          continue;
        }
        // a download left from an earlier run goes first
        await client.gql(operations.DELETE_DOWNLOADS_MUTATION, {
          kind: "ANIME",
          itemIds: [episode.id],
        });
        const doneBefore = events[events.length - 1]!.animeDone;
        const queued = (
          await client.gql<{ enqueueDownloads: { queued: number } }>(
            operations.ENQUEUE_DOWNLOADS_MUTATION,
            { kind: "ANIME", itemIds: [episode.id] },
          )
        ).enqueueDownloads;
        expect(queued.queued).toBe(1);
        const t = performance.now();
        const id = episode.id;
        await expect
          .poll(
            () => {
              const last = events[events.length - 1]!;
              const failed = last.items.find((i) => i.itemId === id && i.state === "FAILED");
              if (failed) return `FAILED: ${failed.error}`;
              return last.animeDone > doneBefore && !last.items.some((i) => i.itemId === id);
            },
            { timeout: 900_000, interval: 1000 },
          )
          .toBe(true);
        const seconds = ((performance.now() - t) / 1000).toFixed(1);
        expect(
          events.some((e) => e.items.some((i) => i.itemId === id && i.state === "DOWNLOADING")),
        ).toBe(true);

        const done = (
          await client.gql<{
            completedDownloads: {
              items: {
                itemId: number;
                bytes: string;
                progressUnit: string;
                progressTotal: number;
              }[];
            };
          }>(operations.COMPLETED_DOWNLOADS_QUERY, { kind: "ANIME", limit: 10, offset: 0 })
        ).completedDownloads.items.find((i) => i.itemId === id)!;
        expect(Number(done.bytes)).toBeGreaterThan(100_000);
        const marks = (
          await client.gql<{
            anime: {
              downloadCount: number;
              episodes: { nodes: { id: number; downloaded: boolean }[] };
            };
          }>(`{ anime(id: ${animeId}) { downloadCount episodes { nodes { id downloaded } } } }`)
        ).anime;
        expect(marks.downloadCount).toBeGreaterThanOrEqual(1);
        expect(marks.episodes.nodes.find((n) => n.id === id)?.downloaded).toBe(true);
        const how = { BYTES: "a direct file", SECONDS: "ffmpeg", SEGMENTS: "yt-dlp" }[
          done.progressUnit
        ];
        report.push(
          `${source.name} anime ${animeId} '${episode.name}': ${done.bytes} bytes through ${how} in ${seconds} s` +
            (done.progressUnit === "SECONDS" ? ` (${done.progressTotal} s of video)` : ""),
        );

        const deleted = (
          await client.gql<{ deleteDownloads: { deleted: number } }>(
            operations.DELETE_DOWNLOADS_MUTATION,
            { kind: "ANIME", itemIds: [id] },
          )
        ).deleteDownloads;
        expect(deleted.deleted).toBe(1);
        const after = (
          await client.gql<{
            anime: { episodes: { nodes: { id: number; downloaded: boolean }[] } };
          }>(`{ anime(id: ${animeId}) { episodes { nodes { id downloaded } } } }`)
        ).anime;
        expect(after.episodes.nodes.find((n) => n.id === id)?.downloaded).toBe(false);
      }
    } finally {
      ws.dispose();
      await client.gql(operations.SET_PLAYER_SETTINGS_MUTATION, {
        patch: { preferredQuality: playerBefore.preferredQuality },
      });
      await client.gql(operations.CLEAR_COMPLETED_DOWNLOADS_MUTATION, { kind: "ANIME" });
    }
    console.log(report.join("\n"));
  }, 1_900_000);

  it("backs up, sends the file back as a picked one, restores it with merge over the WebSocket, and loses nothing", async () => {
    type File = { name: string; size: string; automatic: boolean; format: string };
    type Status = { state: string; step: string | null; problems: string[]; finishedAt: string };
    const COUNTS = [
      "anime",
      "seasons",
      "episodes",
      "watchedEpisodes",
      "animeHistory",
      "animeCategories",
      "manga",
      "chapters",
      "readChapters",
      "mangaHistory",
      "mangaCategories",
    ] as const;
    type Report = Record<(typeof COUNTS)[number], number> & {
      format: string;
      repos: { added: boolean }[];
      certificates: { trusted: boolean }[];
      extensions: { installed: boolean }[];
      settingsFiles: string[];
      missingSources: unknown[];
    };
    const report: string[] = [];
    const made: string[] = [];
    const backup = async () => {
      const f = (
        await client.gql<{ createMadoyomiBackup: { backup: File } }>(
          operations.CREATE_MADOYOMI_BACKUP_MUTATION,
        )
      ).createMadoyomiBackup.backup;
      made.push(f.name);
      expect(f.name).toMatch(/^Madoyomi_.*\.madoyomi-backup$/);
      expect(f.automatic).toBe(false);
      return f;
    };
    const validate = async (name: string) =>
      (
        await client.gql<{ validateMadoyomiBackup: Report }>(
          operations.VALIDATE_MADOYOMI_BACKUP_QUERY,
          { name },
        )
      ).validateMadoyomiBackup;
    const counts = (r: Report) => Object.fromEntries(COUNTS.map((k) => [k, r[k]]));

    // the schedule round-trips unchanged
    const settings = (
      await client.gql<{ madoyomiBackupSettings: Record<string, unknown> }>(
        operations.MADOYOMI_BACKUP_SETTINGS_QUERY,
      )
    ).madoyomiBackupSettings;
    expect(String(settings.folder)).toMatch(/backups$/);
    const same = await client.gql<{
      setMadoyomiBackupSettings: { settings: Record<string, unknown> };
    }>(operations.SET_MADOYOMI_BACKUP_SETTINGS_MUTATION, {
      intervalHours: settings.intervalHours,
      keep: settings.keep,
    });
    expect(same.setMadoyomiBackupSettings.settings).toEqual(settings);

    const ws = createSubscriptionClient({});
    try {
      const first = await backup();
      const listed = (
        await client.gql<{ madoyomiBackups: File[] }>(operations.MADOYOMI_BACKUPS_QUERY)
      ).madoyomiBackups;
      expect(listed.map((f) => f.name)).toContain(first.name);
      const before = await validate(first.name);
      expect(before.format).toBe("MADOYOMI");
      expect(before.repos.every((r) => r.added)).toBe(true);
      expect(before.extensions.every((e) => e.installed)).toBe(true);
      expect(before.settingsFiles.length).toBeGreaterThan(0);
      report.push(`backup ${first.name}: ${first.size} bytes, ${JSON.stringify(counts(before))}`);

      // the bytes over REST, sent back as a file the user picked; something else is refused
      const bytes = await client.fetchAsset(
        `/api/v1/madoyomi/backups/${encodeURIComponent(first.name)}`,
        { reload: true },
      );
      expect(bytes.size).toBe(Number(first.size));
      const picked = `live-${Date.now()}.madoyomi-backup`;
      const kept = JSON.parse(
        await (
          await client.fetchAsset(`/api/v1/madoyomi/backups?name=${encodeURIComponent(picked)}`, {
            method: "POST",
            body: bytes,
          })
        ).text(),
      ) as { name: string };
      expect(kept.name).toBe(picked);
      made.push(kept.name);
      const refused = await client
        .fetchAsset("/api/v1/madoyomi/backups?name=notes.madoyomi-backup", {
          method: "POST",
          body: new Blob(["not a backup"]),
        })
        .then(
          () => null,
          (e: unknown) => e,
        );
      expect(refused).toBeInstanceOf(ApiError);
      expect((refused as ApiError).code).toBe("BAD_REQUEST");

      // a merge of the backup over the same data, followed over the WebSocket
      const statuses: Status[] = [];
      let onConnected!: () => void;
      const connected = new Promise<void>((resolve) => (onConnected = resolve));
      ws.subscribe<{ madoyomiRestoreStatusChanged: Status }>(
        operations.MADOYOMI_RESTORE_STATUS_SUBSCRIPTION,
        {},
        {
          next: (d) => {
            statuses.push(d.madoyomiRestoreStatusChanged);
            onConnected();
          },
        },
      );
      ws.setEndpoint(client.subscriptionUrl());
      await connected;
      const started = Date.now();
      const status = (
        await client.gql<{ restoreMadoyomiBackup: { status: Status } }>(
          operations.RESTORE_MADOYOMI_BACKUP_MUTATION,
          { name: kept.name, mode: "MERGE", repos: [], certificates: [], extensions: [] },
        )
      ).restoreMadoyomiBackup.status;
      expect(status.state).toBe("RUNNING");
      await expect
        .poll(() => statuses[statuses.length - 1]?.state, { timeout: 300_000, interval: 500 })
        .toBe("SUCCESS");
      expect(statuses[statuses.length - 1]!.problems).toEqual([]);
      const steps = [...new Set(statuses.map((s) => s.step).filter(Boolean))];
      report.push(`restore (merge) in ${Date.now() - started} ms, steps ${steps.join(", ")}`);
      expect(steps).toContain("MANGA");

      const after = await validate((await backup()).name);
      expect(counts(after)).toEqual(counts(before));
      expect(after.repos.length).toBe(before.repos.length);
      expect(after.extensions.length).toBe(before.extensions.length);
      expect(after.settingsFiles).toEqual(before.settingsFiles);
    } finally {
      ws.dispose();
      for (const name of made) {
        await client
          .gql(operations.DELETE_MADOYOMI_BACKUP_MUTATION, { name })
          .catch(() => undefined);
      }
    }
    console.log(report.join("\n"));
  }, 600_000);

  // What Export logs gets from the backend, and the downloads folder of one's choice.
  it("reads the backend's diagnostics without the token, and the library only when asked", async () => {
    const plain = (
      await client.gql<{ diagnostics: string }>(operations.DIAGNOSTICS_QUERY, {
        includeLibrary: false,
      })
    ).diagnostics;
    const report = JSON.parse(plain) as {
      backend: { version: string };
      repos: { indexUrl: string; kind: string }[];
      extensions: { pkgName: string; kind: string }[];
      settings: Record<string, unknown> & { "server.conf": Record<string, unknown> };
      library: unknown;
    };
    expect(report.backend.version).toMatch(/^v\d+\.\d+\.\d+/);
    expect(report.repos.length).toBeGreaterThan(0);
    expect(report.extensions.length).toBeGreaterThan(0);
    expect(report.settings["server.conf"].authPassword).toBe("[REDACTED]");
    expect(report.settings["server.conf"].socksProxyPassword).toBe("[REDACTED]");
    expect(typeof report.library).toBe("string");
    expect(plain).not.toContain(token!);

    const withLibrary = (
      await client.gql<{ diagnostics: string }>(operations.DIAGNOSTICS_QUERY, {
        includeLibrary: true,
      })
    ).diagnostics;
    const library = (JSON.parse(withLibrary) as { library: { manga: unknown[]; anime: unknown[] } })
      .library;
    expect(Array.isArray(library.manga)).toBe(true);
    expect(Array.isArray(library.anime)).toBe(true);
    expect(withLibrary).not.toContain(token!);
  });

  it("moves the downloads folder to an empty folder and back, refusing a folder that isn't empty", async () => {
    type Folder = {
      path: string;
      defaultPath: string;
      isDefault: boolean;
      reachable: boolean;
      change: { state: string; mode: string; filesTotal: number; message: string | null } | null;
    };
    const read = async () =>
      (await client.gql<{ downloadsFolder: Folder }>(operations.DOWNLOADS_FOLDER_QUERY))
        .downloadsFolder;
    const set = (path: string | null, mode: string) =>
      client.gql<{ setDownloadsFolder: { downloadsFolder: Folder } }>(
        operations.SET_DOWNLOADS_FOLDER_MUTATION,
        { path, mode },
      );
    const settle = async () => {
      await expect
        .poll(async () => (await read()).change?.state, { timeout: 120_000 })
        .not.toBe("MOVING");
      return read();
    };
    const before = await read();
    expect(before.isDefault).toBe(true);
    expect(before.reachable).toBe(true);

    // the data dir itself holds files: refused, nothing changes
    const dataDir = before.defaultPath.replace(/[\\/]downloads$/, "");
    const refused = await set(dataDir, "MOVE").catch((e: unknown) => e);
    expect((refused as ApiError).code).toBe("BAD_REQUEST");

    const target = `${dataDir}-live-downloads-${Date.now()}`;
    await set(target, "MOVE");
    const moved = await settle();
    expect(moved.change?.state, moved.change?.message ?? "").toBe("DONE");
    expect(moved.path).toBe(target);
    expect(moved.isDefault).toBe(false);
    const queue = await client.gql<{ downloadQueue: { heldBecause: string | null } }>(
      operations.DOWNLOAD_QUEUE_QUERY,
    );
    expect(queue.downloadQueue.heldBecause).toBeNull();

    await set(null, "MOVE");
    const back = await settle();
    expect(back.change?.state, back.change?.message ?? "").toBe("DONE");
    expect(back.isDefault).toBe(true);
    expect(back.change?.filesTotal).toBe(moved.change?.filesTotal);
  }, 300_000);

  it("receives extensionStoreRefreshed over the WebSocket after a refresh", async () => {
    const received: { indexUrl: string; ok: boolean }[] = [];
    let onConnected!: () => void;
    const connected = new Promise<void>((resolve) => (onConnected = resolve));
    const ws = createSubscriptionClient({ onConnected: () => onConnected() });
    try {
      ws.subscribe<{ extensionStoreRefreshed: { indexUrl: string; ok: boolean } }>(
        operations.EXTENSION_STORE_REFRESHED_SUBSCRIPTION,
        {},
        { next: (d) => received.push(d.extensionStoreRefreshed) },
      );
      ws.setEndpoint(client.subscriptionUrl());
      await connected;
      // The server registers the subscription right after the ack; nothing is replayed.
      await new Promise((r) => setTimeout(r, 500));

      const result = await client.gql<{ fetchExtensions: { extensionStores: unknown[] } }>(
        operations.REFRESH_REPOS_MUTATION,
        { type: null },
      );
      expect(result.fetchExtensions.extensionStores.length).toBeGreaterThan(0);

      await expect.poll(() => received.length, { timeout: 30_000 }).toBeGreaterThan(0);
    } finally {
      ws.dispose();
    }
  }, 120_000);
});
