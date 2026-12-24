<template>
  <p>
    <Ui>Settings</Ui>, at the bottom left, has a button for each section: General, Updates,
    Downloads and so on. The foot of the page shows Madoyomi's version and whether its backend is
    running.
  </p>
  <Heading id="update-madoyomi">Update Madoyomi</Heading>
  <Heading id="setupexe-installs" :level="3">setup.exe installs</Heading>
  <Steps>
    <Step
      >Open <Ui>Settings &rarr; General</Ui> and turn on <Ui>Check for app updates</Ui> (it's off
      until you turn it on). Madoyomi then looks for a new version each time it starts.
      <Ui>Check now</Ui> next to <Ui>Version</Ui> looks at once.</Step
    >
    <Step
      >When a new version is out, a dialog shows its release notes, with <Ui>Install now</Ui>,
      <Ui>Later</Ui> and <Ui>Skip this version</Ui>.</Step
    >
    <Step
      ><Ui>Install now</Ui> stops playback and downloads, installs the update and opens Madoyomi
      again. Running downloads carry on afterwards.</Step
    >
  </Steps>
  <Shot
    src="/screenshots/settings-general.png"
    alt="Settings &rarr; General, with the theme, the colour themes and Check for app updates"
  />
  <Shot src="/screenshots/app-update.png" alt="The dialog for a new version" />
  <p>Updates are signed: Madoyomi installs one only if its signature checks out.</p>
  <Heading id="msi-installs" :level="3">MSI installs</Heading>
  <p>
    An MSI install doesn't update itself. With <Ui>Check for app updates</Ui> on, Madoyomi tells you
    when a new version is out and opens its release page. Download the new MSI and run it: it
    upgrades in place.
  </p>
  <Heading id="by-hand" :level="3">By hand</Heading>
  <p>
    You can also download the newest installer from the
    <ExtLink href="https://github.com/james-tanuwidjaja/madoyomi/releases/latest"
      >latest release</ExtLink
    >
    and run it over the old one at any time.
  </p>
  <p>Updating never touches your library, settings or downloads.</p>
  <Heading id="change-the-theme">Change the theme</Heading>
  <p>
    <Ui>Settings &rarr; General</Ui> has two choices, and they work together. Both apply at once.
  </p>
  <ul>
    <li>
      <Ui>Theme</Ui>: <Ui>Dark</Ui>, <Ui>Light</Ui>, or <Ui>System</Ui> to follow Windows' light or
      dark mode.
    </li>
    <li>
      <Ui>Colour theme</Ui>: the colours of the buttons, links and backgrounds. Each one has a dark
      and a light version. <Ui>Midnight</Ui>'s dark version is pure black, for OLED screens.
    </li>
  </ul>
  <p>
    The reader's background is a setting of its own, in the reader's settings (see
    <RouterLink to="/guide/reading-manga#reader-settings">Reading manga</RouterLink>).
  </p>
  <Heading id="where-your-data-lives">Where your data lives</Heading>
  <p>
    Your library, settings, extensions, backups, logs and downloads are in
    <code>%APPDATA%\Madoyomi</code> (type it in Explorer's address bar).
    <Ui>Settings &rarr; Backend</Ui> shows the <Ui>Data folder</Ui> and the <Ui>Log folder</Ui>,
    with <Ui>Open logs folder</Ui>.
  </p>
  <Shot src="/screenshots/settings-backend.png" alt="Settings &rarr; Backend" />
  <p>
    The program itself is in <code>%LOCALAPPDATA%\Madoyomi</code> (setup.exe) or
    <code>C:\Program Files\Madoyomi</code> (MSI). Settings &rarr; Downloads can move the downloads
    to a folder of your choice (see <RouterLink to="/guide/downloads">Downloads</RouterLink>).
  </p>
  <Heading id="uninstall">Uninstall</Heading>
  <p>
    Use Windows'
    <Ui>Settings &rarr; Apps &rarr; Installed apps &rarr; Madoyomi &rarr; Uninstall</Ui>.
  </p>
  <ul>
    <li>
      <strong>setup.exe installs:</strong> your data is kept, unless you tick
      <Ui>Delete my library, settings and downloads too</Ui>.
    </li>
    <li><strong>MSI installs:</strong> your data is always kept.</li>
  </ul>
  <p>
    To remove the data by hand afterwards, delete <code>%APPDATA%\Madoyomi</code>, and your
    downloads folder if you moved it. Make a
    <RouterLink to="/guide/backups">backup</RouterLink> first if you might come back.
  </p>
  <NextStep to="/guide/troubleshooting">When something doesn't work.</NextStep>
</template>
