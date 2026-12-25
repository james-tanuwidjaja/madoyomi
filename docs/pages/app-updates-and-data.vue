<template>
  <p>
    <Ui>Settings</Ui>, at the bottom left, has a button for each section: General, Updates,
    Downloads and so on. The foot of the page shows Madoyomi's version and whether its backend is
    running.
  </p>
  <Heading id="whats-new">See your version and what's new</Heading>
  <p>
    Madoyomi's version is below <Ui>Settings</Ui> at the bottom left, on every page. Click it to see
    what changed: your version first, then the earlier ones. The versions at the foot of Settings
    and in <Ui>Settings &rarr; General</Ui> open the same list. It works offline;
    <Ui>View on GitHub</Ui> opens your version's release page in the browser.
  </p>
  <Shot src="/screenshots/changelog.png" alt="What's new in Madoyomi, over the library" />
  <p>
    In 1.0.0 the list also tells you about
    <RouterLink to="/guide/new-design">the new design</RouterLink>, and lets you
    <RouterLink to="/guide/new-design#go-back">go back to 0.6.0</RouterLink>.
  </p>
  <Heading id="new-features" :level="3">New features after an update <Unreleased /></Heading>
  <p>
    After an update, a notification in the corner lists the new features. Click one, and Madoyomi
    closes the notification and takes you to it: its setting lights up for a moment.
  </p>
  <Shot src="/screenshots/new-features.png" alt="The notification with the new features" />
  <ul>
    <li>A dot marks each feature you haven't clicked yet.</li>
    <li>
      If you close the notification, <Ui>What's new</Ui> stays at the bottom left with the number of
      features left. Click it to open the notification again. It goes away once you have clicked
      every feature, or chosen <Ui>Mark all as seen</Ui>.
    </li>
    <li>
      A new setting also has a <Ui>New</Ui> badge until you've seen it, and so does the button of
      its section in Settings, as a dot.
    </li>
    <li><Ui>All changes</Ui> opens the whole list.</li>
  </ul>
  <Shot
    src="/screenshots/new-feature-shown.png"
    alt="A new setting lit up after a click on it in the notification"
  />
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
    alt="Settings &rarr; General, with the theme, the colour themes, your own themes, Keep running in the background, Start with Windows and Check for app updates"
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
      and a light version. <Ui>Midnight</Ui>'s dark version is pure black, for OLED screens. Your
      own themes are below the built-in ones.
    </li>
  </ul>
  <p>
    The reader's background is a setting of its own, in the reader's settings (see
    <RouterLink to="/guide/reading-manga#reader-settings">Reading manga</RouterLink>).
  </p>
  <Heading id="make-your-own-theme">Make your own theme</Heading>
  <Steps>
    <Step
      >Open <Ui>Settings &rarr; General</Ui> and choose <Ui>New theme</Ui>, under
      <Ui>Your themes</Ui>. It starts from the colours in use.</Step
    >
    <Step
      >Give it a name, then pick an <Ui>Accent</Ui> (buttons and links) and a <Ui>Background</Ui>:
      click the square, choose one of the colours under it, or type a hex code.</Step
    >
    <Step
      >The whole app shows your colours while you pick. Click <Ui>Dark</Ui> or <Ui>Light</Ui> under
      <Ui>Preview</Ui> to see the app in that mode.</Step
    >
    <Step
      ><Ui>Save theme</Ui> keeps it and uses it. <Ui>Cancel</Ui> goes back to the colours you
      had.</Step
    >
  </Steps>
  <Shot
    src="/screenshots/theme-editor.png"
    alt="The theme editor at the right, with the app behind it in the theme's colours"
  />
  <p>
    You pick two colours and Madoyomi makes the rest, for dark and light. If text or buttons would
    be hard to read, it uses a lighter or darker shade of your colour and tells you so.
  </p>
  <Heading id="advanced-theme-colours" :level="3">More colours</Heading>
  <p>
    <Ui>Advanced</Ui> also has the <Ui>Sidebar</Ui>, <Ui>Menus and dialogs</Ui> and <Ui>Text</Ui>.
    The ones you leave alone follow the page. Turn on
    <Ui>Different colours for dark and light</Ui> to pick each mode's colours on their own: click
    <Ui>Dark</Ui> or <Ui>Light</Ui> under <Ui>Preview</Ui> to switch between them.
  </p>
  <Shot src="/screenshots/theme-editor-advanced.png" alt="The theme editor's Advanced colours" />
  <Heading id="change-or-share-a-theme" :level="3">Change, share or delete a theme</Heading>
  <p>The <Ui>&hellip;</Ui> button on one of your themes has:</p>
  <ul>
    <li><Ui>Edit</Ui> and <Ui>Rename</Ui>: open it in the editor again.</li>
    <li>
      <Ui>Share</Ui>: shows the theme as a short code. <Ui>Copy code</Ui> copies it, to send to
      someone or to use on another PC.
    </li>
    <li>
      <Ui>Delete</Ui>: click it twice. If you were using the theme, Madoyomi goes back to
      <Ui>Default</Ui>.
    </li>
  </ul>
  <p>
    To add a theme from a code, choose <Ui>Import</Ui> next to <Ui>Your themes</Ui>, paste the code
    and choose <Ui>Preview it</Ui>. Nothing is kept until you save it.
  </p>
  <p>
    Your themes stay on this PC and aren't part of a
    <RouterLink to="/guide/backups">backup</RouterLink>, so copy the code of any you want to keep.
  </p>
  <Heading id="keep-running-in-the-background"
    >Keep running in the background <Unreleased
  /></Heading>
  <p>
    Madoyomi can stay open when you close its window, so downloads and
    <RouterLink to="/guide/updates-and-history#on-a-schedule"
      >checks for new episodes and chapters</RouterLink
    >
    go on. The first time you close the window, it asks: <Ui>Quit</Ui>, or
    <Ui>Keep running in the background</Ui>. It remembers your choice.
  </p>
  <Shot
    src="/screenshots/close-question.png"
    alt="The question when you close the window for the first time"
  />
  <ul>
    <li>
      To change it later, use <Ui>Keep running in the background</Ui> under
      <Ui>Settings &rarr; General</Ui>.
    </li>
    <li>
      While it runs in the background, its icon is in the system tray, by the clock. Windows may
      keep it behind the <Ui>^</Ui> arrow there. Click the icon to open the window again, or
      right-click it and choose <Ui>Quit Madoyomi</Ui>. Opening Madoyomi from the Start menu also
      brings the window back.
    </li>
    <li>
      An episode playing in the Madoyomi window pauses when you close it. One in a separate mpv
      window plays on.
    </li>
  </ul>
  <Heading id="start-with-windows">Start with Windows <Unreleased /></Heading>
  <p>
    Turn on <Ui>Start with Windows</Ui> under <Ui>Settings &rarr; General</Ui>, and Madoyomi opens
    in the system tray when you sign in, without its window. Click its icon there to open it.
  </p>
  <ul>
    <li>
      It's a setting of its own: closing the window still quits Madoyomi, unless
      <Ui>Keep running in the background</Ui> is on too.
    </li>
    <li>
      With
      <RouterLink to="/guide/updates-and-history#on-a-schedule"
        >Check when Madoyomi opens</RouterLink
      >
      on, it checks for new episodes and chapters about a minute after you sign in.
    </li>
    <li>
      Windows lists it too, under <Ui>Startup apps</Ui> in Task Manager. Turning it off there also
      turns it off in Madoyomi.
    </li>
  </ul>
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
