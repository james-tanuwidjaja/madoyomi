<template>
  <Heading id="madoyomi-doesnt-start-or-keeps-restarting"
    >Madoyomi doesn't start, or keeps restarting</Heading
  >
  <p>
    Madoyomi runs a backend in the background. If it can't start, Madoyomi says why, with
    <Ui>Retry</Ui> and <Ui>Open logs folder</Ui>. If it stops three times or more within 10 minutes,
    a dialog offers the logs too.
  </p>
  <Steps>
    <Step>Click <Ui>Retry</Ui>.</Step>
    <Step
      >If it keeps failing, save the logs (<Ui>Settings &rarr; Backend &rarr; Export logs</Ui>, or
      the files in the log folder) and
      <ExtLink href="https://github.com/james-tanuwidjaja/madoyomi/issues/new/choose"
        >open a bug report</ExtLink
      >.</Step
    >
  </Steps>
  <Shot src="/screenshots/backend-failed.png" alt="The backend could not start" />
  <Heading id="an-extension-or-a-source-fails">An extension or a source fails</Heading>
  <ul>
    <li>Look at <Ui>Extensions &rarr; Updates</Ui>: a newer version may fix it.</li>
    <li>
      Open the source's site in your browser. Sites change, go down or add checks, and an extension
      can only work while its site does.
    </li>
    <li>The error message usually names the source and the HTTP status.</li>
    <li>
      An extension marked <Ui>Untrusted</Ui> isn't run until you trust it; <Ui>Not loaded</Ui> means
      the backend couldn't load it, and its log says why.
    </li>
  </ul>
  <Heading id="a-source-needs-the-hidden-browser">A source needs the hidden browser</Heading>
  <p>
    A few sources only work through a real browser. Madoyomi can run one out of sight for them, but
    it's a 268 MB download that takes about 560 MB on disk, so it's only downloaded when you ask.
  </p>
  <Steps>
    <Step
      >On the source's error, click <Ui>Download the browser</Ui>. The source loads again by itself
      when it's done.</Step
    >
    <Step
      >To remove it, use <Ui>Settings &rarr; Sources &rarr; Turn off and delete</Ui>. Sources that
      need it then stop working. If it was in use, its files go the next time Madoyomi starts.</Step
    >
  </Steps>
  <Heading id="a-video-doesnt-play">A video doesn't play</Heading>
  <p>
    If mpv can't open a video, Madoyomi fetches the videos again once. If it still fails, the video
    picker opens again with the error and the next video selected: try another server or quality.
    <Ui>Settings &rarr; Player</Ui> shows which mpv is used, with a <Ui>Check</Ui> button.
  </p>
  <Heading id="downloads-wait-and-dont-start">Downloads wait and don't start</Heading>
  <p>
    If your download folder is on a drive that is unplugged, downloads wait for it instead of going
    elsewhere. Plug the drive in again, or choose another folder in
    <Ui>Settings &rarr; Downloads</Ui>.
  </p>
  <Heading id="reporting-a-bug">Reporting a bug</Heading>
  <Steps>
    <Step
      ><Ui>Settings &rarr; Backend &rarr; Export logs</Ui> saves a zip of the logs. It holds your
      versions, repos, installed extensions and settings, but not your Windows user name, the app's
      token or passwords. Titles you opened can appear in log lines; your library list is only
      included if you tick the box.</Step
    >
    <Step
      ><ExtLink href="https://github.com/james-tanuwidjaja/madoyomi/issues/new/choose"
        >Open a bug report</ExtLink
      >, fill in the form and attach the zip.</Step
    >
  </Steps>
  <p>
    Please don't include links to extension repos or copyrighted content. For questions, use
    <ExtLink href="https://github.com/james-tanuwidjaja/madoyomi/discussions">Discussions</ExtLink>.
  </p>
  <p>
    Found a security problem? Don't open an issue: report it privately as
    <ExtLink href="https://github.com/james-tanuwidjaja/madoyomi/blob/main/SECURITY.md"
      >SECURITY.md</ExtLink
    >
    explains.
  </p>
  <NextStep to="/guide/faq">Short answers to common questions.</NextStep>
</template>
