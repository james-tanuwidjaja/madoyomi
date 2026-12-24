import { api } from "../client";
import type { SourceBrowser } from "../types";

/*
 * The hidden browser some sources load their pages with. It is off, and not downloaded, until the user asks for it: on
 * the error of a source that needs it (`BROWSER_NEEDED`), or in Settings, Sources.
 */

const SOURCE_BROWSER_FIELDS = `
  state
  percent
  error
`;

export const SOURCE_BROWSER_QUERY = /* GraphQL */ `
  query SourceBrowser {
    sourceBrowser {
      ${SOURCE_BROWSER_FIELDS}
    }
  }
`;

export const SET_SOURCE_BROWSER_MUTATION = /* GraphQL */ `
  mutation SetSourceBrowser($enabled: Boolean!) {
    setSourceBrowser(input: { enabled: $enabled }) {
      browser {
        ${SOURCE_BROWSER_FIELDS}
      }
    }
  }
`;

export async function fetchSourceBrowser(signal?: AbortSignal): Promise<SourceBrowser> {
  const data = await api.gql<{ sourceBrowser: SourceBrowser }>(SOURCE_BROWSER_QUERY, undefined, {
    signal,
  });
  return data.sourceBrowser;
}

/** On downloads it if needed (again after a failure); off frees its disk space. Answers at once. */
export async function setSourceBrowser(enabled: boolean): Promise<SourceBrowser> {
  const data = await api.gql<{ setSourceBrowser: { browser: SourceBrowser } }>(
    SET_SOURCE_BROWSER_MUTATION,
    { enabled },
  );
  return data.setSourceBrowser.browser;
}
