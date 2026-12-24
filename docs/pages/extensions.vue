<template>
  <p>
    An extension adds one or more sources: sites Madoyomi can browse, read or watch from. Extensions
    come from the repos you added. They are the same files Aniyomi and Mihon use, run unchanged.
  </p>

  <Heading id="install-an-extension">Install an extension</Heading>
  <Steps>
    <Step>
      Open <Ui>Extensions</Ui>. Use the <Ui>Anime</Ui> / <Ui>Manga</Ui> switch at the top left to
      see each kind's extensions.
    </Step>
    <Step>
      The <Ui>Available</Ui> tab lists what your repos offer. Narrow it down with:
      <ul>
        <li>the search box at the top (<Ui>Search by name or package</Ui>),</li>
        <li>the language list (<Ui>Any language</Ui> by default),</li>
        <li><Ui>Show 18+</Ui>, off by default, which also lists extensions for adult content.</li>
      </ul>
    </Step>
    <Step>
      Click <Ui>Install</Ui> next to the extension you want. The row shows each step (downloading,
      verifying, converting) until it's done.
      <Shot
        src="/screenshots/extensions-available.png"
        alt="The Available tab of Extensions, with Install buttons"
      />
    </Step>
  </Steps>
  <p>
    The installed extension moves to the <Ui>Installed</Ui> tab, and its sources appear in
    <Ui>Browse</Ui>.
  </p>

  <Heading id="the-trust-prompt">The trust prompt</Heading>
  <p>
    Before an extension runs, Madoyomi checks who signed it. An extension signed with the key of a
    repo you added is trusted at once: adding the repo trusted its key.
  </p>
  <p>
    An extension whose signing certificate isn't trusted yet is installed but not run. It shows
    <Ui>Untrusted</Ui> with a <Ui>Trust&hellip;</Ui> button in the <Ui>Installed</Ui> tab.
  </p>
  <Shot
    src="/screenshots/extensions-installed.png"
    alt="An installed extension marked Untrusted, with Trust&hellip;"
  />
  <p>Click <Ui>Trust&hellip;</Ui> to see the prompt:</p>
  <Shot src="/screenshots/trust-dialog.png" alt='The "Trust this extension?" dialog' />
  <p>
    It shows the extension's name, package and version, the repo that lists it (or
    <Ui>None (sideloaded)</Ui>), and the SHA-256 of its signing certificate, with <Ui>Copy</Ui>.
  </p>
  <Callout type="warning" title="Extensions are programs with full access to this PC.">
    <p>
      A trusted extension runs inside Madoyomi's backend with the same rights as you: it can read
      and change your files, use your network and see what you browse in it. Trust it only if you
      trust whoever signed it. Trusting this certificate also trusts every other extension signed
      with it.
    </p>
  </Callout>
  <ul>
    <li>
      <Ui>Trust and load it</Ui> trusts the certificate and loads the extension; its sources appear
      in Browse.
    </li>
    <li><Ui>Cancel</Ui> leaves it installed but not running. You can uninstall it.</li>
  </ul>

  <Heading id="updates-and-removal">Updates and removal</Heading>
  <ul>
    <li>
      The <Ui>Updates</Ui> tab lists installed extensions with a newer version in their repo. Click
      <Ui>Update</Ui> on each.
    </li>
    <li>
      <Ui>Uninstall</Ui> removes an extension and its sources. Your library entries from it stay,
      but can't be refreshed until a source for them is installed again.
    </li>
    <li>An extension marked <Ui>Obsolete</Ui> is no longer listed by any of your repos.</li>
    <li>
      <Ui>Not loaded</Ui> means the extension is installed and trusted but the backend couldn't load
      it; the backend's log says why.
    </li>
  </ul>

  <NextStep to="/guide/first-title">Open a source and add a title to your library.</NextStep>
</template>
