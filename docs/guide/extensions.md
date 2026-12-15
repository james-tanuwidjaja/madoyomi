# Install and trust extensions

An extension adds one or more sources: sites Madoyomi can browse, read or watch from. Extensions come from the repos you added. They are the same files Aniyomi and Mihon use, run unchanged.

## Install an extension

1. Open **Extensions** in the sidebar. Use the **Anime** / **Manga** switch at the top of the sidebar to see each kind's extensions.
2. The **Available** tab lists what your repos offer. Narrow it down with:
   - **Search by name or package**,
   - the language list (**Any language** by default),
   - **Show 18+**, off by default, which also lists extensions for adult content.
3. Click **Install** next to the extension you want. The row shows each step (downloading, verifying, converting) until it's done.

![The Available tab of Extensions, with Install buttons](/screenshots/extensions-available.png)

The installed extension moves to the **Installed** tab, and its sources appear in **Browse**.

## The trust prompt

Before an extension runs, Madoyomi checks who signed it. An extension signed with the key of a repo you added is trusted at once: adding the repo trusted its key.

An extension whose signing certificate isn't trusted yet is installed but not run. It shows **Untrusted** with a **Trust…** button in the **Installed** tab.

![An installed extension marked Untrusted, with Trust…](/screenshots/extensions-installed.png)

Click **Trust…** to see the prompt:

![The "Trust this extension?" dialog](/screenshots/trust-dialog.png)

It shows the extension's name, package and version, the repo that lists it (or **None (sideloaded)**), and the SHA-256 of its signing certificate, with **Copy**.

> **Extensions are programs with full access to this PC.** A trusted extension runs inside Madoyomi's backend with the same rights as you: it can read and change your files, use your network and see what you browse in it. Trust it only if you trust whoever signed it. Trusting this certificate also trusts every other extension signed with it.

- **Trust and load it** trusts the certificate and loads the extension; its sources appear in Browse.
- **Cancel** leaves it installed but not running. You can uninstall it.

## Updates and removal

- The **Updates** tab lists installed extensions with a newer version in their repo. Click **Update** on each.
- **Uninstall** removes an extension and its sources. Your library entries from it stay, but can't be refreshed until a source for them is installed again.
- An extension marked **Obsolete** is no longer listed by any of your repos.
- **Not loaded** means the extension is installed and trusted but the backend couldn't load it; the backend's log says why.

Next: [browse a source and build your library](/guide/browse-and-library).
