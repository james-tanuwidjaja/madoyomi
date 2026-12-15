// Small values shared by shots.mjs and capture.mjs.

/** The only repo URL the user guide shows (tools/check-docs-links.mjs enforces it). */
export const PLACEHOLDER_URL = "https://example.com/index.min.json";

/** The still frame the player's screenshots show as the video (mock-server.mjs serves it). */
export const videoFrameUrl = (backendUrl) => `${backendUrl}/api/v1/mock/video-frame.svg`;
