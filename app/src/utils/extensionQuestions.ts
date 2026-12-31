import { isApiError } from "../api/client";
import type { Extension, ExtensionConsent, ExtensionStore } from "../api/types";

/*
 * What an install or update of an extension asks the user before it goes on (ExtensionQuestion.vue), from the
 * extension's `updateOffer` and from the errors that wait for an answer.
 */

/** What the install scan can find (`RISKY_EXTENSION`'s `findings`), and what it could mean, in plain words. */
export const FINDINGS: Record<string, { found: string; could: string }> = {
  STARTS_PROGRAMS: {
    found: "It can start other programs on this PC.",
    could: "A harmful extension could run software you never chose.",
  },
  NATIVE_CODE: {
    found: "It brings code that Madoyomi can't look into.",
    could: "Nobody can tell from here what that code does.",
  },
  OWN_CONNECTIONS: {
    found: "It can open internet connections that Madoyomi doesn't see.",
    could: "A harmful extension could send your files to someone.",
  },
  APP_INTERNALS: {
    found: "It reaches into Madoyomi itself.",
    could: "A harmful extension could change your settings or switch Madoyomi's checks off.",
  },
};

export interface QuestionSide {
  label: string;
  repoName: string;
  repoUrl: string | null;
  certificate: string | null;
}

export type ExtensionQuestion =
  | {
      type: "risky";
      extension: Extension;
      findings: string[];
      /** What agreeing sends with the next try. */
      consent: ExtensionConsent;
    }
  | {
      type: "repo" | "certificate";
      extension: Extension;
      now: QuestionSide;
      next: QuestionSide;
      sameCertificate: boolean;
      versionName: string | null;
      consent: ExtensionConsent;
    };

const sameHash = (a: string | null, b: string | null) =>
  a !== null && b !== null && a.toLowerCase() === b.toLowerCase();

type Repos = readonly Pick<ExtensionStore, "indexUrl" | "name">[];

function side(label: string, url: string | null, certificate: string | null, repos: Repos) {
  const repo = repos.find((r) => r.indexUrl === url);
  return {
    label,
    repoName: url === null ? "Installed from a file" : repo?.name || url,
    repoUrl: url,
    certificate,
  };
}

/** The question before updating `extension` to the version another repo has, or null when its own repo has the update. */
export function repoQuestion(extension: Extension, repos: Repos): ExtensionQuestion | null {
  const offer = extension.updateOffer;
  if (!offer) return null;
  return {
    type: "repo",
    extension,
    now: side("Yours", extension.storeIndexUrl, extension.signatureHash, repos),
    next: {
      label: "The update",
      repoName: offer.repoName,
      repoUrl: offer.indexUrl,
      certificate: offer.signatureHash,
    },
    sameCertificate: sameHash(extension.signatureHash, offer.signatureHash),
    versionName: offer.versionName,
    consent: { moveTo: { indexUrl: offer.indexUrl, signatureHash: offer.signatureHash } },
  };
}

/** The question an install or update failed with, or null for a plain failure. `consent` is what was agreed so far. */
export function questionOf(
  error: unknown,
  extension: Extension,
  consent: ExtensionConsent | undefined,
  repos: Repos,
): ExtensionQuestion | null {
  if (!isApiError(error)) return null;
  const details = (error.details ?? {}) as Record<string, unknown>;
  if (error.code === "RISKY_EXTENSION" && details.refused !== true) {
    return {
      type: "risky",
      extension,
      findings: (details.findings as string[] | undefined) ?? [],
      consent: { ...consent, riskyFile: String(details.fileHash) },
    };
  }
  if (error.code === "SIGNATURE_CHANGED" && details.trusted === true) {
    const url = consent?.moveTo?.indexUrl ?? extension.storeIndexUrl;
    const newHash = String(details.newHash);
    if (url === null) return null;
    return {
      type: "certificate",
      extension,
      now: side("Yours", extension.storeIndexUrl, extension.signatureHash, repos),
      next: side("The update", url, newHash, repos),
      sameCertificate: false,
      versionName: null,
      consent: { ...consent, moveTo: { indexUrl: url, signatureHash: newHash } },
    };
  }
  return null;
}
