<template>
  <p>
    Choose <Ui>Manga</Ui> at the top, then open a manga from your <Ui>Library</Ui> (or from a source
    in Browse).
  </p>
  <Heading id="open-a-chapter">Open a chapter</Heading>
  <p>On the manga's page:</p>
  <ul>
    <li>
      <Ui>Start reading</Ui> opens the first chapter. Once you've started, it becomes
      <Ui>Continue: Chapter N</Ui>, at the page you reached.
    </li>
    <li>
      Or click any chapter in the list. Read chapters are dimmed; a chapter you're in the middle of
      shows how far you got.
    </li>
  </ul>
  <Shot src="/screenshots/manga-details.png" alt="A manga's page with its chapter list" />
  <p>
    The reader takes the whole window. Its controls lie over the page while you move the mouse, and
    hide when you turn the page or leave the mouse still. A click in the middle of the page, or
    <kbd>M</kbd>, shows or hides them too. The arrow at the top left or <kbd>Esc</kbd> takes you
    back.
  </p>
  <Shot src="/screenshots/reader-single.png" alt="The reader in Single mode, with its controls" />
  <p>Point at a button to see its name and key. From left to right:</p>
  <ul>
    <li>the previous and the next chapter, on the sides you read towards;</li>
    <li>
      start or pause <RouterLink to="#auto-scroll">reading hands-free</RouterLink>, with its speed
      or time beside it: click that to change it;
    </li>
    <li>the page you're on: drag the slider to jump to another;</li>
    <li>
      the four <RouterLink to="#reading-modes">reading modes</RouterLink> and, in Single and Double,
      the reading direction;
    </li>
    <li>
      <Ui>Chapters</Ui>, to open another one, <Ui>Reader settings</Ui> and <Ui>Fullscreen</Ui>.
    </li>
  </ul>
  <Heading id="two-looks" :level="3">Two looks</Heading>
  <p>
    Choose one under <Ui>Look of the reader</Ui> in the reader's settings, or in
    <Ui>Settings &rarr; Reader</Ui>. The player has a choice of its own.
  </p>
  <ul>
    <li>
      <Ui>Over the page</Ui> (the default): the page fills the window, and the controls lie over it
      while you move the mouse.
    </li>
    <li>
      <Ui>Classic</Ui>: the controls have a bar of their own below the page, which is always there.
      In fullscreen it hides until you move the mouse.
    </li>
  </ul>
  <Shot src="/screenshots/reader-classic.png" alt="The same page in the classic look" />
  <Heading id="reading-modes">Reading modes</Heading>
  <p>Pick a mode with the four buttons beside each other, in this order:</p>
  <ul>
    <li><Ui>Single</Ui>: one page at a time.</li>
    <li>
      <Ui>Double</Ui>: two pages side by side, like an open book.
      <Ui>Shift the pairs by one page</Ui>
      is for books whose spreads start on the other side.
    </li>
    <li>
      <Ui>Long Strip (Webtoon)</Ui>: the pages as one long strip that you scroll, one running into
      the next.
    </li>
    <li>
      <Ui>Long Strip (Manga)</Ui>: the same strip with a space between the pages. A two-page spread
      is as tall as the pages around it and wider than the strip, up to the window's width, so its
      text stays readable.
    </li>
  </ul>
  <Shot src="/screenshots/reader-double.png" alt="Double mode" />
  <Shot src="/screenshots/reader-webtoon.png" alt="Long Strip (Webtoon) mode" />
  <p>
    The arrow beside the modes switches the reading direction of Single and Double: right to left,
    or left to right. The mode and direction you pick there are saved for that manga: each manga
    opens the way you read it last.
  </p>
  <p>
    A manga you haven't picked a mode for opens in the mode for manga (Single at first), or, when
    Madoyomi detects it as a webtoon, in the mode for webtoons (Long Strip (Webtoon) at first). You
    can change both modes in the
    <RouterLink to="/guide/reading-manga#reader-settings">reader's settings</RouterLink>.
    <Ui>Webtoon detection</Ui> there says how webtoons are told from manga <Unreleased />. In 1.0.1
    it's the switch <Ui>Detect webtoons automatically</Ui>, which works like <Ui>Basic</Ui>.
  </p>
  <ul>
    <li>
      <Ui>Smart</Ui>, the default: the way the source says the title is read, which also sets the
      direction. Most sources don't say; then a webtoon site counts, then the shape of the title's
      first pages (long strips, or book pages), then its genres. The first time you open a title,
      the reader can take up to 3 seconds longer to look at those pages. It remembers what it saw.
    </li>
    <li>
      <Ui>Basic</Ui>: only the genres Long Strip, Webtoon, Manhwa and Manhua, and the names of
      webtoon sites.
    </li>
    <li><Ui>Off</Ui>: every title opens in the mode for manga.</li>
  </ul>
  <Heading id="turning-pages">Turning pages</Heading>
  <p>
    With the mouse, or with these keys to start with (you can
    <RouterLink to="#keyboard-shortcuts">change them</RouterLink>):
  </p>
  <table>
    <thead>
      <tr>
        <th>To</th>
        <th>Single and Double</th>
        <th>Long Strip (both)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Next page</td>
        <td>
          click the right third (the left third reading right to left), <kbd>&rarr;</kbd> (<kbd
            >&larr;</kbd
          >
          right to left), <kbd>&darr;</kbd>, <kbd>Page Down</kbd>, <kbd>S</kbd>, or the mouse wheel
        </td>
        <td>scroll, <kbd>&darr;</kbd>, <kbd>Page Down</kbd>, <kbd>S</kbd></td>
      </tr>
      <tr>
        <td>Previous page</td>
        <td>
          the other third, the other arrow, <kbd>&uarr;</kbd>, <kbd>Page Up</kbd>,
          <kbd>Shift</kbd>+<kbd>S</kbd>
        </td>
        <td>scroll up, <kbd>&uarr;</kbd>, <kbd>Page Up</kbd>, <kbd>Shift</kbd>+<kbd>S</kbd></td>
      </tr>
      <tr>
        <td>First or last page</td>
        <td><kbd>Home</kbd> / <kbd>End</kbd></td>
        <td><kbd>Home</kbd> / <kbd>End</kbd></td>
      </tr>
      <tr>
        <td>Next or previous chapter</td>
        <td><kbd>]</kbd> / <kbd>[</kbd>, or the buttons</td>
        <td>the same</td>
      </tr>
      <tr>
        <td>Start or pause reading hands-free</td>
        <td><kbd>Space</kbd> or the round button</td>
        <td>the same</td>
      </tr>
      <tr>
        <td>Fullscreen</td>
        <td><kbd>F</kbd> or <Ui>Fullscreen</Ui></td>
        <td>the same</td>
      </tr>
    </tbody>
  </table>
  <Heading id="keyboard-shortcuts" :level="3">Keyboard shortcuts</Heading>
  <p>
    Every key in the table can be changed in <Ui>Settings &rarr; Shortcuts</Ui>, under
    <Ui>Reader</Ui>, as can <kbd>M</kbd> for the controls, <kbd>,</kbd> and <kbd>.</kbd> for the
    hands-free speed and the <RouterLink to="#zoom">zoom</RouterLink> keys.
    <Ui>Change the shortcuts</Ui> in the reader's settings takes you there. It works
    <RouterLink to="/guide/watching-anime#change-a-shortcut">as for the player</RouterLink>, and the
    two lists don't get in each other's way. The keys for the page on the left and on the right
    follow the reading direction by themselves. <kbd>Esc</kbd> always goes a step back: it closes a
    menu, ends the zoom, leaves fullscreen, then the reader.
  </p>
  <Heading id="auto-scroll">Read hands-free</Heading>
  <p>
    Press <kbd>Space</kbd>, or the round button in the controls, to start. Press it again to pause.
  </p>
  <ul>
    <li>
      In both Long Strip modes, auto-scroll moves the strip at the speed you set, in pixels per
      second.
    </li>
    <li>
      In Single and Double, the page timer turns the page after the seconds you set. A page bigger
      than the window scrolls a screen at a time first.
    </li>
  </ul>
  <p>
    <kbd>.</kbd> makes it faster and <kbd>,</kbd> slower, also while it runs; or move the mouse and
    click the speed beside the button for a slider. Madoyomi remembers it. The mouse wheel and the
    keys still work: it goes on from where you moved to. It waits for a page that is still loading
    or that failed, and the screen stays on while it runs.
  </p>
  <p>
    A click in the page pauses it and shows the controls (in Single and Double, a click in the
    middle: the sides still turn the page). Opening the settings, dragging the page slider and
    minimizing the window pause it too.
  </p>
  <p>
    At a chapter's end it waits a moment, then goes on into the next chapter. To stop there instead,
    turn off <Ui>Go on into the next chapter</Ui> in the
    <RouterLink to="/guide/reading-manga#reader-settings">reader's settings</RouterLink>.
  </p>
  <Heading id="zoom">Zoom</Heading>
  <p>In Single and Double:</p>
  <ul>
    <li>
      <Ui>Double-click</Ui> a page to zoom in 2&times; there; double-click again to go back to fit.
    </li>
    <li><kbd>Ctrl</kbd>+mouse wheel zooms about the pointer, up to 4&times;.</li>
    <li>
      <kbd>Ctrl</kbd>+<kbd>=</kbd> zooms in, <kbd>Ctrl</kbd>+<kbd>-</kbd> out, <kbd>Ctrl</kbd>+<kbd
        >0</kbd
      >
      back to fit.
    </li>
    <li>Zoomed in, drag the page (or use the wheel and arrows) to move around.</li>
  </ul>
  <Heading id="your-progress-and-the-next-chapter">Your progress and the next chapter</Heading>
  <p>
    Madoyomi saves the page you're on as you read. Reaching the last page marks the chapter read.
    When you open the chapter again, it starts where you stopped.
  </p>
  <p>
    At the end of a chapter, the reader shows what comes next: click <Ui>Read Chapter N</Ui>, press
    <kbd>]</kbd>, or just keep going (next page, or scroll on) to open the next chapter.
    <Ui>Back to (the manga)</Ui> returns to its page.
  </p>
  <Shot
    src="/screenshots/reader-chapter-end.png"
    alt="The end of a chapter, with the next chapter"
  />
  <Heading id="reader-settings">Reader settings</Heading>
  <p><Ui>Reader settings</Ui> in the controls opens the reader's settings:</p>
  <ul>
    <li>
      <Ui>This manga</Ui>: its own mode and direction, and <Ui>Reset</Ui> to go back to the
      defaults. Under <Ui>Mode</Ui> it says where the mode comes from, such as its pages or a genre
      that made it a webtoon: pick another mode there if that's wrong.
    </li>
    <li>
      <Ui>All manga</Ui>: the <RouterLink to="#two-looks">Look of the reader</RouterLink>,
      <Ui>Webtoon detection</Ui> <Unreleased />, the <Ui>Reading mode for manga</Ui> and the
      <Ui>Reading mode for webtoons</Ui>, the default direction, <Ui>Page fit</Ui> (fit screen,
      width or height, or original size), <Ui>Strip width</Ui> for the Long Strip modes, the
      <Ui>Background</Ui> around the pages, how many <Ui>Pages to preload</Ui>, and the
      <Ui>Auto-scroll speed</Ui>, the <Ui>Page timer</Ui> and
      <Ui>Go on into the next chapter</Ui> for reading hands-free. The same settings are in
      <Ui>Settings &rarr; Reader</Ui>.
    </li>
  </ul>
  <Shot src="/screenshots/reader-settings.png" alt="The reader's settings" />
  <p>
    <Ui>Settings &rarr; Reader</Ui> in the app sets the size of the page cache: chapter pages stay
    on disk, so a chapter opens at once the next time. <Ui>Clear</Ui> empties it. Downloads and
    covers don't count.
  </p>
  <div class="next-steps">
    <NextStep to="/guide/watching-anime"
      >Episodes play in mpv, inside the Madoyomi window or in its own.</NextStep
    >
    <NextStep to="/guide/downloads">Download chapters to read offline.</NextStep>
  </div>
</template>
