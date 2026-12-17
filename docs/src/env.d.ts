/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

declare module "*.md" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent;
  export default component;
}

/** The search index and outlines, built from the pages (vite.config.ts). */
declare module "virtual:docs-index" {
  // The shape of Section in src/extract.ts (an ambient module can't import a relative one)
  const sections: {
    page: string;
    heading: string | null;
    level: number;
    path: string;
    text: string;
  }[];
  export default sections;
}

/** Each screenshot's size in pixels, by file name (vite.config.ts). */
declare module "virtual:shot-sizes" {
  const sizes: Record<string, [number, number]>;
  export default sizes;
}
