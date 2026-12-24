<script setup lang="ts">
import { LATEST_RELEASE } from "../src/pages";

/** The version the guide describes: the repo's VERSION, the newest release. */
const version = __APP_VERSION__;
</script>

<template>
  <section class="home-banner">
    <Callout type="note" title="Wanted: a logo." data-testid="logo-call">
      <p>
        Madoyomi doesn't have a logo yet; the app still uses Tauri's default icon. If you'd like to
        design one, say hello in
        <ExtLink href="https://github.com/james-tanuwidjaja/madoyomi/discussions/categories/ideas"
          >Discussions &rarr; Ideas</ExtLink
        >. It's needed as the app and installer icon (it has to read well at 16 px), on the release
        page, at the top of the README and on this site.
      </p>
    </Callout>
  </section>

  <section class="hero">
    <div class="hero-text">
      <h1 class="hero-title">Madoyomi</h1>
      <p class="hero-tagline">
        Anime and manga on your Windows desktop, from the extensions you choose.
      </p>
      <p class="hero-lead">
        Madoyomi is a Windows 11 app for anime and manga. It runs existing Aniyomi (anime) and Mihon
        (manga) extensions unchanged: you add the extension repos you choose, install their
        extensions, and then browse, read, watch and download from your desktop.
      </p>
      <div class="hero-actions">
        <RouterLink to="/guide/install" class="btn primary">Get started</RouterLink>
        <RouterLink to="/guide/faq" class="btn">FAQ</RouterLink>
      </div>
      <div class="release" data-testid="release">
        <div>
          <p class="release-label">Latest version</p>
          <p class="release-version">
            {{ version }}
            <RouterLink to="/changelog" class="release-notes">What's new</RouterLink>
          </p>
          <p class="release-req">Windows 11, 64-bit. Nothing else to install.</p>
        </div>
        <a class="btn primary" :href="LATEST_RELEASE" target="_blank" rel="noopener">Download</a>
      </div>
    </div>
    <Shot
      class="hero-shot"
      src="/screenshots/library-anime.png"
      alt="The Madoyomi library, with category tabs and cover art"
      eager
    />
  </section>

  <section class="features" aria-labelledby="features-title">
    <h2 id="features-title" class="section-title">What it does</h2>
    <ul class="feature-grid">
      <li>
        <RouterLink to="/guide/add-a-repo" class="feature">
          <strong>Repos and extensions</strong>
          <span
            >Add the Aniyomi (anime) and Mihon (manga) repos you choose, then install, update and
            trust their extensions.</span
          >
        </RouterLink>
      </li>
      <li>
        <RouterLink to="/guide/browse-and-library" class="feature">
          <strong>Library with categories</strong>
          <span
            >A library per kind, with category tabs, search, filters, sorts and unread or unwatched
            badges.</span
          >
        </RouterLink>
      </li>
      <li>
        <RouterLink to="/guide/reading-manga" class="feature">
          <strong>The reader</strong>
          <span
            >Single page, double page or a long strip, with zoom, saved progress, the next chapter
            following on, a mode per manga, and shortcuts you can change.</span
          >
        </RouterLink>
      </li>
      <li>
        <RouterLink to="/guide/watching-anime" class="feature">
          <strong>Playback in mpv</strong>
          <span
            >Inside the Madoyomi window with its own controls, or in a separate mpv window. Resume,
            subtitle and audio tracks, and the next episode starting by itself.</span
          >
        </RouterLink>
      </li>
      <li>
        <RouterLink to="/guide/downloads" class="feature">
          <strong>Downloads</strong>
          <span
            >Chapters as CBZ files and episodes as video files with their subtitles, to read and
            watch offline.</span
          >
        </RouterLink>
      </li>
      <li>
        <RouterLink to="/guide/backups" class="feature">
          <strong>Backups</strong>
          <span
            >Your library, progress, history, repos, extensions and settings in one file, now or on
            a schedule. Restores Mihon and Aniyomi backups too.</span
          >
        </RouterLink>
      </li>
    </ul>
  </section>

  <section class="home-notes">
    <Callout type="note" title="Madoyomi ships no content or repos.">
      <p>
        Madoyomi doesn't host, ship or provide any content or extensions, and it comes with no
        repos. You add repos yourself and are responsible for the sources you use.
      </p>
    </Callout>
  </section>

  <section class="home-help" aria-labelledby="help-title">
    <h2 id="help-title" class="section-title">Get help</h2>
    <ul class="help-links">
      <li>
        <RouterLink to="/guide/troubleshooting">Troubleshooting</RouterLink>: when something doesn't
        work.
      </li>
      <li><RouterLink to="/guide/faq">FAQ</RouterLink>: short answers to common questions.</li>
      <li>
        <ExtLink href="https://github.com/james-tanuwidjaja/madoyomi/discussions"
          >Discussions</ExtLink
        >: questions and ideas.
      </li>
      <li>
        <ExtLink href="https://github.com/james-tanuwidjaja/madoyomi/issues/new/choose"
          >Report a bug</ExtLink
        >
        or see what's coming on the <RouterLink to="/roadmap">roadmap</RouterLink>.
      </li>
    </ul>
  </section>
</template>
