<template>
  <p>
    Madoyomi runs on <strong>Windows 11, 64-bit</strong>. It brings its own Java runtime, mpv,
    ffmpeg and yt-dlp, so there is nothing else to install.
  </p>

  <Heading id="1-download-an-installer" step="1">Download an installer</Heading>
  <p>
    Open the
    <ExtLink href="https://github.com/james-tanuwidjaja/madoyomi/releases/latest"
      >latest release on GitHub</ExtLink
    >
    and download one of the two installers under <Ui>Assets</Ui>:
  </p>
  <table>
    <thead>
      <tr>
        <th>Installer</th>
        <th>Installs for</th>
        <th>Where</th>
        <th>Admin rights</th>
        <th>Updates</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><code>Madoyomi_X.Y.Z_x64-setup.exe</code> (recommended)</td>
        <td>your Windows user only</td>
        <td><code>%LOCALAPPDATA%\Madoyomi</code></td>
        <td>not needed</td>
        <td>updates itself</td>
      </tr>
      <tr>
        <td><code>Madoyomi_X.Y.Z_x64_en-US.msi</code></td>
        <td>every user of the PC</td>
        <td><code>C:\Program Files\Madoyomi</code></td>
        <td>needed</td>
        <td>the app tells you when a new version is out</td>
      </tr>
    </tbody>
  </table>
  <p>
    <code>X.Y.Z</code> is the version number. Most people should use the <Ui>setup.exe</Ui>. Use the
    MSI only if several Windows users on the PC should share one installation.
  </p>
  <p>Use one installer per PC: the MSI refuses to install while the per-user copy is installed.</p>
  <Callout type="tip" title="Check your download">
    <p>
      <code>SHA256SUMS.txt</code> on the release page lists each file's SHA-256. In PowerShell,
      <code>Get-FileHash &lt;file&gt;</code> prints the one of your file.
    </p>
  </Callout>

  <Heading id="2-get-past-windows-protected-your-pc" step="2"
    >Get past &quot;Windows protected your PC&quot;</Heading
  >
  <p>
    The installers aren't code-signed yet, so Windows SmartScreen may stop the installer with a blue
    <Ui>Windows protected your PC</Ui> window.
  </p>
  <Steps>
    <Step>Click <Ui>More info</Ui>.</Step>
    <Step>
      Check that the app's name is the installer you downloaded (<code
        >Madoyomi_X.Y.Z_x64-setup.exe</code
      >
      or the <code>.msi</code>).
    </Step>
    <Step>
      Click <Ui>Run anyway</Ui>.
      <Shot
        src="/screenshots/install-smartscreen.png"
        alt='SmartScreen&apos;s "Windows protected your PC" window, after More info, with the Run anyway button'
      />
    </Step>
  </Steps>

  <Heading id="3-run-the-installer" step="3">Run the installer</Heading>
  <p>
    <strong>setup.exe:</strong> the installer needs no admin rights. Click <Ui>Next</Ui>, keep the
    suggested folder, and click <Ui>Install</Ui>. When it's done, leave <Ui>Run Madoyomi</Ui> ticked
    and click <Ui>Finish</Ui>.
  </p>
  <Shot src="/screenshots/install-setup.png" alt="The first page of the Madoyomi setup wizard" />
  <p>
    <strong>MSI:</strong> Windows asks for admin rights (a User Account Control prompt). Click
    through the wizard; Madoyomi lands in the Start menu.
  </p>

  <Heading id="4-first-launch" step="4">First launch</Heading>
  <p>
    When Madoyomi opens, it starts its backend in the background. This takes a few seconds, a minute
    or more on a busy PC.
  </p>
  <Shot
    src="/screenshots/first-launch-starting.png"
    alt="Madoyomi starting its backend on the first launch"
  />
  <p>Then the Library opens, empty: Madoyomi comes with no repos and no extensions.</p>
  <Shot src="/screenshots/first-launch.png" alt="The empty library on the first launch" />

  <p>
    Lost at any point? <Ui>Help</Ui>, at the bottom left of the app, opens this guide in your
    browser at the page about what you're looking at.
  </p>

  <NextStep to="/guide/add-a-repo">So there is something to install.</NextStep>
</template>
