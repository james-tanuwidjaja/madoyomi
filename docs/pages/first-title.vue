<template>
  <p>
    Once an extension is installed and trusted, its sources appear in <Ui>Browse</Ui>. From a source
    you open titles and add the ones you want to your <Ui>Library</Ui>.
  </p>

  <Heading id="anime-or-manga">Anime or manga</Heading>
  <p>
    The switch at the top left chooses <Ui>Anime</Ui> or <Ui>Manga</Ui>. Library, Updates, History,
    Browse, Extensions and Downloads all follow it, so each kind has its own library, sources and
    extensions. Opening an anime or a manga switches it for you.
  </p>

  <Heading id="browse-a-source">Browse a source</Heading>
  <Steps>
    <Step>
      Open <Ui>Browse</Ui>. Its <Ui>Sources</Ui> tab lists your sources (of the kind chosen at the
      top), grouped by language.
      <ul>
        <li>Click the star to pin a source to the top; click it again to unpin it.</li>
        <li>
          The settings button beside the star opens a source's own settings, if it has any (see
          <RouterLink to="/guide/browse-and-library#source-settings">Source settings</RouterLink>).
        </li>
      </ul>
      <Shot
        src="/screenshots/browse.png"
        alt="Browse, with the sources of the installed extensions"
      />
    </Step>
    <Step>
      Click a source. It opens on its <Ui>Popular</Ui> titles. <Ui>Latest</Ui> shows what was
      updated last, and <Ui>Search</Ui> finds titles by name: type in the search box at the top and
      press <kbd>Enter</kbd>.
      <Shot src="/screenshots/source.png" alt="A source's Popular titles" />
    </Step>
    <Step>
      <Ui>Filters</Ui> opens the source's own filters (genres, status, sort order, and so on).
      Choose them and click <Ui>Apply</Ui>: the results show under <Ui>Search</Ui>, with your search
      text if you typed one. <Ui>Reset</Ui> goes back to the source's defaults, and
      <Ui>Clear filters</Ui>
      next to the tabs drops them.
      <Shot src="/screenshots/source-filters.png" alt="The Filters panel of a source" />
    </Step>
  </Steps>
  <p>Titles already in your library carry an <Ui>In library</Ui> badge.</p>
  <p>
    To look for a title in all your sources at once, see
    <RouterLink to="/guide/browse-and-library#search-all-sources">Search all sources</RouterLink>.
  </p>

  <Heading id="add-a-title-to-your-library">Add a title to your library</Heading>
  <Steps>
    <Step>
      Click a title to open its page: its cover, author, status, genres and description on the left,
      and the list of episodes or chapters on the right.
    </Step>
    <Step>
      Click <Ui>Add to library</Ui>. The button changes to <Ui>In library</Ui>. Point at it and it
      says <Ui>Remove</Ui>: another click takes the title out again.
      <Shot
        src="/screenshots/details-add.png"
        alt="An anime's page before it is added, with Add to library"
      />
    </Step>
  </Steps>
  <p>
    The refresh button (the round arrow) fetches the title's details and its episodes or chapters
    from the source again.
  </p>
  <p>
    That's it: the title is in your <Ui>Library</Ui>. Sort your titles into categories, filter them
    and more in <RouterLink to="/guide/browse-and-library">Your library and sources</RouterLink>.
  </p>

  <div class="next-steps">
    <NextStep to="/guide/reading-manga">Open a chapter in the reader.</NextStep>
    <NextStep to="/guide/watching-anime">Play an episode in mpv.</NextStep>
  </div>
</template>
