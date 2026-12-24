/**
 * The site's pages. The guide's pages are Vue SFCs in docs/pages/ (docs/pages/<slug>.vue at /guide/<slug>); the
 * Roadmap and the Changelog are rendered from the repo's ROADMAP.md and CHANGELOG.md. The menus, prev/next, the
 * search index, the static HTML copies (vite.config.ts) and the link check (tools/check-docs-links.mjs) all read this
 * list.
 */
export interface Page {
  /** The page's path on the site. */
  path: string;
  title: string;
  /** A shorter name for the menus, when the title is long. */
  nav?: string;
  /** One line about the page: its banner, the guide overview, the "Next" cards and the page's meta description. */
  description: string;
  /** The file the page is made from, from the repo's root. */
  file: string;
}

export interface PageGroup {
  title: string;
  /** Show the pages as numbered steps. */
  numbered?: boolean;
  pages: Page[];
}

const guide = (slug: string, title: string, description: string, nav?: string): Page => ({
  path: `/guide/${slug}`,
  title,
  description,
  file: `docs/pages/${slug}.vue`,
  ...(nav ? { nav } : {}),
});

export const groups: readonly PageGroup[] = [
  {
    title: "Get started",
    numbered: true,
    pages: [
      guide("install", "Install Madoyomi", "Download, install and open it for the first time."),
      guide(
        "add-a-repo",
        "Add an extension repo",
        "Tell Madoyomi where your extensions come from.",
      ),
      guide(
        "extensions",
        "Install and trust extensions",
        "Install the sources you want, and what the trust prompt means.",
      ),
      guide(
        "first-title",
        "Your first title",
        "Browse a source, open a title and add it to your library.",
      ),
    ],
  },
  {
    title: "Using Madoyomi",
    pages: [
      guide(
        "browse-and-library",
        "Your library and sources",
        "Search all sources, categories, your library's filters, and moving titles to another source.",
      ),
      guide(
        "reading-manga",
        "Reading manga",
        "The reader's modes, keys, zoom, progress and settings.",
      ),
      guide(
        "watching-anime",
        "Watching anime",
        "Play episodes in the Madoyomi window or in mpv, the video picker, the player's two looks and its shortcuts.",
      ),
      guide("downloads", "Downloads", "Download chapters and episodes to read and watch offline."),
      guide(
        "updates-and-history",
        "Library updates and history",
        "Check for new episodes and chapters, and pick up where you left off.",
      ),
      guide(
        "backups",
        "Backups and restore",
        "Keep your library in one file, and bring it back, also from Mihon or Aniyomi.",
      ),
    ],
  },
  {
    title: "Help",
    pages: [
      guide(
        "app-updates-and-data",
        "App updates, uninstalling and your data",
        "Update Madoyomi, uninstall it, and where your data lives.",
        "App updates and your data",
      ),
      guide(
        "troubleshooting",
        "Troubleshooting",
        "When Madoyomi, an extension, a video or a download doesn't work, and how to report a bug.",
      ),
      guide(
        "new-design",
        "The new design",
        "What looks different in 1.0.0, where things moved, and how to go back to 0.6.0.",
      ),
      guide("faq", "Frequently asked questions", "Short answers to common questions.", "FAQ"),
      {
        path: "/roadmap",
        title: "Roadmap",
        description: "What's planned for Madoyomi.",
        file: "ROADMAP.md",
      },
      {
        path: "/changelog",
        title: "Changelog",
        description: "What changed in each version.",
        file: "CHANGELOG.md",
      },
    ],
  },
];

/** Every page of the groups, in order: prev/next follow it. */
export const pages: readonly Page[] = groups.flatMap((g) => g.pages);

/** The guide's overview at /guide: every page, by group. */
export const overview: Page = {
  path: "/guide",
  title: "User guide",
  description: "Every page of the Madoyomi user guide, from installing to backups.",
  file: "docs/pages/guide.vue",
};

/** The landing page and the "Page not found" page. */
export const home = { path: "/", file: "docs/pages/index.vue" } as const;
export const notFound = { title: "Page not found", file: "docs/pages/not-found.vue" } as const;

/**
 * Sections that moved to another page: an old link (`/guide/troubleshooting#faq`) goes to the new place. The link check
 * makes sure each target exists.
 */
export const movedAnchors: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "/guide/troubleshooting": {
    faq: "/guide/faq",
    "is-madoyomi-free": "/guide/faq#is-madoyomi-free",
    "does-madoyomi-come-with-any-content-or-extensions":
      "/guide/faq#does-madoyomi-come-with-any-content-or-extensions",
    "which-extensions-work": "/guide/faq#which-extensions-work",
    "do-i-need-java-mpv-or-ffmpeg": "/guide/faq#do-i-need-java-mpv-or-ffmpeg",
    "is-there-a-version-for-linux-macos-android-or-ios":
      "/guide/faq#is-there-a-version-for-linux-macos-android-or-ios",
    "will-updating-or-uninstalling-delete-my-library":
      "/guide/faq#will-updating-or-uninstalling-delete-my-library",
    "can-i-bring-my-library-from-mihon-or-aniyomi":
      "/guide/faq#can-i-bring-my-library-from-mihon-or-aniyomi",
    "why-does-windows-warn-when-i-install-it": "/guide/faq#why-does-windows-warn-when-i-install-it",
    "where-are-my-files": "/guide/faq#where-are-my-files",
    "how-can-i-help": "/guide/faq#how-can-i-help",
  },
  "/guide/browse-and-library": {
    "browse-a-source": "/guide/first-title#browse-a-source",
    "add-a-title-to-your-library": "/guide/first-title#add-a-title-to-your-library",
  },
};

/** The page at a path (without its #anchor), the overview included. */
export function pageAt(path: string): Page | undefined {
  const bare = path.split("#")[0];
  return bare === overview.path ? overview : pages.find((p) => p.path === bare);
}

/** The group a page is in. */
export function groupOf(path: string): PageGroup | undefined {
  return groups.find((g) => g.pages.some((p) => p.path === path));
}

export const REPO = "https://github.com/james-tanuwidjaja/madoyomi";
/** Downloads only ever go to the latest release's page, never to a file of it (the link check makes sure). */
export const LATEST_RELEASE = `${REPO}/releases/latest`;
/** "Edit this page on GitHub" for a page's file. */
export const editUrl = (file: string) => `${REPO}/edit/main/${file}`;
