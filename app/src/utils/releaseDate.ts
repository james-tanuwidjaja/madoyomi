/**
 * An entry's newest release for the Library's "Date fetched" sort, from its newest chapter or episode:
 * - the release date the source gave (`date_upload`, epoch milliseconds; 0 when the source gives none);
 * - else when Madoyomi first fetched its newest one (`fetchedAt`, epoch seconds; 0 without chapters or episodes).
 *
 * `at` is epoch seconds, 0 when the entry has no chapters or episodes yet (never opened or updated).
 */
export interface ReleaseDate {
  at: number;
  /** Whether `at` is the source's date rather than the fetch time. */
  fromSource: boolean;
}

/** The units in one place: `uploadMs` is milliseconds, `fetchedS` seconds; both come as LongStrings or numbers. */
export function releaseDate(
  uploadMs: string | number | null | undefined,
  fetchedS: string | number | null | undefined,
): ReleaseDate {
  const upload = Number(uploadMs ?? 0);
  if (Number.isFinite(upload) && upload > 0)
    return { at: Math.floor(upload / 1000), fromSource: true };
  const fetched = Number(fetchedS ?? 0);
  return {
    at: Number.isFinite(fetched) && fetched > 0 ? Math.floor(fetched) : 0,
    fromSource: false,
  };
}

/** The library card's tooltip line: "Released <date>" or "Fetched <date>", or "" without a date. */
export function releaseLabel(r: { releasedAt: number; releasedFromSource: boolean }): string {
  if (!(r.releasedAt > 0)) return "";
  const date = new Date(r.releasedAt * 1000).toLocaleDateString();
  return `${r.releasedFromSource ? "Released" : "Fetched"} ${date}`;
}
