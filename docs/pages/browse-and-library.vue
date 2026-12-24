<template>
  <p>
    Once you know how to
    <RouterLink to="/guide/first-title">browse a source and add a title</RouterLink>, this page
    covers the rest: searching all your sources at once, sorting your library into categories,
    finding titles in it, and moving titles to another source.
  </p>
  <Heading id="search-all-sources">Search all sources</Heading>
  <p>
    To look for a title everywhere at once, type it in the <Ui>Search all anime sources</Ui> box at
    the top of <Ui>Browse</Ui> (it says manga when the switch is on manga) and press
    <kbd>Enter</kbd>.
  </p>
  <ul>
    <li>
      Each source gets a row, in the same order as Browse (pinned sources first). A row fills in as
      soon as its source answers: its titles, <Ui>Nothing found</Ui>, or an error with
      <Ui>Try again</Ui> for that source alone. Up to five sources are asked at a time.
    </li>
    <li>
      Anime and manga stay apart: only the sources of the kind chosen at the top are searched.
      Switch the kind and the same search runs on the other kind's sources.
    </li>
    <li>
      <Ui>Pinned only</Ui> searches just your pinned sources (pin them in Browse with the star).
      <Ui>Hide sources with no results</Ui> keeps only the rows with titles. Both are remembered,
      separately for anime and manga.
    </li>
    <li>
      Click a source's name to open that source with the same search, to see more results or use its
      filters.
    </li>
    <li>
      Sources that can't be searched yet (untrusted, or not loaded) are listed at the bottom with
      <Ui>Open in Extensions</Ui>.
    </li>
  </ul>
  <Shot src="/screenshots/global-search-anime.png" alt="Searching all anime sources" />
  <Heading id="categories">Categories</Heading>
  <p>
    Categories are tabs in your library, such as &quot;Watching&quot; or &quot;Plan to watch&quot;.
    Every kind has its own.
  </p>
  <Heading id="make-categories" :level="3">Make categories</Heading>
  <Steps>
    <Step>In <Ui>Library</Ui>, open the <Ui>&hellip;</Ui> menu and click <Ui>Categories</Ui>.</Step>
    <Step
      >Type a name under <Ui>New category</Ui> and click <Ui>Add</Ui>. Changes are saved at
      once.</Step
    >
    <Step
      >Move a category up or down, rename it (the pencil) or delete it (the bin) in the same panel.
      Its checkboxes choose whether <Ui>Update library</Ui> checks the category, and whether new
      episodes or chapters in it are downloaded on their own (see
      <RouterLink to="/guide/downloads">Downloads</RouterLink>).</Step
    >
  </Steps>
  <Shot src="/screenshots/library-categories.png" alt="The categories panel" />
  <p>Entries in no category are in <Ui>Default</Ui>.</p>
  <Heading id="put-titles-into-categories" :level="3">Put titles into categories</Heading>
  <ul>
    <li>
      On a title's page, click the folder button under its name (point at it to see the categories
      the title is in), tick the categories and click <Ui>Save</Ui>.
    </li>
    <li>
      To sort many at once: in <Ui>Library</Ui>, open the <Ui>&hellip;</Ui> menu, click
      <Ui>Select</Ui>, click the titles, then <Ui>Set categories</Ui>.
      <Ui>Remove from library</Ui> in the same bar removes the selected titles.
    </li>
  </ul>
  <Shot src="/screenshots/category-picker.png" alt="Set categories for one title" />
  <Heading id="your-library">Your library</Heading>
  <p>
    <Ui>Library</Ui> shows your titles with a tab per category and how many episodes or chapters are
    left (the number on each cover). Choose the order in the list at the right (date added, date
    fetched, title, unwatched or unread, last watched or read), and turn it around with the arrow
    button next to it.
  </p>
  <Heading id="search-and-filters" :level="3">Search and filters</Heading>

  <ul>
    <li>
      Type in <Ui>Search your anime</Ui> (or manga) at the top to find titles by name. Every word
      you type has to be in the title, in any order; capitals and accents don't matter. The search
      covers the open category tab, and clears when you switch between anime and manga.
    </li>
    <li>
      Tick filters under the filter button, at the right of the tabs, to narrow the library down:
      <Ui>Unwatched</Ui> (or <Ui>Unread</Ui>) for titles with something left,
      <Ui>Downloaded</Ui> for titles with a downloaded episode or chapter, and <Ui>Started</Ui> for
      titles you've watched or read. Ticked filters combine, and Madoyomi remembers them, separately
      for anime and manga. A dot on the button says that some are on.
    </li>
    <li><Ui>Clear</Ui> empties the search and unticks the filters.</li>
  </ul>
  <Shot
    src="/screenshots/library-filters.png"
    alt="The filters of the anime library, showing only the unwatched titles you've started"
  />
  <p>
    <Ui>Date fetched</Ui> puts the titles with the newest episode or chapter first, by the release
    date their source gives for it. When a source gives no dates, Madoyomi uses the day it first
    fetched that episode or chapter. Titles you haven't opened or updated yet have nothing to go by
    and come last. Point at a cover to see its date.
  </p>
  <Shot src="/screenshots/library-anime.png" alt="The anime library with its categories" />
  <Heading id="move-a-title-to-another-source">Move a title to another source</Heading>
  <p>
    When a source stops working, or another source has a title sooner or in better quality, move the
    title there. Madoyomi brings along what you've done with it, as Mihon and Aniyomi do.
  </p>
  <Heading id="one-title" :level="3">One title</Heading>
  <Steps>
    <Step
      ><p>
        Open the title's page from your <Ui>Library</Ui> and click the button with the two arrows
        (<Ui>Migrate</Ui>).
      </p>
    </Step>
    <Step
      ><p>
        Madoyomi searches your other sources of the same kind for the title, in Browse's order
        (pinned sources first). To look for another name, edit the text and press <kbd>Enter</kbd>.
        <Ui>Pinned only</Ui> and <Ui>Hide sources with no results</Ui> work as in
        <a href="#search-all-sources">Search all sources</a>.
      </p>
      <Shot
        src="/screenshots/migrate-search.png"
        alt="Searching the other sources for a title to migrate"
      />
    </Step>
    <Step
      ><p>Click the matching title. A dialog asks what to carry over:</p>
      <ul>
        <li>
          <Ui>Progress</Ui>: watched or read marks, bookmarks and where you stopped, matched by
          episode or chapter number. Everything up to the furthest episode or chapter you finished
          is marked too.
        </li>
        <li><Ui>Categories</Ui>: the categories the old title is in.</li>
        <li><Ui>History</Ui>: when you last watched or read the matched episodes or chapters.</li>
        <li>
          <Ui>Delete the old downloads</Ui>: deletes what you downloaded from the old source. Off by
          default.
        </li>
      </ul>
      <p>Madoyomi remembers your choices for next time.</p>
    </Step>
    <Step
      ><p>
        Click <Ui>Migrate</Ui> to replace the old title in your library, or <Ui>Copy</Ui> to keep
        both. Madoyomi first fetches the new title's episodes or chapters from its source. If that
        fails, nothing changes. When it's done, the new title's page opens.
      </p>
    </Step>
  </Steps>
  <Shot src="/screenshots/migrate-dialog.png" alt="The migrate dialog, with what to carry over" />
  <p>
    Nothing is taken away from the new title: what you've already marked there stays. An anime split
    into seasons keeps its progress in its seasons, so migrate each season from its own page.
  </p>
  <Heading id="several-titles-at-once" :level="3">Several titles at once</Heading>
  <Steps>
    <Step
      ><p>
        In <Ui>Browse</Ui>, click the <Ui>Migrate</Ui> tab. It lists the sources your library's
        titles come from, with how many each has. A source whose extension isn't installed any more
        is listed as <Ui>Source not installed</Ui>.
      </p>
      <Shot
        src="/screenshots/migrate-sources.png"
        alt="The Migrate tab, with the sources of your library's titles"
      />
    </Step>
    <Step
      ><p>
        Click a source. Tick the titles to move (all of them are ticked at first) and the sources to
        search (your pinned sources, or all of them when none are pinned).
      </p>
    </Step>
    <Step
      ><p>
        Click <Ui>Find matches</Ui>. Each title is searched on those sources in order and gets the
        first result whose title is close. When no title is close, it gets the first result found,
        marked <Ui>Check this match</Ui>, or <Ui>No match found</Ui>.
      </p>
    </Step>
    <Step
      ><p>
        On a row, <Ui>Change</Ui> picks another match with the same search as for one title, and
        <Ui>Skip</Ui> leaves the title out.
      </p>
      <Shot src="/screenshots/migrate-review.png" alt="Matches found for the titles of a source" />
    </Step>
    <Step
      ><p>
        Click <Ui>Migrate&hellip;</Ui>, choose what to carry over, then <Ui>Migrate all</Ui> or
        <Ui>Copy all</Ui>. The titles move one after the other. A row that fails says why: click
        <Ui>Migrate&hellip;</Ui> again to retry it.
      </p>
    </Step>
  </Steps>
  <Heading id="source-settings">Source settings</Heading>
  <p>
    Some sources have settings of their own, such as the video quality, a language or a mirror site.
    Open them from the settings button of the source in Browse, <Ui>Settings</Ui> on the source's
    page, or <Ui>Settings &rarr; Sources</Ui>. Changes are saved as you make them.
  </p>
  <Shot src="/screenshots/source-settings.png" alt="A source's own settings" />
  <div class="next-steps">
    <NextStep to="/guide/reading-manga">The reader's modes, keys and settings.</NextStep>
    <NextStep to="/guide/watching-anime"
      >Playing episodes, the video picker and the player.</NextStep
    >
  </div>
</template>
