import { afterEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ gql: vi.fn(), gqlResult: vi.fn() }));

vi.mock("../client", async (importOriginal) => {
  const real = await importOriginal<typeof import("../client")>();
  return { ...real, api: { ...real.api, gql: client.gql, gqlResult: client.gqlResult } };
});

import { ApiError } from "../client";
import {
  CHAPTERS_QUERY,
  FETCH_CHAPTERS_MUTATION,
  FETCH_MANGA_MUTATION,
  fetchLibrary,
  MANGA_QUERY,
  refreshAnime,
  refreshManga,
  setManyInLibrary,
  UPDATE_ANIMES_MUTATION,
  UPDATE_CHAPTER_MUTATION,
  UPDATE_CHAPTERS_MUTATION,
  UPDATE_MANGAS_MUTATION,
  updateChapter,
  updateChapters,
} from "../operations/entries";
import { makeAnime, makeChapters, makeManga } from "../../test/fixtures";

/* The refresh and library calls over a mocked client: what is kept when the source fails. */
const sourceFailed = new ApiError({ kind: "graphql", code: "SOURCE_FAILED", message: "HTTP 503" });

afterEach(() => vi.clearAllMocks());

describe("refreshAnime", () => {
  it("returns the stored data with the source's error (a partial result)", async () => {
    const anime = makeAnime();
    client.gqlResult.mockResolvedValue({
      data: { fetchAnimeAndEpisodes: { anime, episodes: [], seasons: [] } },
      errors: [sourceFailed],
    });

    const r = await refreshAnime(12);

    expect(r).toEqual({ anime, episodes: [], seasons: [], error: sourceFailed });
  });

  it("throws when there is no data (an unknown entry)", async () => {
    const notFound = new ApiError({ kind: "graphql", code: "NOT_FOUND", message: "No anime" });
    client.gqlResult.mockResolvedValue({ data: null, errors: [notFound] });

    await expect(refreshAnime(99)).rejects.toBe(notFound);
  });
});

describe("refreshManga", () => {
  it("fetches the details, then the chapters", async () => {
    const manga = makeManga();
    const chapters = makeChapters(2);
    client.gql.mockImplementation(async (doc: string) =>
      doc === FETCH_MANGA_MUTATION ? { fetchManga: { manga } } : { fetchChapters: { chapters } },
    );

    expect(await refreshManga(34)).toEqual({ manga, chapters, error: null });
    expect(client.gql.mock.calls.map((c) => c[0])).toEqual([
      FETCH_MANGA_MUTATION,
      FETCH_CHAPTERS_MUTATION,
    ]);
  });

  it("stops at a source failure and returns what is stored", async () => {
    const manga = makeManga();
    const chapters = makeChapters(3);
    client.gql.mockImplementation(async (doc: string) => {
      if (doc === FETCH_MANGA_MUTATION) throw sourceFailed;
      if (doc === MANGA_QUERY) return { manga };
      if (doc === CHAPTERS_QUERY) return { chapters: { nodes: chapters } };
      throw new Error(`unexpected ${doc}`);
    });

    expect(await refreshManga(34)).toEqual({ manga, chapters, error: sourceFailed });
    expect(client.gql.mock.calls.map((c) => c[0])).not.toContain(FETCH_CHAPTERS_MUTATION);
  });

  it("keeps the new details when only the chapters fail", async () => {
    const manga = makeManga({ status: "COMPLETED" });
    const chapters = makeChapters(1);
    client.gql.mockImplementation(async (doc: string) => {
      if (doc === FETCH_MANGA_MUTATION) return { fetchManga: { manga } };
      if (doc === FETCH_CHAPTERS_MUTATION) throw sourceFailed;
      if (doc === CHAPTERS_QUERY) return { chapters: { nodes: chapters } };
      throw new Error(`unexpected ${doc}`);
    });

    expect(await refreshManga(34)).toEqual({ manga, chapters, error: sourceFailed });
  });

  it("throws when the backend itself is away", async () => {
    const down = new ApiError({ kind: "network", code: "NETWORK", message: "no answer" });
    client.gql.mockRejectedValue(down);

    await expect(refreshManga(34)).rejects.toBe(down);
  });
});

describe("fetchLibrary", () => {
  it("lists the kind's library with the added time as a number and the category ids", async () => {
    client.gql.mockResolvedValue({
      mangas: {
        nodes: [
          {
            id: 3,
            title: "A",
            thumbnailUrl: null,
            inLibrary: true,
            inLibraryAt: "1700",
            categories: { nodes: [{ id: 4 }, { id: 2 }] },
            unreadCount: 7,
            lastReadChapter: { lastReadAt: "1800" },
            downloadCount: 2,
          },
        ],
      },
    });

    expect(await fetchLibrary("manga")).toEqual([
      {
        kind: "manga",
        id: 3,
        title: "A",
        thumbnailUrl: null,
        inLibrary: true,
        inLibraryAt: 1700,
        categoryIds: [4, 2],
        unreadCount: 7,
        lastReadAt: 1800,
        downloadCount: 2,
        releasedAt: 0,
        releasedFromSource: false,
      },
    ]);
  });

  it("reads an anime's categories as a plain list", async () => {
    client.gql.mockResolvedValue({
      animes: {
        nodes: [
          {
            id: 5,
            title: "B",
            thumbnailUrl: null,
            inLibrary: true,
            inLibraryAt: "9",
            categories: [],
            unwatchedCount: 3,
            lastSeenAt: "0",
          },
        ],
      },
    });

    expect((await fetchLibrary("anime"))[0]).toMatchObject({
      kind: "anime",
      categoryIds: [],
      unreadCount: 3,
      lastReadAt: 0,
    });
  });

  it("reads a manga never read as last read 0", async () => {
    client.gql.mockResolvedValue({
      mangas: {
        nodes: [
          {
            id: 6,
            title: "C",
            thumbnailUrl: null,
            inLibrary: true,
            inLibraryAt: "9",
            categories: { nodes: [] },
            unreadCount: 0,
            lastReadChapter: null,
          },
        ],
      },
    });

    expect((await fetchLibrary("manga"))[0]).toMatchObject({ unreadCount: 0, lastReadAt: 0 });
  });

  describe("releasedAt (the Date fetched sort)", () => {
    const manga = (extra: object) => ({
      id: 7,
      title: "D",
      thumbnailUrl: null,
      inLibrary: true,
      inLibraryAt: "9",
      categories: { nodes: [] },
      ...extra,
    });
    const anime = (extra: object) => ({
      id: 8,
      title: "E",
      thumbnailUrl: null,
      inLibrary: true,
      inLibraryAt: "9",
      categories: [],
      ...extra,
    });

    it("takes a manga's newest chapter's source date, milliseconds to seconds", async () => {
      client.gql.mockResolvedValue({
        mangas: {
          nodes: [
            manga({
              latestUploadedChapter: { uploadDate: "1765670400999" },
              latestFetchedChapter: { fetchedAt: "1765000000" },
            }),
          ],
        },
      });
      expect((await fetchLibrary("manga"))[0]).toMatchObject({
        releasedAt: 1765670400,
        releasedFromSource: true,
      });
    });

    it("falls back to when a manga's newest chapter was fetched when the source gives no date", async () => {
      client.gql.mockResolvedValue({
        mangas: {
          nodes: [
            manga({
              latestUploadedChapter: { uploadDate: "0" },
              latestFetchedChapter: { fetchedAt: "1765000000" },
            }),
          ],
        },
      });
      expect((await fetchLibrary("manga"))[0]).toMatchObject({
        releasedAt: 1765000000,
        releasedFromSource: false,
      });
    });

    it("is 0 for a manga without chapters", async () => {
      client.gql.mockResolvedValue({
        mangas: { nodes: [manga({ latestUploadedChapter: null, latestFetchedChapter: null })] },
      });
      expect((await fetchLibrary("manga"))[0]).toMatchObject({ releasedAt: 0 });
    });

    it("reads an anime's latestUploadAt (ms) and latestFetchedAt (s) the same way", async () => {
      client.gql.mockResolvedValue({
        animes: {
          nodes: [
            anime({ id: 1, latestUploadAt: "1765324800000", latestFetchedAt: "1765400000" }),
            anime({ id: 2, latestUploadAt: "0", latestFetchedAt: "1765100000" }),
            anime({ id: 3, latestUploadAt: "0", latestFetchedAt: "0" }),
          ],
        },
      });
      expect(
        (await fetchLibrary("anime")).map((e) => [e.id, e.releasedAt, e.releasedFromSource]),
      ).toEqual([
        [1, 1765324800, true],
        [2, 1765100000, false],
        [3, 0, false],
      ]);
    });
  });
});

describe("setManyInLibrary", () => {
  it("takes several entries out of the kind's library at once", async () => {
    client.gql.mockResolvedValue({});

    await setManyInLibrary("anime", [1, 2], false);
    await setManyInLibrary("manga", [3], false);

    expect(client.gql.mock.calls).toEqual([
      [UPDATE_ANIMES_MUTATION, { ids: [1, 2], inLibrary: false }],
      [UPDATE_MANGAS_MUTATION, { ids: [3], inLibrary: false }],
    ]);
  });
});

describe("updateChapter(s)", () => {
  it("saves one chapter's page and returns it as stored", async () => {
    const stored = { ...makeChapters(1)[0]!, lastPageRead: 12 };
    client.gql.mockResolvedValue({ updateChapter: { chapter: stored } });

    expect(await updateChapter(5001, { lastPageRead: 12 })).toEqual(stored);
    expect(client.gql).toHaveBeenCalledWith(UPDATE_CHAPTER_MUTATION, {
      id: 5001,
      patch: { lastPageRead: 12 },
    });
  });

  it("marks several chapters", async () => {
    const stored = makeChapters(2).map((c) => ({ ...c, isRead: true }));
    client.gql.mockResolvedValue({ updateChapters: { chapters: stored } });

    expect(await updateChapters([5001, 5002], { isRead: true })).toEqual(stored);
    expect(client.gql).toHaveBeenCalledWith(UPDATE_CHAPTERS_MUTATION, {
      ids: [5001, 5002],
      patch: { isRead: true },
    });
  });
});
