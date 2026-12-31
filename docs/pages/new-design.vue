<template>
  <p>
    Madoyomi 1.0.0 has a new design. The whole app looks different from 0.6.0, and some things have
    moved. All new versions build on this design.
  </p>
  <p>
    Updating changes only the app: your library, history, downloads and settings stay as they are.
  </p>
  <Heading id="library">The library</Heading>
  <Compare>
    <Shot src="/screenshots/old-library.png" alt="The library in 0.6.0" caption="0.6.0" />
    <Shot src="/screenshots/library-anime.png" alt="The library in 1.0.0" caption="1.0.0" />
  </Compare>
  <ul>
    <li>
      The sidebar is a slim bar of icons, with <Ui>Help</Ui>, <Ui>Settings</Ui> and Madoyomi's
      version at the bottom.
    </li>
    <li>
      The <Ui>Anime</Ui> / <Ui>Manga</Ui> switch, the search box and the page's main button, such as
      <Ui>Update library</Ui>, are in a bar at the top.
    </li>
    <li>
      The filters are behind the button beside the sort. <Ui>Select</Ui>, <Ui>Categories</Ui> and
      the update of one category are in the <Ui>&hellip;</Ui> menu next to it.
    </li>
  </ul>
  <Heading id="a-titles-page">A title's page</Heading>
  <Compare>
    <Shot src="/screenshots/old-details.png" alt="A manga's page in 0.6.0" caption="0.6.0" />
    <Shot src="/screenshots/manga-details.png" alt="A manga's page in 1.0.0" caption="1.0.0" />
  </Compare>
  <ul>
    <li>
      The cover, the buttons and the description are on the left, and the episodes or chapters on
      the right.
    </li>
    <li>
      To remove a title from your library, point at <Ui>In library</Ui> and click <Ui>Remove</Ui>.
    </li>
    <li>
      The round buttons beside it are for the categories, for moving the title to another source,
      and for refreshing it.
    </li>
  </ul>
  <Heading id="the-reader-and-the-player">The reader and the player</Heading>
  <Compare>
    <Shot src="/screenshots/old-reader.png" alt="The reader in 0.6.0" caption="0.6.0" />
    <Shot src="/screenshots/reader-single.png" alt="The reader in 1.0.0" caption="1.0.0" />
  </Compare>
  <ul>
    <li>
      Both have new controls with icons, which show when you move the mouse, and a list of the
      chapters or episodes.
    </li>
    <li>
      If you'd rather have the controls always in view, choose the <Ui>Classic</Ui> look in
      <Ui>Settings &rarr; Reader</Ui> and <Ui>Settings &rarr; Player</Ui>.
    </li>
    <li>You can change their keyboard shortcuts in <Ui>Settings &rarr; Shortcuts</Ui>.</li>
  </ul>
  <Shot src="/screenshots/reader-classic.png" alt="The reader's Classic look" />
  <Heading id="settings">Settings</Heading>
  <p>
    Settings shows one section at a time, with a button for each at the top. You can also
    <RouterLink to="/guide/app-updates-and-data#make-your-own-theme"
      >make your own colour theme</RouterLink
    >.
  </p>
  <Heading id="go-back">Go back to 0.6.0</Heading>
  <p>
    If you prefer the old design, you can go back to 0.6.0 at any time, also when you never had it.
    0.6.0 won't get new features or fixes, and no security fixes either, so Madoyomi doesn't
    recommend it: a harmful extension, repo or backup can do more damage there.
  </p>
  <Steps>
    <Step>Open <Ui>Settings &rarr; General</Ui>. <Ui>New design</Ui> is at the bottom.</Step>
    <Step
      >Choose <Ui>Go back to 0.6.0&hellip;</Ui>. Madoyomi asks first and says what to know.</Step
    >
    <Step
      >Choose <Ui>Go back to 0.6.0</Ui>. Madoyomi downloads it, closes, and opens again with the old
      design.</Step
    >
  </Steps>
  <Shot src="/screenshots/go-back.png" alt="The question before Madoyomi goes back to 0.6.0" />
  <p>
    If you installed the MSI, Madoyomi opens 0.6.0's release page instead. Download the MSI there,
    close Madoyomi and run it.
  </p>
  <p>After an update from 0.6.0 or older, What's new opens by itself once and offers the same.</p>
  <Shot src="/screenshots/new-design-notice.png" alt="The notice about the new design" />
  <Heading id="before-you-go-back" :level="3">Before you go back</Heading>
  <p>Your library, history, progress and downloads stay as they are. A few things to know:</p>
  <ul>
    <li>
      Turn off <Ui>Start with Windows</Ui> first if you use it. 0.6.0 can't turn it off, and opens
      its window each time you sign in.
    </li>
    <li>0.6.0 can't keep running in the background: closing its window quits it.</li>
    <li>
      0.6.0 can't use your own colour themes and keyboard shortcuts. They are there again when you
      come back.
    </li>
    <li>
      Some settings can be back at their defaults when you come back: the colour theme in use, the
      reader's look and webtoon detection, which local videos are in the library, and whether
      backups include them.
    </li>
    <li>
      Restoring a backup with <Ui>Replace</Ui> in 0.6.0 also takes your local videos out of the
      library and clears their history. The videos are added again when you come back.
    </li>
  </ul>
  <Heading id="come-back" :level="3">Come back to the new design</Heading>
  <p>
    Use <Ui>Settings &rarr; General &rarr; Check now</Ui> in 0.6.0, or install the
    <ExtLink href="https://github.com/james-tanuwidjaja/madoyomi/releases/latest"
      >latest release</ExtLink
    >.
  </p>
  <Heading id="tell-us">Tell us what you don't like</Heading>
  <p>
    <Ui>Tell us why</Ui>, beside <Ui>Go back to 0.6.0&hellip;</Ui>, opens a new discussion on GitHub
    in your browser. Say what you don't like about the new design, so we can make it better. You
    need a GitHub account, others can read what you write, and nothing is sent until you post it.
  </p>
  <NextStep to="/guide/app-updates-and-data">Updates, themes and your data.</NextStep>
</template>
