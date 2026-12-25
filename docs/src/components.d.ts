// The global components of the pages (registered in main.ts), so vue-tsc checks their props in docs/pages/*.vue.
import type Callout from "./components/Callout.vue";
import type Compare from "./components/Compare.vue";
import type ExtLink from "./components/ExtLink.vue";
import type Heading from "./components/Heading.vue";
import type NextStep from "./components/NextStep.vue";
import type Shot from "./components/Shot.vue";
import type Step from "./components/Step.vue";
import type Steps from "./components/Steps.vue";
import type Ui from "./components/Ui.vue";
import type Unreleased from "./components/Unreleased.vue";

declare module "vue" {
  export interface GlobalComponents {
    Callout: typeof Callout;
    Compare: typeof Compare;
    ExtLink: typeof ExtLink;
    Heading: typeof Heading;
    NextStep: typeof NextStep;
    Shot: typeof Shot;
    Step: typeof Step;
    Steps: typeof Steps;
    Ui: typeof Ui;
    Unreleased: typeof Unreleased;
  }
}

export {};
