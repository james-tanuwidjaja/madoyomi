<template>
  <p>
    A repo (repository) is a list of extensions, published by whoever makes them. Madoyomi reads the
    same repos as Aniyomi (anime) and Mihon (manga). It comes with none: you add the ones you
    choose.
  </p>
  <Callout type="warning" title="Only add repos you trust.">
    <p>
      Adding a repo trusts its signing key, so its extensions can be installed and run without
      another prompt, and an extension runs on your PC with your rights.
    </p>
  </Callout>
  <p>Madoyomi doesn't list, recommend or link to repos, and this guide can't help you find them.</p>

  <Heading id="add-one">Add one</Heading>
  <Steps>
    <Step>
      In the sidebar, open <Ui>Extensions</Ui>. With no repo yet, it says so and links to the repos
      page. You can also click <Ui>Repos</Ui> at the top right.
      <Shot src="/screenshots/extensions-empty.png" alt="Extensions with no repo yet" />
    </Step>
    <Step>
      Under <Ui>Add a repo</Ui>, paste the repo's index URL. It ends in
      <code>index.min.json</code> or <code>index.pb</code>, for example
      <code>https://example.com/index.min.json</code>.
    </Step>
    <Step>
      Leave <Ui>Detect the type</Ui> selected: Madoyomi works out whether it's an anime (Aniyomi) or
      a manga (Mihon) repo. Pick <Ui>Anime (Aniyomi)</Ui> or <Ui>Manga (Mihon)</Ui> only if
      detection fails.
    </Step>
    <Step>
      Click <Ui>Add</Ui>.
      <Shot
        src="/screenshots/repos-add.png"
        alt="The repos page with a repo URL pasted into Add a repo"
      />
    </Step>
  </Steps>
  <p>
    Madoyomi fetches the repo and says what it added, for example &quot;Added Sample Repo as an
    anime repo (type detected), with 8 extensions.&quot; The repo then shows under
    <Ui>Anime repos</Ui> or <Ui>Manga repos</Ui>, with its number of extensions and when it was last
    refreshed.
  </p>
  <Shot src="/screenshots/repos-added.png" alt="The repo added, under Anime repos" />

  <Heading id="keep-repos-up-to-date">Keep repos up to date</Heading>
  <ul>
    <li>
      <Ui>Refresh all</Ui> (top right) fetches every repo again. <Ui>Refresh anime repos</Ui> and
      <Ui>Refresh manga repos</Ui> do one kind.
    </li>
    <li>
      If a refresh fails, the repo keeps its last good list and shows the error under its URL.
    </li>
  </ul>

  <Heading id="remove-a-repo">Remove a repo</Heading>
  <p>
    Click <Ui>Remove</Ui> next to it and confirm. Its extensions that aren't installed leave the
    list. Installed ones stay, but those signed with this repo's key stop loading until you trust
    them yourself or add the repo again.
  </p>

  <Heading id="if-adding-fails">If adding fails</Heading>
  <ul>
    <li>
      <Ui>Couldn't add the repo</Ui> with a network error: check the URL in a browser; the repo may
      have moved.
    </li>
    <li>
      If the type can't be detected, choose <Ui>Anime (Aniyomi)</Ui> or <Ui>Manga (Mihon)</Ui>
      yourself.
    </li>
    <li>
      Under <Ui>Index format</Ui>, you can force how the index is read:
      <Ui>JSON (index.min.json)</Ui> or <Ui>Protobuf (index.pb)</Ui>. <Ui>Detect</Ui> is right for
      almost every repo.
    </li>
  </ul>

  <NextStep to="/guide/extensions">Install the sources you want from your repo.</NextStep>
</template>
