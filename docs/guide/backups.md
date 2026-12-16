# Backups and restore

A backup keeps your library in one file, to move it to another PC or to get it back after a reinstall.

## What a backup holds

Both kinds' library, categories, progress and history, your repos, the certificates you trusted, the list of extensions you installed (not their files), the source settings and Madoyomi's settings. **Not** the downloads.

Backups are `.madoyomi-backup` files in the backup folder, `%APPDATA%\Madoyomi\backups` unless you move your data.

## Back up now or on a schedule

Open **Settings → Backup**:

- **Back up now** saves a backup at once and shows its name and size.
- **Automatic backups**: **Off** (the default), **Every day** or **Every week**, while the app runs. The next time shows under it.
- **Keep the last**: how many automatic backups to keep (7 by default). Older automatic backups are deleted; the ones you made yourself are kept.
- **Backup folder**, with **Show in Explorer**.

![Settings → Backup, with the backup files](/screenshots/settings-backup.png)

To keep a backup somewhere safe, copy the file out of the backup folder (**Show** next to it opens Explorer there).

## Restore a backup

1. In **Settings → Backup**, click **Restore…** next to a backup, or **Restore from a file…** to pick one anywhere on your PC.
2. Madoyomi reads the backup and shows what's in it: how many anime, manga, episodes, chapters and history entries, and its settings.
3. Choose how to restore:
   - **Merge** (the default) keeps what is already here and adds the backup's. Watched and read marks are kept from both; the newer position wins.
   - **Replace** makes the library, categories, progress and history the backup's. Titles it doesn't have leave the library; nothing is deleted.
4. Tick what to restore: the library, the settings, and under **Extensions and trust** the repos to add, the certificates to trust and the extensions to reinstall.
5. Click **Restore** (**Trust and restore** if you ticked repos or certificates). The progress shows in Settings → Backup.

![The restore dialog](/screenshots/backup-restore.png)

> **Extensions are programs with full access to this PC.** The restore asks again before it adds a repo or trusts a certificate. Keep ticked only what you trusted before. An extension whose certificate isn't trusted is installed but doesn't run until you trust it (see [the trust prompt](/guide/extensions#the-trust-prompt)).

## From Mihon or Aniyomi

Madoyomi can read a Mihon or Aniyomi backup (`.tachibk`): click **Restore from a file…** and pick it. Its library comes in: the manga and, from an Aniyomi backup, the anime too (with their seasons), with their categories, chapters and episodes, what you read and watched, where you stopped, bookmarks and history. Settings, trackers and extensions in such a backup aren't read: install the extensions in Madoyomi from your repos.

Titles whose source isn't installed in Madoyomi still come back, listed under **Sources not installed here**: install the extension for that source and they open again.

Next: [app updates, uninstalling and your data](/guide/app-updates-and-data).
