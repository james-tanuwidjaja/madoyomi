import { createApp } from "vue";
import { createPinia } from "pinia";
import { VueQueryPlugin } from "@tanstack/vue-query";

import App from "./App.vue";
import { router } from "./router";
import { createQueryClient, startRealtime } from "./api/realtime";
import { useBackgroundStore } from "./stores/background";
import { useChangelogStore } from "./stores/changelog";
import { useThemeStore } from "./stores/theme";
import { installUiErrorLog } from "./utils/uiLog";
import "./styles/main.css";

const queryClient = createQueryClient();
const app = createApp(App).use(createPinia()).use(router).use(VueQueryPlugin, { queryClient });
// The version, and what's new after an update
void useChangelogStore().start();
// The question when the window is closed, and what pauses when it goes to the tray
void useBackgroundStore().start();
// Uncaught errors into the shell's sidecar.log (Export logs)
installUiErrorLog(app);
// After Pinia: it follows the backend store, and fills the events store.
startRealtime({ queryClient });
// The theme is already on <html> (index.html); the store keeps it in step with Settings.
useThemeStore();
app.mount("#app");
