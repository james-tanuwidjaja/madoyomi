// A fake Madoyomi backend for the user guide's screenshots: `/health`, GraphQL over `POST /api/graphql` and
// graphql-transport-ws on `/api/graphql`, and the binary routes (covers, pages, icons) as generated SVG. The real
// app (app/, unchanged) talks to it like to the real backend, through `VITE_MADOYOMI_URL`/`VITE_MADOYOMI_TOKEN` or
// the Tauri shim of capture.mjs.
//
// It answers each root field from mock-data.mjs and keeps only the fields the query selects (aliases, fragments and
// `__typename` included), so it needs no schema. A root field it doesn't know answers null and is logged.
//
//   node screenshots/mock-server.mjs [--port 4567]    then, in app/:
//   $env:VITE_MADOYOMI_URL="http://127.0.0.1:4567"; $env:VITE_MADOYOMI_TOKEN="docs"; pnpm dev

import http from "node:http";
import { pathToFileURL } from "node:url";
import { parse, valueFromASTUntyped } from "graphql";
import { WebSocketServer } from "ws";
import * as data from "./mock-data.mjs";
import { coverSvg, iconSvg, pageSvg, previewSvg, videoFrameSvg } from "./art.mjs";

export const TOKEN = "docs";

/** Union and interface names: a fragment on one of them applies to every member. */
const ABSTRACT = new Set(["Filter", "Preference"]);

/**
 * What the capture can switch (POST /__mock/state): a playing episode ("APP" or "SEPARATE"), a running library
 * update, `empty` (a first start: no repo, extension, source or library yet; adding a repo ends it),
 * `localVideos` (the library has them, in their category), and `unusual` (installing asks about the extension's code).
 */
const state = {
  playing: null,
  updating: false,
  empty: false,
  tachibk: false,
  localVideos: false,
  unusual: false,
};

/** What installing answers while `state.unusual`: the question the app shows. */
const UNUSUAL_CODE = {
  message: "This extension's code does things a normal extension doesn't need.",
  extensions: {
    code: "RISKY_EXTENSION",
    details: { findings: ["STARTS_PROGRAMS"], fileHash: "0".repeat(64), refused: false },
  },
};

/** The answers of a first start, over `root`'s while `state.empty`. */
const EMPTY_QUEUE = {
  items: [],
  mangaDone: 0,
  animeDone: 0,
  lastFinishedAt: "0",
  heldBecause: null,
};
const empty = {
  extensionStores: () => ({ nodes: [] }),
  extensions: () => ({ nodes: [] }),
  animeSources: () => ({ nodes: [] }),
  sources: () => ({ nodes: [] }),
  animes: () => ({ nodes: [] }),
  mangas: () => ({ nodes: [] }),
  animeHistory: () => ({ hasMore: false, items: [] }),
  mangaHistory: () => ({ hasMore: false, items: [] }),
  animeUpdates: () => ({ hasMore: false, items: [] }),
  mangaUpdates: () => ({ hasMore: false, items: [] }),
  updateMarks: () => [],
  downloadQueue: () => EMPTY_QUEUE,
  downloadsChanged: () => EMPTY_QUEUE,
  completedDownloads: () => ({ hasMore: false, items: [] }),
  addExtensionStore: () => {
    state.empty = false;
    return { extensionStore: data.stores[0] };
  },
};

const byId = (list, id) => list.find((x) => String(x.id) === String(id)) ?? null;
const kindOf = (k) => (k === "ANIME" ? "anime" : k === "MANGA" ? "manga" : null);

function animeNode(a) {
  if (!a) return null;
  return { ...a, seasons: { nodes: [] } };
}

function mangaNode(m) {
  if (!m) return null;
  const src = byId(data.sources, m.sourceId);
  return { ...m, meta: [], source: src && { id: src.id, name: src.name } };
}

const sourcesOf = (kind, id) =>
  data.sources.filter((s) => s.kind === kind && (id == null || String(s.id) === String(id)));

function browse(kind, input) {
  const local = kind === "anime" && String(input?.source) === data.LOCAL_VIDEOS_ID;
  const list = local ? data.localVideos : kind === "anime" ? data.anime : data.manga;
  const page = input?.page ?? 1;
  let items = input?.type === "LATEST" ? [...list].reverse() : list;
  // a search is the source's own (global search asks each source in turn)
  if (input?.query)
    items = items.filter(
      (e) =>
        e.title.toLowerCase().includes(input.query.toLowerCase()) &&
        (input.source == null || String(e.sourceId) === String(input.source)),
    );
  if (kind === "anime" && input?.query?.length >= 8) {
    const q = input.query.toLowerCase();
    items = items.concat(
      data.animeCopies.filter(
        (e) => e.title.toLowerCase().includes(q) && String(e.sourceId) === String(input.source),
      ),
    );
  }
  items = items.slice((page - 1) * 18, page * 18);
  return { hasNextPage: false, items };
}

/** Root fields: a value, or a function of the field's arguments. */
const root = {
  // repos and extensions
  extensionStores: () => ({ nodes: data.stores }),
  extensions: ({ condition }) => ({
    nodes: data.extensions.filter((e) => !condition?.type || e.type === condition.type),
  }),
  fetchExtensions: () => ({ extensionStores: data.stores }),
  addExtensionStore: () => ({ extensionStore: data.stores[0] }),
  removeExtensionStore: () => ({ extensionStore: data.stores[0] }),
  updateExtension: ({ input }) => ({
    extension: data.extensions.find((e) => e.pkgName === input.id),
  }),
  extensionSafety: () => ({ refuseRisky: false }),
  setExtensionSafety: ({ input }) => ({ settings: { refuseRisky: input.refuseRisky } }),
  trustExtension: ({ input }) => ({
    extension: {
      ...data.extensions.find((e) => e.pkgName === input.pkgName),
      isTrusted: true,
      isLoaded: true,
    },
    trustedSignature: { hash: "", origin: "USER" },
  }),

  // sources
  animeSources: ({ condition }) => ({ nodes: sourcesOf("anime", condition?.id) }),
  sources: () => ({ nodes: sourcesOf("manga") }),
  source: ({ id }) => sourcesOf("manga", id)[0] ?? null,
  fetchSourceAnime: ({ input }) => {
    const r = browse("anime", input);
    return { hasNextPage: r.hasNextPage, animes: r.items };
  },
  fetchSourceManga: ({ input }) => {
    const r = browse("manga", input);
    return { hasNextPage: r.hasNextPage, mangas: r.items };
  },
  localVideoFolders: () => data.localVideoFolders,
  syncLocalVideos: () => ({ added: 0, removed: 0, updated: 0 }),
  sourceBrowser: () => ({ state: "OFF", percent: null, error: null }),
  updateAnimeSourcePreference: () => ({
    preferences: data.sources[0].preferences,
    source: data.sources[0],
  }),
  updateSourcePreference: () => ({
    preferences: data.sources[2].preferences,
    source: data.sources[2],
  }),

  // entries
  anime: ({ id }) => animeNode(byId(data.anime, id)),
  manga: ({ id }) => mangaNode(byId(data.manga, id)),
  episodes: ({ condition }) => ({ nodes: data.episodesOf(condition.animeId) }),
  chapters: ({ condition }) => ({ nodes: data.chaptersOf(condition.mangaId) }),
  animes: () => ({
    nodes: state.localVideos
      ? [...data.libraryAnime(), ...data.libraryLocalVideos()]
      : data.libraryAnime(),
  }),
  mangas: () => ({ nodes: data.libraryManga() }),
  fetchAnimeAndEpisodes: ({ input }) => ({
    anime: byId(data.anime, input.id),
    episodes: data.episodesOf(input.id),
    seasons: [],
  }),
  fetchManga: ({ input }) => ({ manga: byId(data.manga, input.id) }),
  fetchChapters: ({ input }) => ({ chapters: data.chaptersOf(input.mangaId) }),
  updateAnime: ({ input }) => ({ anime: { ...byId(data.anime, input.id), ...input.patch } }),
  updateManga: ({ input }) => ({ manga: { ...byId(data.manga, input.id), ...input.patch } }),
  updateAnimes: ({ input }) => ({ animes: input.ids.map((id) => ({ id, ...input.patch })) }),
  updateMangas: ({ input }) => ({ mangas: input.ids.map((id) => ({ id, ...input.patch })) }),
  updateEpisodes: () => ({ episodes: [] }),
  updateChapter: ({ input }) => ({
    chapter: data.chaptersOf(Math.floor(input.id / 100)).find((c) => c.id === input.id),
  }),
  updateChapters: () => ({ chapters: [] }),
  migrateAnime: ({ input }) => ({
    anime: { id: input.toId },
    matched: 6,
    markedDone: 4,
    downloadsDeleted: 0,
  }),
  migrateManga: ({ input }) => ({
    manga: { id: input.toId },
    matched: 6,
    markedDone: 4,
    downloadsDeleted: 0,
  }),

  // categories
  categories: () => ({ nodes: data.mangaCategories }),
  animeCategories: () =>
    state.localVideos ? [...data.animeCategories, data.localVideosCategory] : data.animeCategories,
  updateMangasCategories: () => ({ mangas: [] }),
  updateAnimesCategories: () => ({ animes: [] }),

  // reader
  fetchChapterPages: ({ input }) => ({
    pages: data.pagesOf(input.chapterId),
    chapter: data
      .chaptersOf(Math.floor(input.chapterId / 100))
      .find((c) => c.id === input.chapterId),
  }),
  prefetchChapterPages: ({ input }) => ({
    chapterId: input.chapterId,
    pageCount: 8,
    queued: [],
    cached: [],
  }),
  mangaReadingMode: () => null,
  readerSettings: () => ({ pageCacheLimitMb: 512 }),
  pageCache: () => data.pageCache,
  setMangaMeta: ({ input }) => ({ meta: input.meta }),
  deleteMangaMeta: ({ input }) => ({ meta: { key: input.key, value: "" } }),

  // history and updates
  animeHistory: () => ({ hasMore: false, items: data.animeHistory() }),
  mangaHistory: () => ({ hasMore: false, items: data.mangaHistory() }),
  animeUpdates: () => ({ hasMore: false, items: data.animeUpdates() }),
  mangaUpdates: () => ({ hasMore: false, items: data.mangaUpdates() }),
  updateMarks: ({ kind }) => data.updateMarks[kind] ?? [],
  libraryCheck: () => libraryCheck(),
  startLibraryUpdate: () => ({ libraryCheck: libraryCheck() }),
  stopLibraryUpdate: () => ({ libraryCheck: libraryCheck() }),
  libraryUpdateSettings: () => data.libraryUpdateSettings,

  // downloads
  downloadQueue: () => data.downloadQueue,
  completedDownloads: ({ kind }) => ({
    hasMore: false,
    items: kind
      ? data.completedDownloads[kind]
      : [...data.completedDownloads.ANIME, ...data.completedDownloads.MANGA],
  }),
  enqueueDownloads: ({ input }) => ({
    queued: input.itemIds.length,
    downloadQueue: data.downloadQueue,
  }),
  downloadSettings: () => data.downloadSettings,
  readerOpenedChapter: () => ({ queued: 0 }),
  readerLeftChapter: () => ({ deleted: false }),
  downloadTools: () => data.downloadTools,
  downloadsFolder: () => data.downloadsFolder,

  // playback
  fetchEpisodeVideos: () => ({ hosters: data.hostersOf() }),
  fetchHosterVideos: ({ input }) => ({ hoster: data.hostersOf()[input.hosterIndex] }),
  playEpisode: () => ({ session: data.playbackSession(state.playing ?? "APP") }),
  playbackSession: () => (state.playing ? data.playbackSession(state.playing) : null),
  playbackControl: () => ({ session: state.playing ? data.playbackSession(state.playing) : null }),
  playerSettings: () => data.playerSettings,
  playerWindowSupport: () => ({ available: true, message: null }),
  playerLanguages: () => data.playerLanguages,
  mpvCheck: () => data.mpvCheck,

  // backups
  madoyomiBackups: () => (state.tachibk ? [data.tachibkFile, ...data.backups] : data.backups),
  madoyomiBackupSettings: () => data.backupSettings,
  validateMadoyomiBackup: ({ name }) =>
    name === data.TACHIBK ? data.tachibkReport() : data.backupReport(name),
  findMadoyomiBackupExtensions: ({ repos }) => data.extensionSearch(repos),
  madoyomiRestoreStatus: () => data.restoreIdle,
};

function libraryCheck() {
  if (!state.updating) return data.libraryCheck;
  return {
    ...data.libraryCheck,
    running: true,
    trigger: "MANUAL",
    finishedAt: "0",
    done: 6,
    checking: [{ kind: "ANIME", id: 3, title: data.anime[2].title }],
    found: data.libraryCheck.found.slice(0, 1),
  };
}

/** Subscriptions: the first event each sends (or none). */
const subscriptions = {
  downloadsChanged: () => data.downloadQueue,
  libraryUpdates: () => libraryCheck(),
  madoyomiRestoreStatusChanged: () => data.restoreIdle,
  playbackEvents: () =>
    state.playing
      ? {
          __typename: "PlaybackEvent",
          type: "PROGRESS",
          session: data.playbackSession(state.playing),
        }
      : null,
};

/* --- the executor: root fields resolved above, then projected onto the selection --- */

function argsOf(field, variables) {
  const args = {};
  for (const a of field.arguments ?? [])
    args[a.name.value] = valueFromASTUntyped(a.value, variables);
  return args;
}

function collectFields(selectionSet, value, fragments, out = []) {
  for (const sel of selectionSet.selections) {
    if (sel.kind === "Field") out.push(sel);
    else {
      const frag = sel.kind === "FragmentSpread" ? fragments[sel.name.value] : sel;
      const cond = frag.typeCondition?.name.value;
      const t = value?.__typename;
      if (!cond || !t || cond === t || ABSTRACT.has(cond))
        collectFields(frag.selectionSet, value, fragments, out);
    }
  }
  return out;
}

function project(value, selectionSet, fragments) {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.map((v) => project(v, selectionSet, fragments));
  const out = {};
  for (const field of collectFields(selectionSet, value, fragments)) {
    const name = field.name.value;
    const key = field.alias?.value ?? name;
    const v = name === "__typename" ? (value.__typename ?? null) : value[name];
    out[key] = field.selectionSet ? project(v, field.selectionSet, fragments) : (v ?? null);
  }
  return out;
}

const unknown = new Set();

function execute(query, variables = {}) {
  const doc = parse(query);
  const fragments = {};
  for (const d of doc.definitions) if (d.kind === "FragmentDefinition") fragments[d.name.value] = d;
  const op = doc.definitions.find((d) => d.kind === "OperationDefinition");
  const result = {};
  for (const field of collectFields(op.selectionSet, null, fragments)) {
    const name = field.name.value;
    const table = op.operation === "subscription" ? subscriptions : root;
    let v = state.empty && name in empty ? empty[name] : table[name];
    if (v === undefined && !unknown.has(name)) {
      unknown.add(name);
      console.warn(`[mock] no data for ${op.operation} field "${name}"`);
    }
    if (typeof v === "function") v = v(argsOf(field, variables));
    result[field.alias?.value ?? name] = field.selectionSet
      ? project(v, field.selectionSet, fragments)
      : (v ?? null);
  }
  return { op, data: result };
}

/* --- HTTP and WS --- */

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function send(res, status, type, body) {
  res.writeHead(status, { ...CORS, "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}

function asset(path) {
  let m;
  if ((m = path.match(/^\/api\/v1\/mock\/cover\/([am])(\d+)\.svg$/))) {
    const list = m[1] === "a" ? [...data.anime, ...data.localVideos] : data.manga;
    return coverSvg(byId(list, m[2])?.title ?? "Sample Title", `${m[1]}${m[2]}`);
  }
  if ((m = path.match(/^\/api\/v1\/mock\/page\/(\d+)\/(\d+)\.svg$/)))
    return pageSvg(m[1], Number(m[2]));
  if ((m = path.match(/^\/api\/v1\/mock\/icon\/(.+)\.svg$/)))
    return iconSvg(decodeURIComponent(m[1]));
  if (path === "/api/v1/mock/video-frame.svg") return videoFrameSvg();
  if ((m = path.match(/^\/api\/v1\/mock\/preview\/(\d+)\.svg$/))) return previewSvg(Number(m[1]));
  return null;
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8");
}

export function startMockServer({ port = 0, host = "127.0.0.1" } = {}) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (req.method === "OPTIONS") return send(res, 204, "text/plain", "");
    if (url.pathname === "/health") {
      return send(
        res,
        200,
        "application/json",
        JSON.stringify({ status: "ok", version: "1.0.0", pid: 4242 }),
      );
    }
    if (url.pathname === "/__mock/state" && req.method === "POST") {
      Object.assign(state, JSON.parse((await readBody(req)) || "{}"));
      return send(res, 200, "application/json", JSON.stringify(state));
    }
    if (url.pathname === "/api/graphql" && req.method === "POST") {
      try {
        const { query, variables } = JSON.parse(await readBody(req));
        if (state.unusual && query.includes("updateExtension(")) {
          return send(res, 200, "application/json", JSON.stringify({ errors: [UNUSUAL_CODE] }));
        }
        return send(
          res,
          200,
          "application/json",
          JSON.stringify({ data: execute(query, variables).data }),
        );
      } catch (e) {
        // The details go to the console only: the answer carries no error text (or stack)
        console.error("[mock]", e);
        return send(
          res,
          200,
          "application/json",
          JSON.stringify({ errors: [{ message: "The mock backend couldn't answer this query." }] }),
        );
      }
    }
    const svg = asset(url.pathname);
    if (svg) return send(res, 200, "image/svg+xml", svg);
    send(
      res,
      404,
      "application/json",
      JSON.stringify({ code: "NOT_FOUND", message: url.pathname, details: null }),
    );
  });

  // graphql-transport-ws: ack, then one `next` per subscription that has data; nothing else is ever pushed.
  const wss = new WebSocketServer({ noServer: true });
  server.on("upgrade", (req, socket, head) => {
    if (!req.url.startsWith("/api/graphql")) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.on("message", (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === "connection_init") ws.send(JSON.stringify({ type: "connection_ack" }));
        else if (msg.type === "ping") ws.send(JSON.stringify({ type: "pong" }));
        else if (msg.type === "subscribe") {
          const { data: payload } = execute(msg.payload.query, msg.payload.variables);
          if (Object.values(payload).some((v) => v !== null)) {
            ws.send(JSON.stringify({ id: msg.id, type: "next", payload: { data: payload } }));
          }
        }
      });
    });
  });

  return new Promise((resolve) => {
    server.listen(port, host, () => {
      const url = `http://${host}:${server.address().port}`;
      resolve({
        url,
        token: TOKEN,
        close: () => new Promise((r) => (wss.close(), server.close(() => r()))),
      });
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf("--port");
  const { url, token } = await startMockServer({
    port: i > 0 ? Number(process.argv[i + 1]) : 4567,
  });
  console.log(`mock backend on ${url} (token "${token}")`);
}
