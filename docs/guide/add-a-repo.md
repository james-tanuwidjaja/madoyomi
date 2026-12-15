# Add an extension repo

A repo (repository) is a list of extensions, published by whoever makes them. Madoyomi reads the same repos as Aniyomi (anime) and Mihon (manga). It comes with none: you add the ones you choose.

> Only add repos you trust. Adding a repo trusts its signing key, so its extensions can be installed and run without another prompt, and an extension runs on your PC with your rights.

Madoyomi doesn't list, recommend or link to repos, and this guide can't help you find them.

## Add one

1. In the sidebar, open **Extensions**. With no repo yet, it says so and links to the repos page. You can also click **Repos** at the top right.

   ![Extensions with no repo yet](/screenshots/extensions-empty.png)

2. Under **Add a repo**, paste the repo's index URL. It ends in `index.min.json` or `index.pb`, for example `https://example.com/index.min.json`.
3. Leave **Detect the type** selected: Madoyomi works out whether it's an anime (Aniyomi) or a manga (Mihon) repo. Pick **Anime (Aniyomi)** or **Manga (Mihon)** only if detection fails.
4. Click **Add**.

   ![The repos page with a repo URL pasted into Add a repo](/screenshots/repos-add.png)

Madoyomi fetches the repo and says what it added, for example "Added Sample Repo as an anime repo (type detected), with 8 extensions." The repo then shows under **Anime repos** or **Manga repos**, with its number of extensions and when it was last refreshed.

![The repo added, under Anime repos](/screenshots/repos-added.png)

## Keep repos up to date

- **Refresh all** (top right) fetches every repo again. **Refresh anime repos** and **Refresh manga repos** do one kind.
- If a refresh fails, the repo keeps its last good list and shows the error under its URL.

## Remove a repo

Click **Remove** next to it and confirm. Its extensions that aren't installed leave the list. Installed ones stay, but those signed with this repo's key stop loading until you trust them yourself or add the repo again.

## If adding fails

- **Couldn't add the repo** with a network error: check the URL in a browser; the repo may have moved.
- If the type can't be detected, choose **Anime (Aniyomi)** or **Manga (Mihon)** yourself.
- Under **Index format**, you can force how the index is read: **JSON (index.min.json)** or **Protobuf (index.pb)**. **Detect** is right for almost every repo.

Next: [install and trust extensions](/guide/extensions).
