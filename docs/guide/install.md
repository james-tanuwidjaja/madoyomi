# Install Madoyomi

Madoyomi runs on **Windows 11, 64-bit**. It brings its own Java runtime, mpv, ffmpeg and yt-dlp, so there is nothing else to install.

## 1. Download an installer

Open the [latest release on GitHub](https://github.com/james-tanuwidjaja/madoyomi/releases/latest) and download one of the two installers under **Assets**:

| Installer                                    | Installs for           | Where                       | Admin rights | Updates                                     |
| -------------------------------------------- | ---------------------- | --------------------------- | ------------ | ------------------------------------------- |
| `Madoyomi_X.Y.Z_x64-setup.exe` (recommended) | your Windows user only | `%LOCALAPPDATA%\Madoyomi`   | not needed   | updates itself                              |
| `Madoyomi_X.Y.Z_x64_en-US.msi`               | every user of the PC   | `C:\Program Files\Madoyomi` | needed       | the app tells you when a new version is out |

`X.Y.Z` is the version number. Most people should use the **setup.exe**. Use the MSI only if several Windows users on the PC should share one installation.

Use one installer per PC: the MSI refuses to install while the per-user copy is installed.

> To check your download, `SHA256SUMS.txt` on the release page lists each file's SHA-256. In PowerShell, `Get-FileHash <file>` prints the one of your file.

## 2. Get past "Windows protected your PC"

The installers aren't code-signed yet, so Windows SmartScreen may stop the installer with a blue **Windows protected your PC** window.

1. Click **More info**.
2. Check that the app's name is the installer you downloaded (`Madoyomi_X.Y.Z_x64-setup.exe` or the `.msi`).
3. Click **Run anyway**.

![SmartScreen's "Windows protected your PC" window, after More info, with the Run anyway button](/screenshots/install-smartscreen.png)

## 3. Run the installer

**setup.exe:** the installer needs no admin rights. Click **Next**, keep the suggested folder, and click **Install**. When it's done, leave **Run Madoyomi** ticked and click **Finish**.

![The first page of the Madoyomi setup wizard](/screenshots/install-setup.png)

**MSI:** Windows asks for admin rights (a User Account Control prompt). Click through the wizard; Madoyomi lands in the Start menu.

## 4. First launch

When Madoyomi opens, it starts its backend in the background. This takes a few seconds, a minute or more on a busy PC.

![Madoyomi starting its backend on the first launch](/screenshots/first-launch-starting.png)

Then the Library opens, empty: Madoyomi comes with no repos and no extensions.

![The empty library on the first launch](/screenshots/first-launch.png)

Next: [add an extension repo](/guide/add-a-repo), so there is something to install.
