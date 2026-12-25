import { createApp } from "vue";
import App from "./App.vue";
import { router } from "./router";
import Callout from "./components/Callout.vue";
import Compare from "./components/Compare.vue";
import ExtLink from "./components/ExtLink.vue";
import Heading from "./components/Heading.vue";
import NextStep from "./components/NextStep.vue";
import Shot from "./components/Shot.vue";
import Step from "./components/Step.vue";
import Steps from "./components/Steps.vue";
import Ui from "./components/Ui.vue";
import Unreleased from "./components/Unreleased.vue";
import "../../app/src/styles/tokens.css";
import "./site.css";

// The components the pages (docs/pages/*.vue) use without importing them; typed in components.d.ts.
createApp(App)
  .use(router)
  .component("Callout", Callout)
  .component("Compare", Compare)
  .component("ExtLink", ExtLink)
  .component("Heading", Heading)
  .component("NextStep", NextStep)
  .component("Shot", Shot)
  .component("Step", Step)
  .component("Steps", Steps)
  .component("Ui", Ui)
  .component("Unreleased", Unreleased)
  .mount("#app");
