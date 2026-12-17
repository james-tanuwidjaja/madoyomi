<template>
  <p>
    Madoyomi can check your library's sources for new episodes and chapters, and remembers what you
    watched and read last.
  </p>
  <Heading id="check-for-new-episodes-and-chapters">Check for new episodes and chapters</Heading>
  <p>
    In <Ui>Library</Ui> (or <Ui>Updates</Ui>), click <Ui>Update library</Ui>. Madoyomi checks the
    source of every title in your library, of both kinds. While it runs, the button shows how far it
    is (<Ui>Checking 6/16&hellip;</Ui>) with <Ui>Stop</Ui>.
  </p>
  <Shot src="/screenshots/library-update.png" alt="Update library while a check runs" />
  <ul>
    <li>
      On a category tab, <Ui>Update (category)</Ui> checks only that category, whatever its update
      setting.
    </li>
    <li>
      In the <Ui>Categories</Ui> dialog, each category's <Ui>Updates</Ui> switch decides whether
      <Ui>Update library</Ui> and the schedule check it.
    </li>
    <li>Titles with something new get a <Ui>new</Ui> badge on their cover until you open them.</li>
  </ul>
  <Heading id="on-a-schedule" :level="3">On a schedule</Heading>
  <p>Under <Ui>Settings &rarr; Updates</Ui>:</p>
  <ul>
    <li>
      <Ui>Check for new episodes and chapters</Ui>: <Ui>Off</Ui> (the default), or every 6, 12 or 24
      hours, while the app runs.
    </li>
    <li>
      <Ui>Skip completed entries</Ui>: titles whose source says they're finished (on by default).
    </li>
    <li>
      <Ui>Skip entries with unwatched or unread items</Ui>: catch up first, then they're checked
      again.
    </li>
    <li><Ui>Skip entries not started</Ui>: nothing watched or read in them yet.</li>
    <li>
      <Ui>Windows notification</Ui>: a notification when a check finds something while Madoyomi is
      in the background.
    </li>
  </ul>
  <Shot src="/screenshots/settings-updates.png" alt="Settings &rarr; Updates" />
  <Heading id="the-updates-page">The Updates page</Heading>
  <p>
    <Ui>Updates</Ui> lists the new episodes or chapters that checks found, newest first and grouped
    by day, for the kind chosen in the sidebar. The badge in the sidebar counts the titles with
    something new.
  </p>
  <ul>
    <li><Ui>Play</Ui> or <Ui>Read</Ui> opens the episode or chapter.</li>
    <li><Ui>Mark all seen</Ui> takes the <Ui>new</Ui> mark off every title.</li>
    <li>If a source couldn't be checked, the page lists it with the error.</li>
  </ul>
  <Shot src="/screenshots/updates.png" alt="The Updates page" />
  <Heading id="history">History</Heading>
  <p>
    <Ui>History</Ui> lists what you watched or read last, grouped by day, with the episode or
    chapter and the time.
  </p>
  <ul>
    <li>
      The button on each row picks up where you left off: <Ui>Resume</Ui> a part-watched episode or
      part-read chapter, <Ui>Next: (episode or chapter)</Ui> after you finished one, or
      <Ui>Watch again</Ui> / <Ui>Read again</Ui> at the end of a title.
    </li>
    <li><Ui>Remove</Ui> takes a title off the history; its watched and read marks stay.</li>
    <li>
      <Ui>Clear all</Ui> empties the history of the kind chosen in the sidebar (it asks first).
    </li>
  </ul>
  <Shot src="/screenshots/history.png" alt="The History page" />
  <NextStep to="/guide/backups">Keep your library safe in one file.</NextStep>
</template>
