<template>
  <p>
    Short answers to common questions. Something not working? See
    <RouterLink to="/guide/troubleshooting">Troubleshooting</RouterLink>.
  </p>
  <Heading id="is-madoyomi-free">Is Madoyomi free?</Heading>
  <p>Yes. It's open source, under the MPL-2.0 license.</p>
  <Heading id="does-madoyomi-come-with-any-content-or-extensions"
    >Does Madoyomi come with any content or extensions?</Heading
  >
  <p>
    No. You add the extension repos you choose. Madoyomi doesn't provide, host or endorse extensions
    or content, and the project can't help you find them.
  </p>
  <Heading id="which-extensions-work">Which extensions work?</Heading>
  <p>
    Existing Aniyomi (anime) and Mihon (manga) extensions, unchanged. Most popular ones work. For a
    source behind a Cloudflare check,
    <RouterLink to="/guide/troubleshooting#a-source-is-behind-a-cloudflare-check"
      >open the site once</RouterLink
    >. A few need
    <RouterLink to="/guide/troubleshooting#a-source-needs-the-hidden-browser"
      >the hidden browser</RouterLink
    >, which Madoyomi downloads when you ask.
  </p>
  <Heading id="do-i-need-java-mpv-or-ffmpeg">Do I need Java, mpv or ffmpeg?</Heading>
  <p>No. Madoyomi brings its own Java runtime, mpv, ffmpeg and yt-dlp.</p>
  <Heading id="is-there-a-version-for-linux-macos-android-or-ios"
    >Is there a version for Linux, macOS, Android or iOS?</Heading
  >
  <p>
    Windows only for now. Linux and iOS are on the <RouterLink to="/roadmap">roadmap</RouterLink> as
    ideas still being explored: iOS can't run the backend or the extensions. On Android, use Mihon
    or Aniyomi. Ideas are welcome in
    <ExtLink href="https://github.com/james-tanuwidjaja/madoyomi/discussions">Discussions</ExtLink>.
  </p>
  <Heading id="will-updating-or-uninstalling-delete-my-library"
    >Will updating or uninstalling delete my library?</Heading
  >
  <p>
    Updating never does. Uninstalling keeps your data unless you tick
    <Ui>Delete my library, settings and downloads too</Ui> (setup.exe installs only). See
    <RouterLink to="/guide/app-updates-and-data">App updates, uninstalling and your data</RouterLink
    >.
  </p>
  <Heading id="can-i-bring-my-library-from-mihon-or-aniyomi"
    >Can I bring my library from Mihon or Aniyomi?</Heading
  >
  <p>
    Yes, from a Mihon, Komikku or Aniyomi <code>.tachibk</code> backup:
    <Ui>Settings &rarr; Backup &rarr; Restore from a file&hellip;</Ui>. The manga come in and, from
    an Aniyomi backup, the anime too, and Madoyomi can look for the extensions they need. See
    <RouterLink to="/guide/backups#from-mihon-or-aniyomi">Backups and restore</RouterLink>.
  </p>
  <Heading id="why-does-windows-warn-when-i-install-it"
    >Why does Windows warn when I install it?</Heading
  >
  <p>
    The installers aren't code-signed yet. See
    <RouterLink to="/guide/install#2-get-past-windows-protected-your-pc"
      >Install Madoyomi</RouterLink
    >.
  </p>
  <Heading id="where-are-my-files">Where are my files?</Heading>
  <p>
    In <code>%APPDATA%\Madoyomi</code>, unless you moved the downloads.
    <Ui>Settings &rarr; Backend</Ui> shows the folders.
  </p>
  <Heading id="how-can-i-help">How can I help?</Heading>
  <p>
    Report bugs, suggest ideas in Discussions, or send a pull request:
    <ExtLink href="https://github.com/james-tanuwidjaja/madoyomi/blob/main/CONTRIBUTING.md"
      >CONTRIBUTING.md</ExtLink
    >
    explains how to build and test. Madoyomi also needs a logo.
  </p>
  <NextStep to="/roadmap">What's planned for Madoyomi.</NextStep>
</template>
