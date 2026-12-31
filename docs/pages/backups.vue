<template>
  <p>
    A backup keeps your library in one file, to move it to another PC or to get it back after a
    reinstall.
  </p>
  <Heading id="what-a-backup-holds">What a backup holds</Heading>
  <p>
    Both kinds' library, categories, progress and history, your repos, the certificates you trusted,
    the list of extensions you installed (not their files), the source settings and Madoyomi's
    settings. <strong>Not</strong> the downloads or
    <RouterLink to="/guide/watching-anime#your-own-videos">your own video files</RouterLink>.
  </p>
  <p>
    Backups are <code>.madoyomi-backup</code> files in the backup folder,
    <code>%APPDATA%\Madoyomi\backups</code> unless you move your data.
  </p>
  <Heading id="back-up-now-or-on-a-schedule">Back up now or on a schedule</Heading>
  <p>Open <Ui>Settings &rarr; Backup</Ui>:</p>
  <ul>
    <li><Ui>Back up now</Ui> saves a backup at once and shows its name and size.</li>
    <li>
      <Ui>Automatic backups</Ui>: <Ui>Off</Ui> (the default), <Ui>Every day</Ui> or
      <Ui>Every week</Ui>, while the app runs. The next time shows under it.
    </li>
    <li>
      <Ui>Keep the last</Ui>: how many automatic backups to keep (7 by default). Older automatic
      backups are deleted; the ones you made yourself are kept.
    </li>
    <li>
      <Ui>Include local videos</Ui>: off by default,
      <RouterLink to="#local-videos">see below</RouterLink>.
    </li>
    <li><Ui>Backup folder</Ui>, with <Ui>Show in Explorer</Ui>.</li>
  </ul>
  <Shot
    src="/screenshots/settings-backup.png"
    alt="Settings &rarr; Backup, with the backup files"
  />
  <p>
    To keep a backup somewhere safe, copy the file out of the backup folder (<Ui>Show</Ui> next to
    it opens Explorer there).
  </p>
  <Heading id="local-videos" :level="3">Your local videos</Heading>
  <p>
    Backups leave
    <RouterLink to="/guide/watching-anime#your-own-videos">your own videos</RouterLink> out: on
    another PC you choose your folders again, and the titles are back by themselves, but unwatched.
    To keep what you watched and where you stopped, turn on <Ui>Include local videos</Ui>. Backups
    made after that also hold the folders, the titles and your progress, but never the video files.
    After restoring one on another PC, tick the backup's folders or choose them again under
    <Ui>Settings &rarr; Local videos</Ui> <Unreleased />; up to 1.1.0 they come from the backup.
    Restoring a backup without them, <Ui>Replace</Ui> too, leaves the local videos here as they are.
  </p>
  <Heading id="restore-a-backup">Restore a backup</Heading>
  <Steps>
    <Step
      >In <Ui>Settings &rarr; Backup</Ui>, click <Ui>Restore&hellip;</Ui> next to a backup, or
      <Ui>Restore from a file&hellip;</Ui> to pick one anywhere on your PC.</Step
    >
    <Step
      >Madoyomi reads the backup and shows what's in it: how many anime, manga, episodes, chapters
      and history entries, and its settings.</Step
    >
    <Step
      >Choose how to restore:
      <ul>
        <li>
          <Ui>Merge</Ui> (the default) keeps what is already here and adds the backup's. Watched and
          read marks are kept from both; the newer position wins.
        </li>
        <li>
          <Ui>Replace</Ui> makes the library, categories, progress and history the backup's. Titles
          it doesn't have leave the library; nothing is deleted.
        </li>
      </ul>
    </Step>
    <Step
      >Tick what to restore: the library, the settings, and under <Ui>Extensions and trust</Ui> the
      repos to add, the certificates to trust and the extensions to reinstall.</Step
    >
    <Step
      >Click <Ui>Restore</Ui> (<Ui>Trust and restore</Ui> if you ticked repos or certificates). The
      progress shows in Settings &rarr; Backup.</Step
    >
  </Steps>
  <Shot src="/screenshots/backup-restore.png" alt="The restore dialog" />
  <p>
    A restore keeps the programs and folders chosen on this PC: mpv, ffmpeg, yt-dlp, the downloads
    folder and the folders of your own videos. If the backup has other ones, the dialog lists them
    under <Ui>Programs and folders named in the backup</Ui>. Only tick that for a backup you made
    yourself. <Unreleased /> Up to 1.1.0, restoring the settings takes them from the backup.
  </p>
  <Callout type="warning" title="Extensions are programs with full access to this PC.">
    <p>
      The restore asks again before it adds a repo or trusts a certificate. Keep ticked only what
      you trusted before. An extension whose certificate isn't trusted is installed but doesn't run
      until you trust it (see
      <RouterLink to="/guide/extensions#the-trust-prompt">the trust prompt</RouterLink>).
    </p>
  </Callout>
  <Heading id="from-mihon-or-aniyomi">From Mihon or Aniyomi</Heading>
  <p>
    Madoyomi can read a Mihon, Komikku or Aniyomi backup (<code>.tachibk</code>): click
    <Ui>Restore from a file&hellip;</Ui> and pick it. Its library comes in: the manga and, from an
    Aniyomi backup, the anime too (with their seasons), with their categories, chapters and
    episodes, what you read and watched, where you stopped, bookmarks and history. Settings and
    trackers in such a backup aren't read.
  </p>
  <p>
    The sources your titles need and Madoyomi doesn't have are listed under
    <Ui>Sources not installed here</Ui>. The backup doesn't say which extensions they came from, but
    Madoyomi can look for them:
  </p>
  <Steps>
    <Step
      >Under <Ui>Extensions and trust</Ui>, the repos in the backup are listed with nothing ticked.
      Tick only those you know and trust.</Step
    >
    <Step
      >Click <Ui>Find extensions</Ui>. Madoyomi looks in the repos you added before and in the ones
      you ticked. It doesn't contact any other repo in the backup.</Step
    >
    <Step
      >Tick the extensions to install. Those from repos you had already added start ticked. When two
      repos have the same one, it comes from the repo you added, or else the newest version is
      taken.</Step
    >
    <Step
      >Click <Ui>Restore</Ui> (<Ui>Trust and restore</Ui> if you ticked a repo). The ticked repos
      are added, their extensions installed and the library restored.</Step
    >
  </Steps>
  <Shot
    src="/screenshots/backup-extensions.png"
    alt="The restore dialog of an Aniyomi backup, with the extensions it found"
  />
  <p>
    A repo whose signing key isn't the one in the backup any more isn't added, and Madoyomi says so.
    Titles whose source wasn't found still come back: install an extension for that source later and
    they open again.
  </p>
  <NextStep to="/guide/app-updates-and-data"
    >Update Madoyomi, uninstall it, and where your data lives.</NextStep
  >
</template>
