import { shallowRef, type InjectionKey, type ShallowRef } from "vue";

/** The parts of the shell's top bar a page can fill (components/ShellSlot.vue): the search box, and its actions. */
export type ShellSlotName = "search" | "actions";

/** Where each part goes: AppShell's elements, null until it is mounted. */
export type ShellSlots = Record<ShellSlotName, ShallowRef<HTMLElement | null>>;

export const shellSlotsKey: InjectionKey<ShellSlots> = Symbol("shell slots");

export function createShellSlots(): ShellSlots {
  return {
    search: shallowRef<HTMLElement | null>(null),
    actions: shallowRef<HTMLElement | null>(null),
  };
}
