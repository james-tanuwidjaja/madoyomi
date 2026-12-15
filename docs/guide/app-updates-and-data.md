# App updates, uninstalling and your data

## Update Madoyomi

### setup.exe installs

1. Open **Settings → General** and turn on **Check for app updates** (it's off until you turn it on). Madoyomi then looks for a new version each time it starts. **Check now** next to **Version** looks at once.
2. When a new version is out, a dialog shows its release notes, with **Install now**, **Later** and **Skip this version**.
3. **Install now** stops playback and downloads, installs the update and opens Madoyomi again. Running downloads carry on afterwards.

![Settings → General, with Check for app updates](/screenshots/settings-general.png)

![The dialog for a new version](/screenshots/app-update.png)

Updates are signed: Madoyomi installs one only if its signature checks out.

### MSI installs

An MSI install doesn't update itself. With **Check for app updates** on, Madoyomi tells you when a new version is out and opens its release page. Download the new MSI and run it: it upgrades in place.

### By hand

You can also download the newest installer from the [latest release](https://github.com/james-tanuwidjaja/madoyomi/releases/latest) and run it over the old one at any time.

Updating never touches your library, settings or downloads.

## Where your data lives

Your library, settings, extensions, backups, logs and downloads are in `%APPDATA%\Madoyomi` (type it in Explorer's address bar). **Settings → Backend** shows the **Data folder** and the **Log folder**, with **Open logs folder**.

![Settings → Backend](/screenshots/settings-backend.png)

The program itself is in `%LOCALAPPDATA%\Madoyomi` (setup.exe) or `C:\Program Files\Madoyomi` (MSI). Settings → Downloads can move the downloads to a folder of your choice (see [Downloads](/guide/downloads)).

## Uninstall

Use Windows' **Settings → Apps → Installed apps → Madoyomi → Uninstall**.

- **setup.exe installs:** your data is kept, unless you tick **Delete my library, settings and downloads too**.
- **MSI installs:** your data is always kept.

To remove the data by hand afterwards, delete `%APPDATA%\Madoyomi`, and your downloads folder if you moved it. Make a [backup](/guide/backups) first if you might come back.

Next: [troubleshooting and FAQ](/guide/troubleshooting).
