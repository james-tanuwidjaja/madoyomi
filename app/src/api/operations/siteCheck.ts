import { api } from "../client";

/*
 * A site's Cloudflare check, passed by the user in a window of the app ("Open the site"): the cookie it left goes to the
 * backend with the window's user agent, and the extensions' requests to that site use both.
 */

/** The cookie a passed check left, as the shell's `open_site_check` returns it. */
export interface SiteClearance {
  value: string;
  domain: string;
  path: string;
  /** Epoch seconds; null for a session cookie. */
  expiresAt: number | null;
}

export const PASS_SITE_CHECK_MUTATION = /* GraphQL */ `
  mutation PassSiteCheck($input: PassSiteCheckInput!) {
    passSiteCheck(input: $input) {
      domain
    }
  }
`;

/** `url` is the error's (`details.url`). Returns the domain whose requests now carry the cookie. */
export async function passSiteCheck(
  url: string,
  clearance: SiteClearance,
  userAgent: string,
): Promise<string> {
  const data = await api.gql<{ passSiteCheck: { domain: string } }>(PASS_SITE_CHECK_MUTATION, {
    input: { url, ...clearance, userAgent },
  });
  return data.passSiteCheck.domain;
}
