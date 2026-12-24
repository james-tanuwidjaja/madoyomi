import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";
import { PLAYER_SHORTCUTS } from "../utils/player";
import { READER_SHORTCUTS } from "../utils/readerShortcuts";
import {
  comboOf,
  MAX_KEYS,
  readKeys,
  type KeyPress,
  type ShortcutAction,
} from "../utils/shortcuts";

/** `localStorage` key of the changed shortcuts: `{ player: { pause: ["Space"] } }`, only what differs from the defaults. */
export const SHORTCUTS_KEY = "madoyomi.shortcuts";

/**
 * The places with shortcuts of their own, each a list in Settings -> Shortcuts. The same key can do something else in
 * another place. To add one: its list of actions here, and `find(scope, event)` where its keys are handled.
 */
export const SHORTCUT_SCOPES = {
  player: { label: "Player", actions: PLAYER_SHORTCUTS as readonly ShortcutAction[] },
  reader: { label: "Reader", actions: READER_SHORTCUTS as readonly ShortcutAction[] },
} as const;
export type ShortcutScope = keyof typeof SHORTCUT_SCOPES;
export const SCOPE_IDS = Object.keys(SHORTCUT_SCOPES) as ShortcutScope[];

type Changes = Partial<Record<ShortcutScope, Record<string, string[]>>>;

function actionsOf(scope: ShortcutScope): readonly ShortcutAction[] {
  return SHORTCUT_SCOPES[scope].actions;
}

function stored(): Changes {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(SHORTCUTS_KEY) ?? "{}");
    const out: Changes = {};
    if (typeof all !== "object" || all === null) return out;
    for (const scope of SCOPE_IDS) {
      const of = (all as Record<string, unknown>)[scope];
      if (typeof of !== "object" || of === null) continue;
      const kept: Record<string, string[]> = {};
      for (const a of actionsOf(scope)) {
        const keys = readKeys((of as Record<string, unknown>)[a.id]);
        if (keys) kept[a.id] = keys;
      }
      if (Object.keys(kept).length) out[scope] = kept;
    }
    return out;
  } catch {
    return {};
  }
}

const same = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((k, i) => k === b[i]);

/**
 * The keyboard shortcuts in use, kept on this device: the defaults, with the user's changes on top. A key does one
 * thing in a scope: a changed action's keys win over the defaults of the others, which lose them until it lets go.
 */
export const useShortcutsStore = defineStore("shortcuts", () => {
  const changes = ref<Changes>(stored());

  watch(
    changes,
    (c) => {
      try {
        if (Object.keys(c).length) localStorage.setItem(SHORTCUTS_KEY, JSON.stringify(c));
        else localStorage.removeItem(SHORTCUTS_KEY);
      } catch {
        // storage full or disabled: kept for this session
      }
    },
    { flush: "sync" },
  );

  /** Every action's keys, by scope and id. */
  const inUse = computed(() => {
    const out = {} as Record<ShortcutScope, Record<string, readonly string[]>>;
    for (const scope of SCOPE_IDS) {
      const changed = changes.value[scope] ?? {};
      const taken = new Set(Object.values(changed).flat());
      out[scope] = Object.fromEntries(
        actionsOf(scope).map((a) => [a.id, changed[a.id] ?? a.keys.filter((k) => !taken.has(k))]),
      );
    }
    return out;
  });

  function keys(scope: ShortcutScope, id: string): readonly string[] {
    return inUse.value[scope][id] ?? [];
  }

  /** The action `combo` does in `scope`, or null. */
  function owner(scope: ShortcutScope, combo: string): ShortcutAction | null {
    return actionsOf(scope).find((a) => keys(scope, a.id).includes(combo)) ?? null;
  }

  /**
   * The action of a key press, or null. With Shift held and nothing on that key with Shift, the key alone counts. A
   * held key only repeats the actions that say so.
   */
  function find(scope: ShortcutScope, e: KeyPress & { repeat?: boolean }): ShortcutAction | null {
    const combo = comboOf(e);
    if (!combo) return null;
    const action =
      owner(scope, combo) ??
      (combo.startsWith("Shift+") ? owner(scope, combo.slice("Shift+".length)) : null);
    return action && (!e.repeat || action.repeat) ? action : null;
  }

  function isDefault(scope: ShortcutScope, id: string): boolean {
    const action = actionsOf(scope).find((a) => a.id === id);
    return !action || same(keys(scope, id), action.keys);
  }

  function put(scope: ShortcutScope, of: Record<string, string[]>) {
    const next = { ...changes.value };
    if (Object.keys(of).length) next[scope] = of;
    else delete next[scope];
    changes.value = next;
  }

  /** Gives the action these keys, taking them from any other action of the scope. */
  function setKeys(scope: ShortcutScope, id: string, list: readonly string[]) {
    const mine = [...new Set(list)].slice(0, MAX_KEYS);
    const of: Record<string, string[]> = {};
    for (const [other, ks] of Object.entries(changes.value[scope] ?? {}))
      if (other !== id) of[other] = ks.filter((k) => !mine.includes(k));
    of[id] = mine;
    // An action back on its defaults needs no entry, unless another one's entry takes a default of it
    for (const a of actionsOf(scope)) if (of[a.id] && same(of[a.id], a.keys)) delete of[a.id];
    put(scope, of);
  }

  function reset(scope: ShortcutScope, id: string) {
    const action = actionsOf(scope).find((a) => a.id === id);
    if (action) setKeys(scope, id, action.keys);
  }

  function resetAll(scope: ShortcutScope) {
    put(scope, {});
  }

  return { keys, owner, find, isDefault, setKeys, reset, resetAll };
});
