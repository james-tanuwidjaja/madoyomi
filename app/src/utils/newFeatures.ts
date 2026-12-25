/** A new feature that the notification after an update names, and that a click on it leads to. */
export interface NewFeature {
  /** Its id for good: a PC keeps which ones were opened and shown by it. */
  id: string;
  title: string;
  /** One short line, in plain words. */
  text: string;
  /** The page it's on, with the section of Settings in the hash. */
  to: string;
}

/**
 * The new features, the newest first. Every feature users get goes in here, with its CHANGELOG.md line:
 *
 * 1. an entry in this list;
 * 2. `<NewBadge feature="its-id" />` (components/NewBadge.vue) beside its name on the page `to`, inside its `.row`,
 *    `.card` or `[data-feature-area]`, which is what glows.
 *
 * After an update the user sees the ones this PC hasn't seen yet, so an entry stays for a few versions, for people who
 * skip some; then it can go, with its badge. Fixes and small changes only get their CHANGELOG.md line.
 */
export const NEW_FEATURES = [
  {
    id: "old-design",
    title: "Go back to the old design",
    text: "Every version can go back to 0.6.0, and you can tell us what you don't like.",
    to: "/settings#settings-general",
  },
  {
    id: "local-videos-library",
    title: "Your own videos in the library",
    text: "The videos in your folders are in the library by themselves, in their own tab.",
    to: "/settings#settings-local-videos",
  },
  {
    id: "webtoon-detection",
    title: "Smarter webtoon detection",
    text: "Titles open in the right reading mode more often. You can go back to how it was.",
    to: "/settings#settings-reader",
  },
  {
    id: "keep-running",
    title: "Keep running in the background",
    text: "Close the window, and downloads and checks go on.",
    to: "/settings#settings-general",
  },
  {
    id: "start-with-windows",
    title: "Start with Windows",
    text: "Madoyomi opens in the system tray when you sign in.",
    to: "/settings#settings-general",
  },
] as const satisfies readonly NewFeature[];

export type NewFeatureId = (typeof NEW_FEATURES)[number]["id"];
