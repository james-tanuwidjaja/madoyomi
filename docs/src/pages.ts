/** The guide's pages, in sidebar order. Each is guide/<slug>.md, at /guide/<slug>. */
export interface GuidePage {
  slug: string;
  title: string;
}

export const pages: readonly GuidePage[] = [
  { slug: "install", title: "Install Madoyomi" },
  { slug: "add-a-repo", title: "Add an extension repo" },
  { slug: "extensions", title: "Install and trust extensions" },
  { slug: "browse-and-library", title: "Browse and build your library" },
  { slug: "reading-manga", title: "Reading manga" },
  { slug: "watching-anime", title: "Watching anime" },
  { slug: "downloads", title: "Downloads" },
  { slug: "updates-and-history", title: "Library updates and history" },
  { slug: "backups", title: "Backups and restore" },
  { slug: "app-updates-and-data", title: "App updates, uninstalling and your data" },
  { slug: "troubleshooting", title: "Troubleshooting and FAQ" },
];

export const pagePath = (slug: string) => `/guide/${slug}`;

/** The roadmap: a page outside the numbered guide, rendered from the repo's ROADMAP.md. */
export const roadmapPage = { path: "/roadmap", title: "Roadmap" } as const;
