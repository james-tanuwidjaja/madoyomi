import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { migrateEntry, type MigrateRequest } from "../api/operations";
import { queryKeys } from "./queryKeys";

/**
 * Migrates (or copies) a library entry to another one. Afterwards everything that shows either entry is read again:
 * both entries and their children, the library, history, categories' counts, downloads and Updates, and global
 * search's "In library" marks.
 */
export function useMigrateEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (r: MigrateRequest) => migrateEntry(r),
    onSuccess: (_result, r) => {
      for (const id of [r.fromId, r.toId]) {
        void queryClient.invalidateQueries({
          queryKey: r.kind === "anime" ? queryKeys.anime(id) : queryKeys.manga(id),
        });
      }
      for (const key of [
        queryKeys.library(r.kind),
        queryKeys.history(r.kind),
        queryKeys.categories(r.kind),
        queryKeys.updates(r.kind),
        queryKeys.downloads(),
        queryKeys.globalSearch(),
        ["api", "browse"],
      ]) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}
