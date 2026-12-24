//! "Open the site": a window in which the user passes a site's Cloudflare check.
//!
//! The window is a plain Win32 window with a web view of its own, not a Tauri window: Tauri puts its scripts and its
//! plugins' into every page of its windows, and with them Cloudflare's check doesn't pass by itself as it does in a
//! browser. Without them the site also gets nothing of the app's. The view is private (its cookies aren't kept), and it
//! can't open other windows or download files. The check's cookie is all that is read. The UI hands it to the backend,
//! whose requests to that site then carry it.

use serde::Serialize;
use std::net::IpAddr;
use std::time::Duration;
use tauri::{AppHandle, Url};

/// The cookie Cloudflare sets once its check is passed.
const COOKIE_NAME: &str = "cf_clearance";
const POLL: Duration = Duration::from_millis(500);

/// The cookie a passed check left.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Clearance {
    pub value: String,
    pub domain: String,
    pub path: String,
    /// Epoch seconds; `None` for a session cookie.
    pub expires_at: Option<i64>,
}

/// Web pages on the internet only, not files, the app itself or another program on this computer.
fn is_site(url: &Url) -> bool {
    if !matches!(url.scheme(), "http" | "https") {
        return false;
    }
    let Some(host) = url.host_str() else {
        return false;
    };
    let host = host.trim_start_matches('[').trim_end_matches(']');
    match host.parse::<IpAddr>() {
        Ok(ip) => !ip.is_loopback() && !ip.is_unspecified(),
        Err(_) => host != "localhost" && !host.ends_with(".localhost"),
    }
}

/// Shows `url` until its check is passed, then closes the window and returns the cookie. `None` when the user closed the
/// window first, or opened another one.
#[tauri::command]
pub async fn open_site_check(app: AppHandle, url: String) -> Result<Option<Clearance>, String> {
    let url = Url::parse(&url).map_err(|e| format!("not a web address: {e}"))?;
    if !is_site(&url) {
        return Err("not a web address".into());
    }
    // it waits for the main thread, so neither there nor on the async runtime's own threads
    tauri::async_runtime::spawn_blocking(move || {
        let window = platform::open(&app, &url)?;
        loop {
            std::thread::sleep(POLL);
            match platform::look(&app, window, &url)? {
                platform::Look::Waiting => {}
                platform::Look::Closed => return Ok(None),
                platform::Look::Passed(clearance) => return Ok(Some(clearance)),
            }
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(windows)]
mod platform {
    use super::{COOKIE_NAME, Clearance, is_site};
    use raw_window_handle::{
        HandleError, HasWindowHandle, RawWindowHandle, Win32WindowHandle, WindowHandle,
    };
    use std::cell::RefCell;
    use std::num::NonZeroIsize;
    use std::ptr::null;
    use std::rc::Rc;
    use std::sync::mpsc;
    use tauri::{AppHandle, Manager, Url};
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, IDC_ARROW, IsWindow, LoadCursorW,
        LoadIconW, RegisterClassExW, SW_SHOW, ShowWindow, WNDCLASSEXW, WS_CLIPCHILDREN,
        WS_OVERLAPPEDWINDOW,
    };

    const CLASS: &str = "MadoyomiSiteCheck";
    /// The app's icon in the exe (tauri-build's id).
    const APP_ICON: usize = 32512;
    /// The window's size before scaling.
    const SIZE: (f64, f64) = (1000.0, 720.0);

    pub enum Look {
        Waiting,
        Closed,
        Passed(Clearance),
    }

    thread_local! {
        /// The open window and its web view, on the main thread. Reading cookies runs the message loop, so the view is
        /// taken out of the cell (the `Rc`) before that.
        static OPEN: RefCell<Option<(isize, Rc<wry::WebView>)>> = const { RefCell::new(None) };
    }

    struct Handle(NonZeroIsize);

    impl HasWindowHandle for Handle {
        fn window_handle(&self) -> Result<WindowHandle<'_>, HandleError> {
            let raw = RawWindowHandle::Win32(Win32WindowHandle::new(self.0));
            // SAFETY: the window was just created on this thread, and only this thread destroys it
            Ok(unsafe { WindowHandle::borrow_raw(raw) })
        }
    }

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    /// Runs `f` on the main thread, which owns the window, and waits for it.
    fn on_main<T: Send + 'static>(
        app: &AppHandle,
        f: impl FnOnce(&AppHandle) -> Result<T, String> + Send + 'static,
    ) -> Result<T, String> {
        let (tx, rx) = mpsc::channel();
        let handle = app.clone();
        app.run_on_main_thread(move || {
            let _ = tx.send(f(&handle));
        })
        .map_err(|e| e.to_string())?;
        rx.recv().map_err(|_| "the app is closing".to_owned())?
    }

    /// Opens the window over the main one, in place of one that is still open. Returns its handle.
    pub fn open(app: &AppHandle, url: &Url) -> Result<isize, String> {
        let url = url.clone();
        on_main(app, move |app| {
            close();
            let hwnd = create_window(app, &url)?;
            match create_view(app, hwnd, &url) {
                Ok(view) => {
                    let _ = view.focus();
                    OPEN.with_borrow_mut(|open| *open = Some((hwnd, Rc::new(view))));
                    Ok(hwnd)
                }
                Err(e) => {
                    // SAFETY: our own window, on its thread
                    unsafe { DestroyWindow(hwnd as HWND) };
                    Err(e)
                }
            }
        })
    }

    /// Whether the check of `hwnd`'s site is passed; then, or once the user closed the window, everything is closed.
    pub fn look(app: &AppHandle, hwnd: isize, url: &Url) -> Result<Look, String> {
        let url = url.clone();
        on_main(app, move |_| {
            let view = OPEN.with_borrow(|open| match open {
                Some((open, view)) if *open == hwnd => Some(view.clone()),
                _ => None,
            });
            let Some(view) = view else {
                return Ok(Look::Closed); // another one took its place
            };
            // SAFETY: takes any handle
            if unsafe { IsWindow(hwnd as HWND) } == 0 {
                drop(view);
                close();
                return Ok(Look::Closed);
            }
            // an error here is a window on its way out: the next look finds it gone
            let cookies = view.cookies_for_url(url.as_str()).unwrap_or_default();
            drop(view);
            let Some(cookie) = cookies.iter().find(|c| c.name() == COOKIE_NAME) else {
                return Ok(Look::Waiting);
            };
            let domain = cookie.domain().or(url.host_str()).unwrap_or_default();
            let clearance = Clearance {
                value: cookie.value().to_owned(),
                domain: domain.to_owned(),
                path: cookie.path().unwrap_or("/").to_owned(),
                expires_at: cookie.expires_datetime().map(|t| t.unix_timestamp()),
            };
            close();
            Ok(Look::Passed(clearance))
        })
    }

    /// Closes the open window, if there is one. On the main thread.
    fn close() {
        if let Some((hwnd, view)) = OPEN.with_borrow_mut(Option::take) {
            drop(view);
            // SAFETY: our own window, on its thread; it may be gone already
            unsafe { DestroyWindow(hwnd as HWND) };
        }
    }

    fn create_window(app: &AppHandle, url: &Url) -> Result<isize, String> {
        let main = app.get_webview_window("main").ok_or("no main window")?;
        let owner = main.hwnd().map_err(|e| e.to_string())?.0 as HWND;
        let scale = main.scale_factor().unwrap_or(1.0);
        let (w, h) = ((SIZE.0 * scale) as i32, (SIZE.1 * scale) as i32);
        let at = main.outer_position().map_err(|e| e.to_string())?;
        let size = main.outer_size().map_err(|e| e.to_string())?;
        let x = at.x + (size.width as i32 - w) / 2;
        let y = at.y + (size.height as i32 - h) / 2;
        let class = wide(CLASS);
        let title = wide(&format!("Madoyomi: {}", url.host_str().unwrap_or_default()));
        // SAFETY: the strings outlive the calls. An owned window stays above its owner and is destroyed with it.
        // Registering the class again fails, which doesn't matter: the first one stays.
        let hwnd = unsafe {
            let instance = GetModuleHandleW(null());
            RegisterClassExW(&WNDCLASSEXW {
                cbSize: size_of::<WNDCLASSEXW>() as u32,
                lpfnWndProc: Some(DefWindowProcW),
                hInstance: instance,
                hIcon: LoadIconW(instance, APP_ICON as *const u16),
                hCursor: LoadCursorW(std::ptr::null_mut(), IDC_ARROW),
                lpszClassName: class.as_ptr(),
                ..std::mem::zeroed()
            });
            CreateWindowExW(
                0,
                class.as_ptr(),
                title.as_ptr(),
                WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN,
                x,
                y.max(0),
                w,
                h,
                owner,
                std::ptr::null_mut(),
                instance,
                null(),
            )
        };
        if hwnd.is_null() {
            return Err(std::io::Error::last_os_error().to_string());
        }
        // SAFETY: the window just made
        unsafe { ShowWindow(hwnd, SW_SHOW) };
        Ok(hwnd as isize)
    }

    fn create_view(app: &AppHandle, hwnd: isize, url: &Url) -> Result<wry::WebView, String> {
        // the app's own WebView2 folder, as Tauri uses it: one browser process, and a private profile in it
        let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
        let mut context = wry::WebContext::new(Some(dir));
        let window = Handle(NonZeroIsize::new(hwnd).ok_or("no window")?);
        wry::WebViewBuilder::new_with_web_context(&mut context)
            .with_url(url.as_str())
            .with_incognito(true)
            .with_devtools(false)
            .with_navigation_handler(|to| Url::parse(&to).is_ok_and(|to| is_site(&to)))
            .with_new_window_req_handler(|_, _| wry::NewWindowResponse::Deny)
            .with_download_started_handler(|_, _| false)
            .build(&window)
            .map_err(|e| e.to_string())
    }
}

#[cfg(not(windows))]
mod platform {
    use super::Clearance;
    use tauri::{AppHandle, Url};

    #[allow(dead_code)]
    pub enum Look {
        Waiting,
        Closed,
        Passed(Clearance),
    }

    pub fn open(_: &AppHandle, _: &Url) -> Result<isize, String> {
        Err("only on Windows".into())
    }

    pub fn look(_: &AppHandle, _: isize, _: &Url) -> Result<Look, String> {
        Ok(Look::Closed)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_sites_on_the_internet_open() {
        let ok = |s: &str| is_site(&Url::parse(s).unwrap());
        assert!(ok("https://example.com/path?q=1"));
        assert!(ok("http://93.184.216.34/"));
        for refused in [
            "file:///C:/Windows/win.ini",
            "tauri://localhost/",
            "http://tauri.localhost/",
            "http://localhost:1420/",
            "http://127.0.0.1:4567/api/graphql",
            "http://[::1]/",
            "http://0.0.0.0/",
            "javascript:alert(1)",
            "data:text/html,x",
        ] {
            assert!(!ok(refused), "{refused}");
        }
    }
}
