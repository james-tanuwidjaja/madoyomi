# Downloads

Download chapters and episodes to read and watch offline. Chapters are saved as CBZ files, episodes as video files with their subtitles beside them.

## Download from a title's page

On an anime's or a manga's page:

- Click **Download** next to one episode or chapter.
- Or use the **Download…** list above the list: **Next unwatched episode** (or chapter), the next 5, 10 or 25, or **All unwatched** / **All unread**.
- Or tick several with their checkboxes and click **Download** in the bar that appears.

![Episodes downloading, queued and downloaded on an anime's page](/screenshots/details-downloads.png)

Each row shows its download: **Downloading** with a percentage, **Queued**, or **Downloaded**. **Cancel** stops one; **Retry** tries a failed one again. To free space, select downloaded episodes or chapters and click **Delete downloads**.

A downloaded episode plays from your disk with **Play**; **Stream…** picks a video from the source instead. A downloaded chapter opens from your disk in the reader.

## The Downloads page

**Downloads** in the sidebar (its badge counts what's downloading or queued) shows the queue for the kind chosen in the sidebar:

- **Pause** and **Resume** one download, or **Pause all** / **Resume all**.
- Reorder the queue with **⤒** (to the top), **↑** and **↓**.
- **Cancel** removes one from the queue; **Cancel all** asks first.
- **Retry failed** tries every failed download again.

**Downloaded** lists the finished ones, with **Play** or **Read** and **Delete**. **Clear list** only empties this list: the files stay and are still marked downloaded.

![The Downloads page](/screenshots/downloads.png)

## Download settings

Under **Settings → Downloads**:

- **Downloads at once**, and **Downloads at once from one source**: more is faster, but some sites limit how much one visitor fetches.
- **Download new episodes and chapters**: when a library update finds new ones in a category whose **Downloads** switch is on (in the Library's **Categories** dialog), they're queued on their own.
- **Download ahead**: **Off**, or **Next 2**, **3**, **5** or **10**. When you open a chapter or play an episode of a title in your library, that many of the following unread chapters or unwatched episodes are queued, so the next ones are ready offline. Ones already downloaded or in the queue count too and aren't queued again.
- **Delete chapters after reading** and **Delete episodes after watching** (both off at first): a downloaded chapter is deleted once you've read it to the end in the reader and moved on to another chapter or closed the reader; a downloaded episode once it's marked watched in the player and playback ends. Bookmarked chapters and episodes are kept, and marking one read or watched in the list doesn't delete anything.
- **Download folder**: where the files go: a folder in `%APPDATA%\Madoyomi` by default. **Change…** picks another folder and asks whether to **Move my downloads** there or **Start an empty folder**. **Use the default** goes back.
- **ffmpeg** and **yt-dlp**: the tools that download some videos. Both come with Madoyomi; **Check** shows their versions.

![Settings → Downloads](/screenshots/settings-downloads.png)

> If the download folder is on a drive that is unplugged, downloads wait for it instead of going elsewhere, and downloaded files can't be opened until it's back. Plug the drive in again, or choose another folder.

Next: [library updates and history](/guide/updates-and-history).
