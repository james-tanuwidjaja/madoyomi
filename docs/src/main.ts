import { createApp } from "vue";
import App from "./App.vue";
import { router } from "./router";
import "../../app/src/styles/tokens.css";
import "./site.css";

createApp(App).use(router).mount("#app");
