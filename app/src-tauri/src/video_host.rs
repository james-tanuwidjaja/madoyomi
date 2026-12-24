//! The video window: where mpv draws when episodes play in the Madoyomi window.
//!
//! At startup the shell creates one child window, [`CLASS`], in the main window, below its webview, and gives its
//! handle to the backend as `MADOYOMI_VIDEO_WID` (a decimal HWND; see [`VideoHost::env_value`]). The backend owns mpv
//! and starts it with `--wid=<handle>` (player/IPC.md), so mpv draws into this window. The window lives as long as the
//! main window, so a backend the shell restarts gets the same handle.
//!
//! The page shows the video by making the webview's background transparent where it draws nothing
//! ([`set_video_host`]). That works only because this window paints nothing of its own: no background brush, as mpv's
//! own `--wid` window. A window that paints a background (even black) hides mpv's picture under the transparent page
//! (found in the embedding spike). It is also disabled, so it never takes the keyboard or the mouse: the page above it
//! gets them, and draws the controls.
//!
//! It covers the client area (kept in step on every resize, maximize, fullscreen and DPI change by
//! [`VideoHost::fit`]), without the strips the player view keeps for its controls above and below the picture
//! ([`set_video_insets`]), and is shown only while that view is open. mpv letterboxes inside it.

use std::sync::Mutex;

/// The window class of the video window.
pub const CLASS: &str = "MadoyomiVideoHost";

/// The video window, managed as Tauri state.
pub struct VideoHost {
    /// The HWND, 0 when there is none (not Windows, or it couldn't be created).
    hwnd: isize,
    /// The strips above and below the picture (physical pixels), 0 unless the player view sets them.
    insets: Mutex<(u32, u32)>,
}

impl VideoHost {
    /// Creates the video window in `window` (Windows only; elsewhere, on failure, or with `MADOYOMI_NO_VIDEO_WINDOW`,
    /// there is none).
    pub fn create(window: &tauri::WebviewWindow) -> Self {
        if disabled(std::env::var_os("MADOYOMI_NO_VIDEO_WINDOW").as_deref()) {
            return Self::of(0);
        }
        let hwnd = platform::create(window).unwrap_or_else(|e| {
            eprintln!("video window: {e}");
            0
        });
        Self::of(hwnd)
    }

    fn of(hwnd: isize) -> Self {
        Self {
            hwnd,
            insets: Mutex::new((0, 0)),
        }
    }

    /// What the backend gets as `MADOYOMI_VIDEO_WID`; `None` without a window.
    pub fn env_value(&self) -> Option<String> {
        env_value(self.hwnd)
    }

    /// The handle, 0 without a window.
    pub fn hwnd(&self) -> isize {
        self.hwnd
    }

    /// Keeps the window at the client area's size (`width`x`height`, physical pixels), between the insets.
    pub fn fit(&self, width: u32, height: u32) {
        if self.hwnd != 0 {
            let (top, bottom) = *self.insets.lock().unwrap_or_else(|e| e.into_inner());
            let (y, w, h) = host_area(width, height, top, bottom);
            platform::fit(self.hwnd, y, w, h);
        }
    }

    fn set_insets(&self, top: u32, bottom: u32) {
        *self.insets.lock().unwrap_or_else(|e| e.into_inner()) = (top, bottom);
    }

    fn show(&self, window: &tauri::WebviewWindow, visible: bool) -> Result<(), String> {
        if self.hwnd == 0 {
            return Err("the Madoyomi window has no video window here".into());
        }
        if visible {
            let size = window.inner_size().map_err(|e| e.to_string())?;
            self.fit(size.width, size.height);
        }
        platform::show(self.hwnd, visible);
        if !visible {
            self.set_insets(0, 0);
        }
        Ok(())
    }
}

/// `MADOYOMI_NO_VIDEO_WINDOW` set (and not empty or `0`): no video window, so episodes play in a separate mpv
/// window with the fallback's message (for trying that path; see CONTRIBUTING.md).
pub fn disabled(value: Option<&std::ffi::OsStr>) -> bool {
    value.is_some_and(|v| !v.is_empty() && v != "0")
}

/// `MADOYOMI_VIDEO_WID`'s value for `hwnd`: the handle in decimal, `None` for no window.
pub fn env_value(hwnd: isize) -> Option<String> {
    (hwnd > 0).then(|| hwnd.to_string())
}

/// The video window's size for a client area of `width`×`height`: at least 1×1 (a minimized window reports 0), and
/// within what `SetWindowPos` takes.
pub fn host_size(width: u32, height: u32) -> (i32, i32) {
    let clamp = |v: u32| i32::try_from(v).unwrap_or(i32::MAX).max(1);
    (clamp(width), clamp(height))
}

/// The video window's top, width and height in a client area of `width`x`height`, between strips of `top` and `bottom`
/// pixels. In a window too low for both (mid-resize, minimized) it keeps at least a pixel.
pub fn host_area(width: u32, height: u32, top: u32, bottom: u32) -> (i32, i32, i32) {
    let top = top.min(height);
    let (w, h) = host_size(width, (height - top).saturating_sub(bottom));
    (i32::try_from(top).unwrap_or(0), w, h)
}

/// Keeps strips of `top` and `bottom` physical pixels free of the video, for the player view's controls (its classic
/// look), until the next call or until the video window is hidden.
#[tauri::command]
pub fn set_video_insets(
    window: tauri::WebviewWindow,
    host: tauri::State<'_, VideoHost>,
    top: u32,
    bottom: u32,
) -> Result<(), String> {
    host.set_insets(top, bottom);
    let size = window.inner_size().map_err(|e| e.to_string())?;
    host.fit(size.width, size.height);
    Ok(())
}

/// Shows the video window under the page (and makes the webview's background transparent, so the page's empty areas
/// show the video), or hides it again with the webview's background back to its default. The player view calls it
/// when it opens and closes. An error when the app has no video window.
#[tauri::command]
pub fn set_video_host(
    window: tauri::WebviewWindow,
    host: tauri::State<'_, VideoHost>,
    visible: bool,
) -> Result<(), String> {
    let background = if visible {
        Some(tauri::window::Color(0, 0, 0, 0))
    } else {
        None
    };
    if visible {
        host.show(&window, true)?;
        window
            .set_background_color(background)
            .map_err(|e| e.to_string())
    } else {
        // the page paints its own background again before the video window goes
        let restored = window
            .set_background_color(background)
            .map_err(|e| e.to_string());
        host.show(&window, false)?;
        restored
    }
}

/// Whether the app can show video in its window (the player settings say so when it can't).
#[tauri::command]
pub fn video_host_available(host: tauri::State<'_, VideoHost>) -> bool {
    host.hwnd() != 0
}

#[cfg(windows)]
mod platform {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, HWND_BOTTOM, RegisterClassExW, SW_HIDE, SW_SHOWNA,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SetWindowPos, ShowWindow, WNDCLASSEXW, WS_CHILD,
        WS_DISABLED, WS_EX_NOPARENTNOTIFY,
    };

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    pub fn create(window: &tauri::WebviewWindow) -> Result<isize, String> {
        let handle = window.window_handle().map_err(|e| e.to_string())?;
        let RawWindowHandle::Win32(h) = handle.as_raw() else {
            return Err("not a Win32 window".into());
        };
        let size = window.inner_size().map_err(|e| e.to_string())?;
        let (w, h2) = super::host_size(size.width, size.height);
        create_in(h.hwnd.get(), w, h2)
    }

    /// The window itself, in `parent`: hidden, at the bottom of its siblings (below the webview).
    pub fn create_in(parent: isize, width: i32, height: i32) -> Result<isize, String> {
        let class = wide(super::CLASS);
        // SAFETY: plain Win32 calls with valid, NUL-terminated strings that outlive them; the class has no
        // background brush on purpose (see the module docs).
        unsafe {
            let instance = GetModuleHandleW(null());
            let wc = WNDCLASSEXW {
                cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                style: 0,
                lpfnWndProc: Some(DefWindowProcW),
                cbClsExtra: 0,
                cbWndExtra: 0,
                hInstance: instance,
                hIcon: null_mut(),
                hCursor: null_mut(),
                hbrBackground: null_mut(),
                lpszMenuName: null(),
                lpszClassName: class.as_ptr(),
                hIconSm: null_mut(),
            };
            // 0 when it is registered already (a second window in tests): CreateWindowExW finds it either way
            RegisterClassExW(&wc);
            let hwnd = CreateWindowExW(
                WS_EX_NOPARENTNOTIFY,
                class.as_ptr(),
                null(),
                WS_CHILD | WS_DISABLED,
                0,
                0,
                width,
                height,
                parent as HWND,
                null_mut(),
                instance,
                null(),
            );
            if hwnd.is_null() {
                return Err(format!(
                    "CreateWindowExW failed: {}",
                    std::io::Error::last_os_error()
                ));
            }
            SetWindowPos(
                hwnd,
                HWND_BOTTOM,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
            Ok(hwnd as isize)
        }
    }

    pub fn fit(hwnd: isize, y: i32, width: i32, height: i32) {
        // SAFETY: hwnd is the video window, alive as long as the main window.
        unsafe {
            SetWindowPos(
                hwnd as HWND,
                HWND_BOTTOM,
                0,
                y,
                width,
                height,
                SWP_NOACTIVATE,
            );
        }
    }

    pub fn show(hwnd: isize, visible: bool) {
        // SAFETY: as above. SW_SHOWNA: shown without taking the focus from the page.
        unsafe {
            ShowWindow(hwnd as HWND, if visible { SW_SHOWNA } else { SW_HIDE });
        }
    }
}

#[cfg(not(windows))]
mod platform {
    pub fn create(_window: &tauri::WebviewWindow) -> Result<isize, String> {
        Err("episodes play in the Madoyomi window only on Windows".into())
    }
    pub fn fit(_hwnd: isize, _y: i32, _width: i32, _height: i32) {}
    pub fn show(_hwnd: isize, _visible: bool) {}
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_backend_gets_the_handle_in_decimal_and_nothing_without_a_window() {
        assert_eq!(env_value(132_456), Some("132456".to_owned()));
        assert_eq!(env_value(0), None);
        assert_eq!(env_value(-1), None);
    }

    #[test]
    fn madoyomi_no_video_window_turns_it_off_unless_empty_or_zero() {
        use std::ffi::OsStr;
        assert!(!disabled(None));
        assert!(!disabled(Some(OsStr::new(""))));
        assert!(!disabled(Some(OsStr::new("0"))));
        assert!(disabled(Some(OsStr::new("1"))));
        assert!(disabled(Some(OsStr::new("yes"))));
    }

    #[test]
    fn the_window_covers_the_client_area_and_is_never_empty() {
        assert_eq!(host_size(1280, 800), (1280, 800));
        // minimized: the client area is 0x0
        assert_eq!(host_size(0, 0), (1, 1));
        assert_eq!(host_size(u32::MAX, 5), (i32::MAX, 5));
    }

    #[test]
    fn the_window_leaves_room_for_the_controls_above_and_below_it() {
        assert_eq!(host_area(1280, 800, 0, 0), (0, 1280, 800));
        assert_eq!(host_area(1280, 800, 50, 110), (50, 1280, 640));
        // too low for them: still a pixel, and never past the client area
        assert_eq!(host_area(1280, 100, 50, 110), (50, 1280, 1));
        assert_eq!(host_area(0, 0, 50, 110), (0, 1, 1));
    }

    #[cfg(windows)]
    #[test]
    fn the_video_window_paints_nothing_takes_no_input_and_sits_below_its_siblings() {
        use std::ptr::{null, null_mut};
        use windows_sys::Win32::Foundation::HWND;
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            CreateWindowExW, DestroyWindow, GCLP_HBRBACKGROUND, GW_HWNDLAST, GWL_EXSTYLE,
            GWL_STYLE, GetClassLongPtrW, GetParent, GetWindow, GetWindowLongPtrW, WS_CHILD,
            WS_DISABLED, WS_EX_NOPARENTNOTIFY, WS_OVERLAPPEDWINDOW, WS_VISIBLE,
        };
        let wide = |s: &str| s.encode_utf16().chain(Some(0)).collect::<Vec<u16>>();
        let (button, empty) = (wide("BUTTON"), wide(""));
        // SAFETY: windows created and destroyed on this thread.
        unsafe {
            let parent = CreateWindowExW(
                0,
                button.as_ptr(),
                empty.as_ptr(),
                WS_OVERLAPPEDWINDOW,
                0,
                0,
                640,
                480,
                null_mut(),
                null_mut(),
                null_mut(),
                null(),
            );
            assert!(!parent.is_null());
            // a sibling made first (the webview's container is there before the video window)
            let sibling = CreateWindowExW(
                0,
                button.as_ptr(),
                empty.as_ptr(),
                WS_CHILD | WS_VISIBLE,
                0,
                0,
                640,
                480,
                parent,
                null_mut(),
                null_mut(),
                null(),
            );
            assert!(!sibling.is_null());

            let host = platform::create_in(parent as isize, 640, 480).unwrap() as HWND;
            assert_eq!(GetParent(host), parent);
            assert_eq!(
                GetClassLongPtrW(host, GCLP_HBRBACKGROUND),
                0,
                "no background brush"
            );
            let style = GetWindowLongPtrW(host, GWL_STYLE) as u32;
            assert_eq!(style & WS_DISABLED, WS_DISABLED, "never takes input");
            assert_eq!(style & WS_VISIBLE, 0, "hidden until the player opens");
            let ex = GetWindowLongPtrW(host, GWL_EXSTYLE) as u32;
            assert_eq!(ex & WS_EX_NOPARENTNOTIFY, WS_EX_NOPARENTNOTIFY);
            assert_eq!(GetWindow(sibling, GW_HWNDLAST), host, "below its siblings");

            let shown = |h: HWND| GetWindowLongPtrW(h, GWL_STYLE) as u32 & WS_VISIBLE != 0;
            platform::show(host as isize, true);
            assert!(shown(host));
            platform::fit(host as isize, 40, 320, 200);
            assert_eq!(
                GetWindow(sibling, GW_HWNDLAST),
                host,
                "still below after a resize"
            );
            platform::show(host as isize, false);
            assert!(!shown(host));

            DestroyWindow(parent);
        }
    }
}
