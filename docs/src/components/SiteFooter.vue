<script setup lang="ts">
import { RouterLink } from "vue-router";
import { LATEST_RELEASE, REPO } from "../pages";

const year = new Date().getFullYear();
</script>

<template>
  <footer class="site-footer">
    <div class="footer-inner">
      <div class="footer-about">
        <RouterLink to="/" class="footer-brand">Madoyomi</RouterLink>
        <p>
          Anime and manga on Windows 11. Madoyomi doesn't host, ship or provide any content or
          extensions, and it comes with no repos.
        </p>
        <p>&copy; {{ year }} Madoyomi contributors &middot; MPL-2.0</p>
      </div>
      <nav aria-label="Guide" class="footer-col">
        <p class="footer-title">Guide</p>
        <RouterLink to="/guide/install">Get started</RouterLink>
        <RouterLink to="/guide">User guide</RouterLink>
        <RouterLink to="/guide/faq">FAQ</RouterLink>
        <RouterLink to="/guide/troubleshooting">Troubleshooting</RouterLink>
      </nav>
      <nav aria-label="Project" class="footer-col">
        <p class="footer-title">Project</p>
        <a :href="LATEST_RELEASE" target="_blank" rel="noopener">Download</a>
        <RouterLink to="/changelog">Changelog</RouterLink>
        <RouterLink to="/roadmap">Roadmap</RouterLink>
        <a :href="REPO" target="_blank" rel="noopener">GitHub</a>
      </nav>
      <nav aria-label="Community" class="footer-col">
        <p class="footer-title">Community</p>
        <a :href="`${REPO}/discussions`" target="_blank" rel="noopener">Discussions</a>
        <a :href="`${REPO}/issues/new/choose`" target="_blank" rel="noopener">Report a bug</a>
        <a :href="`${REPO}/blob/main/SECURITY.md`" target="_blank" rel="noopener">Security</a>
      </nav>
    </div>
  </footer>
</template>
