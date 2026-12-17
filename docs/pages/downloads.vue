<template>
  <p>
    Download chapters and episodes to read and watch offline. Chapters are saved as CBZ files,
    episodes as video files with their subtitles beside them.
  </p>
  <Heading id="download-from-a-titles-page">Download from a title's page</Heading>
  <p>On an anime's or a manga's page:</p>
  <ul>
    <li>Click <Ui>Download</Ui> next to one episode or chapter.</li>
    <li>
      Or use the <Ui>Download&hellip;</Ui> list above the list: <Ui>Next unwatched episode</Ui> (or
      chapter), the next 5, 10 or 25, or <Ui>All unwatched</Ui> / <Ui>All unread</Ui>.
    </li>
    <li>
      Or tick several with their checkboxes and click <Ui>Download</Ui> in the bar that appears.
    </li>
  </ul>
  <Shot
    src="/screenshots/details-downloads.png"
    alt="Episodes downloading, queued and downloaded on an anime's page"
  />
  <p>
    Each row shows its download: <Ui>Downloading</Ui> with a percentage, <Ui>Queued</Ui>, or
    <Ui>Downloaded</Ui>. <Ui>Cancel</Ui> stops one; <Ui>Retry</Ui> tries a failed one again. To free
    space, select downloaded episodes or chapters and click <Ui>Delete downloads</Ui>.
  </p>
  <p>
    A downloaded episode plays from your disk with <Ui>Play</Ui>; <Ui>Stream&hellip;</Ui> picks a
    video from the source instead. A downloaded chapter opens from your disk in the reader.
  </p>
  <Heading id="the-downloads-page">The Downloads page</Heading>
  <p>
    <Ui>Downloads</Ui> in the sidebar (its badge counts what's downloading or queued) shows the
    queue for the kind chosen in the sidebar:
  </p>
  <ul>
    <li>
      <Ui>Pause</Ui> and <Ui>Resume</Ui> one download, or <Ui>Pause all</Ui> / <Ui>Resume all</Ui>.
    </li>
    <li>
      Reorder the queue with <Ui>&#10514;</Ui> (to the top), <Ui>&uarr;</Ui> and <Ui>&darr;</Ui>.
    </li>
    <li><Ui>Cancel</Ui> removes one from the queue; <Ui>Cancel all</Ui> asks first.</li>
    <li><Ui>Retry failed</Ui> tries every failed download again.</li>
  </ul>
  <p>
    <Ui>Downloaded</Ui> lists the finished ones, with <Ui>Play</Ui> or <Ui>Read</Ui> and
    <Ui>Delete</Ui>. <Ui>Clear list</Ui> only empties this list: the files stay and are still marked
    downloaded.
  </p>
  <Shot src="/screenshots/downloads.png" alt="The Downloads page" />
  <Heading id="download-settings">Download settings</Heading>
  <p>Under <Ui>Settings &rarr; Downloads</Ui>:</p>
  <ul>
    <li>
      <Ui>Downloads at once</Ui>, and <Ui>Downloads at once from one source</Ui>: more is faster,
      but some sites limit how much one visitor fetches.
    </li>
    <li>
      <Ui>Download new episodes and chapters</Ui>: when a library update finds new ones in a
      category whose <Ui>Downloads</Ui> switch is on (in the Library's <Ui>Categories</Ui> dialog),
      they're queued on their own.
    </li>
    <li>
      <Ui>Download ahead</Ui>: <Ui>Off</Ui>, or <Ui>Next 2</Ui>, <Ui>3</Ui>, <Ui>5</Ui> or
      <Ui>10</Ui>. When you open a chapter or play an episode of a title in your library, that many
      of the following unread chapters or unwatched episodes are queued, so the next ones are ready
      offline. Ones already downloaded or in the queue count too and aren't queued again.
    </li>
    <li>
      <Ui>Delete chapters after reading</Ui> and <Ui>Delete episodes after watching</Ui> (both off
      at first): a downloaded chapter is deleted once you've read it to the end in the reader and
      moved on to another chapter or closed the reader; a downloaded episode once it's marked
      watched in the player and playback ends. Bookmarked chapters and episodes are kept, and
      marking one read or watched in the list doesn't delete anything.
    </li>
    <li>
      <Ui>Download folder</Ui>: where the files go: a folder in <code>%APPDATA%\Madoyomi</code> by
      default. <Ui>Change&hellip;</Ui> picks another folder and asks whether to
      <Ui>Move my downloads</Ui> there or <Ui>Start an empty folder</Ui>.
      <Ui>Use the default</Ui> goes back.
    </li>
    <li>
      <Ui>ffmpeg</Ui> and <Ui>yt-dlp</Ui>: the tools that download some videos. Both come with
      Madoyomi; <Ui>Check</Ui> shows their versions.
    </li>
  </ul>
  <Shot src="/screenshots/settings-downloads.png" alt="Settings &rarr; Downloads" />
  <Callout type="note">
    <p>
      If the download folder is on a drive that is unplugged, downloads wait for it instead of going
      elsewhere, and downloaded files can't be opened until it's back. Plug the drive in again, or
      choose another folder.
    </p>
  </Callout>
  <NextStep to="/guide/updates-and-history"
    >Check for new episodes and chapters, and pick up where you left off.</NextStep
  >
</template>
