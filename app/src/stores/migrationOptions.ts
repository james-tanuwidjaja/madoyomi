import { defineStore } from "pinia";
import { reactive, watch } from "vue";
import type { MigrationOptions } from "../api/types";

/** `localStorage` key of the migrate dialog's boxes, the same for both kinds. */
export const MIGRATION_OPTIONS_KEY = "madoyomi.migration";

export const DEFAULT_MIGRATION_OPTIONS: Readonly<MigrationOptions> = {
  progress: true,
  categories: true,
  history: true,
  deleteDownloads: false,
};

function stored(): MigrationOptions {
  const out = { ...DEFAULT_MIGRATION_OPTIONS };
  try {
    const raw = JSON.parse(localStorage.getItem(MIGRATION_OPTIONS_KEY) ?? "{}") as Record<
      string,
      unknown
    >;
    for (const key of Object.keys(out) as (keyof MigrationOptions)[]) {
      if (typeof raw[key] === "boolean") out[key] = raw[key];
    }
  } catch {
    // unreadable or disabled storage: the defaults
  }
  return out;
}

/** What the migrate dialog carries over, as last ticked, kept on this device. */
export const useMigrationOptionsStore = defineStore("migrationOptions", () => {
  const options = reactive(stored());

  watch(
    options,
    (o) => {
      try {
        localStorage.setItem(MIGRATION_OPTIONS_KEY, JSON.stringify(o));
      } catch {
        // storage full or disabled: kept for this session
      }
    },
    { deep: true, flush: "sync" },
  );

  return { options };
});
