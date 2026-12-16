# Browse and build your library

Once an extension is installed and trusted, its sources appear in **Browse**. From a source you open titles and add the ones you want to your **Library**.

## Browse a source

1. Open **Browse**. Its **Sources** tab lists your sources (of the kind chosen in the sidebar), grouped by language.
   - Click **☆** to pin a source to the top; **★** unpins it.
   - **⚙** opens a source's own settings, if it has any (see below).

   ![Browse, with the sources of the installed extensions](/screenshots/browse.png)

2. Click a source. It opens on its **Popular** titles. **Latest** shows what was updated last, and **Search** finds titles by name: type in the search field and press <kbd>Enter</kbd>.
3. **Filters** opens the source's own filters (genres, status, sort order, and so on). Choose them and click **Apply**: the results show under **Search**, with your search text if you typed one. **Reset** goes back to the source's defaults, and **Clear filters** next to the tabs drops them.

   ![A source's Popular titles](/screenshots/source.png)

   ![The Filters panel of a source](/screenshots/source-filters.png)

Titles already in your library carry an **In library** badge.

## Search all sources

To look for a title everywhere at once, type it in the **Search all anime sources** box at the top of **Browse** (it says manga when the sidebar is on manga) and press <kbd>Enter</kbd>.

- Each source gets a row, in the same order as Browse (pinned sources first). A row fills in as soon as its source answers: its titles, **Nothing found**, or an error with **Try again** for that source alone. Up to five sources are asked at a time.
- Anime and manga stay apart: only the sources of the kind chosen in the sidebar are searched. Switch the kind and the same search runs on the other kind's sources.
- **Pinned only** searches just your pinned sources (pin them in Browse with **☆**). **Hide sources with no results** keeps only the rows with titles. Both are remembered, separately for anime and manga.
- Click a source's name to open that source with the same search, to see more results or use its filters.
- Sources that can't be searched yet (untrusted, or not loaded) are listed at the bottom with **Open in Extensions**.

![Searching all anime sources](/screenshots/global-search-anime.png)

## Add a title to your library

1. Click a title to open its page: cover, author, status, genres, description, and the list of episodes or chapters.
2. Click **Add to library**. The page shows **In library**, and the button changes to **Remove from library**.

![An anime's page before it is added, with Add to library](/screenshots/details-add.png)

**Refresh** fetches the title's details and its episodes or chapters from the source again.

## Categories

Categories are tabs in your library, such as "Watching" or "Plan to watch". Every kind has its own.

### Make categories

1. In **Library**, click **Categories**.
2. Type a name under **New category** and click **Add**. Changes are saved at once.
3. Rename, reorder (**↑** **↓**) or **Delete** a category in the same dialog. Its switches choose whether **Update library** checks the category, and whether new episodes or chapters in it are downloaded on their own (see [Downloads](/guide/downloads)).

![The categories dialog](/screenshots/library-categories.png)

Entries in no category are in **Default**.

### Put titles into categories

- On a title's page, click the **Categories** button (it shows **Categories: Watching, Favorites** for example), tick the categories and click **Save**.
- To sort many at once: in **Library**, click **Select**, click the titles, then **Set categories**. **Remove from library** in the same bar removes the selected titles.

![Set categories for one title](/screenshots/category-picker.png)

## Your library

**Library** shows your titles with a tab per category and how many episodes or chapters are left (the number on each cover). Choose the order with **Sort** (date added, date fetched, title, unwatched or unread, last watched or read) and the direction button next to it.

### Search and filters

Above the covers:

- Type in **Search your anime** (or manga) to find titles by name. Every word you type has to be in the title, in any order; capitals and accents don't matter. The search covers the open category tab, and clears when you switch between anime and manga.
- Tick **Show only** filters to narrow the library down: **Unwatched** (or **Unread**) for titles with something left, **Downloaded** for titles with a downloaded episode or chapter, and **Started** for titles you've watched or read. Ticked filters combine, and Madoyomi remembers them, separately for anime and manga.
- **Clear** empties the search and unticks the filters.

![The anime library showing only the unwatched titles you've started](/screenshots/library-filters.png)

**Date fetched** puts the titles with the newest episode or chapter first, by the release date their source gives for it. When a source gives no dates, Madoyomi uses the day it first fetched that episode or chapter. Titles you haven't opened or updated yet have nothing to go by and come last. Point at a cover to see its date.

![The anime library with its categories](/screenshots/library-anime.png)

## Move a title to another source

When a source stops working, or another source has a title sooner or in better quality, move the title there. Madoyomi brings along what you've done with it, as Mihon and Aniyomi do.

### One title

1. Open the title's page from your **Library** and click **Migrate**.
2. Madoyomi searches your other sources of the same kind for the title, in Browse's order (pinned sources first). To look for another name, edit the text and press <kbd>Enter</kbd>. **Pinned only** and **Hide sources with no results** work as in [Search all sources](#search-all-sources).

   ![Searching the other sources for a title to migrate](/screenshots/migrate-search.png)

3. Click the matching title. A dialog asks what to carry over:
   - **Progress**: watched or read marks, bookmarks and where you stopped, matched by episode or chapter number. Everything up to the furthest episode or chapter you finished is marked too.
   - **Categories**: the categories the old title is in.
   - **History**: when you last watched or read the matched episodes or chapters.
   - **Delete the old downloads**: deletes what you downloaded from the old source. Off by default.

   Madoyomi remembers your choices for next time.

4. Click **Migrate** to replace the old title in your library, or **Copy** to keep both. Madoyomi first fetches the new title's episodes or chapters from its source. If that fails, nothing changes. When it's done, the new title's page opens.

![The migrate dialog, with what to carry over](/screenshots/migrate-dialog.png)

Nothing is taken away from the new title: what you've already marked there stays. An anime split into seasons keeps its progress in its seasons, so migrate each season from its own page.

### Several titles at once

1. In **Browse**, click the **Migrate** tab. It lists the sources your library's titles come from, with how many each has. A source whose extension isn't installed any more is listed as **Source not installed**.

   ![The Migrate tab, with the sources of your library's titles](/screenshots/migrate-sources.png)

2. Click a source. Tick the titles to move (all of them are ticked at first) and the sources to search (your pinned sources, or all of them when none are pinned).
3. Click **Find matches**. Each title is searched on those sources in order and gets the first result whose title is close. When no title is close, it gets the first result found, marked **Check this match**, or **No match found**.
4. On a row, **Change** picks another match with the same search as for one title, and **Skip** leaves the title out.

   ![Matches found for the titles of a source](/screenshots/migrate-review.png)

5. Click **Migrate…**, choose what to carry over, then **Migrate all** or **Copy all**. The titles move one after the other. A row that fails says why: click **Migrate…** again to retry it.

## Source settings

Some sources have settings of their own, such as the video quality, a language or a mirror site. Open them from **⚙** in Browse, **Settings** on the source's page, or **Settings → Anime source settings** (or Manga). Changes are saved as you make them.

![A source's own settings](/screenshots/source-settings.png)

Next: [read manga](/guide/reading-manga) or [watch anime](/guide/watching-anime).
