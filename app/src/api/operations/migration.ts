import { api } from "../client";
import type { MediaKind, MigrationOptions, MigrationResult } from "../types";

/*
 * Migrating a library entry to another source (`migrateAnime` / `migrateManga`, Madoyomi's): the backend refreshes
 * the new entry from its source, then carries over what the options pick. A source failure fails the call before
 * anything changes.
 */

const PAYLOAD = `
  matched
  markedDone
  downloadsDeleted
`;

export const MIGRATE_ANIME_MUTATION = /* GraphQL */ `
  mutation MigrateAnime($fromId: Int!, $toId: Int!, $options: MigrateEntryOptionsInput!) {
    migrateAnime(input: { fromId: $fromId, toId: $toId, options: $options }) {
      anime {
        id
      }
      ${PAYLOAD}
    }
  }
`;

export const MIGRATE_MANGA_MUTATION = /* GraphQL */ `
  mutation MigrateManga($fromId: Int!, $toId: Int!, $options: MigrateEntryOptionsInput!) {
    migrateManga(input: { fromId: $fromId, toId: $toId, options: $options }) {
      manga {
        id
      }
      ${PAYLOAD}
    }
  }
`;

interface Payload {
  matched: number;
  markedDone: number;
  downloadsDeleted: number;
}

export interface MigrateRequest {
  kind: MediaKind;
  fromId: number;
  toId: number;
  options: MigrationOptions;
  /** Copy: the old entry stays in the library. */
  keepOld: boolean;
}

export async function migrateEntry(r: MigrateRequest): Promise<MigrationResult> {
  const variables = {
    fromId: r.fromId,
    toId: r.toId,
    options: { ...r.options, keepOld: r.keepOld },
  };
  if (r.kind === "anime") {
    const data = await api.gql<{ migrateAnime: Payload & { anime: { id: number } } }>(
      MIGRATE_ANIME_MUTATION,
      variables,
    );
    const { anime, ...rest } = data.migrateAnime;
    return { targetId: anime.id, ...rest };
  }
  const data = await api.gql<{ migrateManga: Payload & { manga: { id: number } } }>(
    MIGRATE_MANGA_MUTATION,
    variables,
  );
  const { manga, ...rest } = data.migrateManga;
  return { targetId: manga.id, ...rest };
}
