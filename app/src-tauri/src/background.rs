//! "Keep running in the background": closing the window hides it to the system tray instead of quitting, so library
//! checks and downloads go on.
//!
//! - The first close asks ([`CLOSE_ASKED_EVENT`], the UI's CloseDialog) and the answer is kept in
//!   `<data dir>/background.json`; Settings -> General changes it. Until there is an answer the window stays open. A
//!   second close while the question is open quits, so a page that can't answer never keeps the app open.
//! - The tray icon is there while the setting is on: a click opens the window, its menu has Open and Quit. Without a
//!   tray icon (Windows refused it) the window is minimized instead, so it can always be reached. Opening Madoyomi
//!   again shows the window too (src/instance.rs).
//! - A start at sign-in (src/autostart.rs) opens no window, only the tray icon, whatever the setting: closing the window
//!   later still does what the setting says.
//! - [`HIDDEN_EVENT`] tells the UI that nobody sees it now: it pauses an episode in the window and auto-scroll.

use crate::autostart;
use crate::settings_file;
use crate::sidecar::Backend;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, CloseRequestApi, Emitter, Manager};

/// The Tauri event that asks the user what closing the window does.
pub const CLOSE_ASKED_EVENT: &str = "close-asked";
/// The Tauri event sent when the window goes to the tray.
pub const HIDDEN_EVENT: &str = "window-hidden";
const SETTINGS_FILE: &str = "background.json";
const TRAY_ID: &str = "main";

/// `<data dir>/background.json`.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct StoredSettings {
    /// Whether closing the window keeps Madoyomi running; `None` until the user has chosen.
    pub keep_running: Option<bool>,
    /// The next start shows the window even with `--background`: an update and a restart from the app pass its
    /// arguments on, and the user is there.
    pub show_next_start: bool,
}

/// What Settings -> General shows.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundSettings {
    pub keep_running: bool,
    /// Whether Madoyomi starts with Windows; `null` when this build isn't installed.
    pub start_with_windows: Option<bool>,
}

impl BackgroundSettings {
    fn of(stored: &StoredSettings, start_with_windows: Option<bool>) -> Self {
        Self {
            keep_running: stored.keep_running == Some(true),
            start_with_windows,
        }
    }

    fn now(stored: &StoredSettings) -> Self {
        Self::of(stored, autostart::is_on())
    }
}

/// The answer to the question at the first close.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CloseAnswer {
    Quit,
    Background,
    /// The question was closed: the window stays, and the next close asks again.
    Cancel,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OnClose {
    Ask,
    Quit,
    Hide,
}

/// What closing the window does. `asking`: the question is open.
pub fn on_close(keep_running: Option<bool>, asking: bool) -> OnClose {
    match keep_running {
        Some(true) => OnClose::Hide,
        Some(false) => OnClose::Quit,
        None if asking => OnClose::Quit,
        None => OnClose::Ask,
    }
}

/// Managed by Tauri.
#[derive(Default)]
pub struct Background {
    asking: AtomicBool,
}

fn settings_path(app: &AppHandle) -> PathBuf {
    app.state::<Backend>().data_dir().join(SETTINGS_FILE)
}

fn log(app: &AppHandle, msg: &str) {
    app.state::<Backend>()
        .log_shell(&format!("background: {msg}"));
}

/// Whether this start opens the window: always, but at sign-in only when the app itself asked for it
/// ([`show_next_start`], which counts once).
fn opens_window(in_background: bool, path: &Path) -> bool {
    let mut stored: StoredSettings = settings_file::load(path);
    let asked = std::mem::take(&mut stored.show_next_start);
    if asked {
        let _ = settings_file::save(&stored, path);
    }
    asked || !in_background
}

/// At start, once the backend is managed: the window (made hidden, tauri.conf.json), or only the tray icon at sign-in.
pub fn start(app: &AppHandle) {
    let path = settings_path(app);
    let stored: StoredSettings = settings_file::load(&path);
    let window = opens_window(autostart::in_background(std::env::args_os().skip(1)), &path);
    if window {
        show(app);
    } else {
        log(app, "started with Windows, in the tray");
    }
    if (!window || stored.keep_running == Some(true))
        && let Err(e) = set_tray(app, true)
    {
        log(app, &format!("no tray icon: {e}"));
        if !window && let Some(main) = app.get_webview_window("main") {
            let _ = main.minimize();
        }
    }
}

/// Before the app restarts by itself (after an update, or a failed one).
pub fn show_next_start(app: &AppHandle) {
    let path = settings_path(app);
    let mut stored: StoredSettings = settings_file::load(&path);
    stored.show_next_start = true;
    if let Err(e) = settings_file::save(&stored, &path) {
        log(app, &format!("the next start may stay in the tray: {e}"));
    }
}

/// The main window is about to close (its X, Alt+F4, the taskbar).
pub fn close_requested(app: &AppHandle, api: &CloseRequestApi) {
    let stored: StoredSettings = settings_file::load(&settings_path(app));
    let background = app.state::<Background>();
    match on_close(
        stored.keep_running,
        background.asking.load(Ordering::SeqCst),
    ) {
        OnClose::Quit => {}
        OnClose::Hide => {
            api.prevent_close();
            hide(app);
        }
        OnClose::Ask => {
            api.prevent_close();
            background.asking.store(true, Ordering::SeqCst);
            let _ = app.emit(CLOSE_ASKED_EVENT, ());
        }
    }
}

/// Shows the window, in front, wherever it was: in the tray, minimized or behind others.
pub fn show(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let _ = window.show();
    if window.is_minimized().unwrap_or(false) {
        let _ = window.unminimize();
    }
    let _ = window.set_focus();
}

fn hide(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let _ = match set_tray(app, true) {
        Ok(()) => window.hide(),
        Err(e) => {
            log(app, &format!("no tray icon, minimizing instead: {e}"));
            window.minimize()
        }
    };
    let _ = app.emit(HIDDEN_EVENT, ());
}

fn quit(app: &AppHandle) {
    app.exit(0);
}

/// Adds or removes the tray icon.
fn set_tray(app: &AppHandle, wanted: bool) -> tauri::Result<()> {
    if app.tray_by_id(TRAY_ID).is_some() == wanted {
        return Ok(());
    }
    if !wanted {
        app.remove_tray_by_id(TRAY_ID);
        return Ok(());
    }
    let open = MenuItem::with_id(app, "open", "Open Madoyomi", true, None::<&str>)?;
    let exit = MenuItem::with_id(app, "quit", "Quit Madoyomi", true, None::<&str>)?;
    let mut tray = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("Madoyomi")
        .menu(&Menu::with_items(app, &[&open, &exit])?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show(app),
            "quit" => quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

fn save_keep_running(app: &AppHandle, on: bool) -> Result<StoredSettings, String> {
    let path = settings_path(app);
    let mut stored: StoredSettings = settings_file::load(&path);
    stored.keep_running = Some(on);
    settings_file::save(&stored, &path)?;
    log(
        app,
        if on {
            "closing the window keeps Madoyomi running"
        } else {
            "closing the window quits"
        },
    );
    Ok(stored)
}

#[tauri::command]
pub fn get_background_settings(app: AppHandle) -> BackgroundSettings {
    let stored: StoredSettings = settings_file::load(&settings_path(&app));
    BackgroundSettings::now(&stored)
}

/// The switch in Settings -> General.
#[tauri::command]
pub fn set_start_with_windows(app: AppHandle, on: bool) -> Result<BackgroundSettings, String> {
    autostart::set(on, crate::sidecar::data_dir_from_args().as_deref())?;
    log(
        &app,
        if on {
            "starts with Windows"
        } else {
            "no longer starts with Windows"
        },
    );
    Ok(get_background_settings(app))
}

/// The switch in Settings -> General, which also answers the question for good.
#[tauri::command]
pub fn set_keep_running(app: AppHandle, on: bool) -> Result<BackgroundSettings, String> {
    if on {
        set_tray(&app, true).map_err(|e| format!("Windows gave no tray icon: {e}"))?;
    }
    let stored = save_keep_running(&app, on)?;
    if !on {
        let _ = set_tray(&app, false);
    }
    Ok(BackgroundSettings::now(&stored))
}

/// The user answered the question [`CLOSE_ASKED_EVENT`] asked. What was asked for happens even when the answer can't be
/// saved; the next close asks again then.
#[tauri::command]
pub fn answer_close(app: AppHandle, answer: CloseAnswer) {
    app.state::<Background>()
        .asking
        .store(false, Ordering::SeqCst);
    let keep = match answer {
        CloseAnswer::Cancel => return,
        CloseAnswer::Quit => false,
        CloseAnswer::Background => true,
    };
    if let Err(e) = save_keep_running(&app, keep) {
        log(&app, &format!("couldn't save the answer: {e}"));
    }
    if keep { hide(&app) } else { quit(&app) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_first_close_asks_and_a_second_one_quits() {
        assert_eq!(on_close(None, false), OnClose::Ask);
        assert_eq!(on_close(None, true), OnClose::Quit);
    }

    #[test]
    fn the_answer_decides_every_later_close() {
        for asking in [false, true] {
            assert_eq!(on_close(Some(true), asking), OnClose::Hide);
            assert_eq!(on_close(Some(false), asking), OnClose::Quit);
        }
    }

    #[test]
    fn nothing_is_chosen_until_the_user_does() {
        let dir = std::env::temp_dir().join(format!("madoyomi-bg-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let path = dir.join(SETTINGS_FILE);
        let stored: StoredSettings = settings_file::load(&path);
        assert_eq!(stored.keep_running, None);
        assert!(!BackgroundSettings::of(&stored, None).keep_running);

        let on = StoredSettings {
            keep_running: Some(true),
            ..Default::default()
        };
        settings_file::save(&on, &path).unwrap();
        assert_eq!(settings_file::load::<StoredSettings>(&path), on);
        assert_eq!(
            serde_json::to_value(BackgroundSettings::of(&on, Some(false))).unwrap(),
            serde_json::json!({"keepRunning": true, "startWithWindows": false})
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_start_at_sign_in_opens_no_window_except_after_a_restart_from_the_app() {
        let dir = std::env::temp_dir().join(format!("madoyomi-bg-start-{}", std::process::id()));
        let path = dir.join(SETTINGS_FILE);
        assert!(opens_window(false, &path));
        assert!(!opens_window(true, &path));
        assert!(!path.exists());

        let asked = StoredSettings {
            keep_running: Some(false),
            show_next_start: true,
        };
        settings_file::save(&asked, &path).unwrap();
        assert!(opens_window(true, &path));
        // once
        assert!(!opens_window(true, &path));
        let stored: StoredSettings = settings_file::load(&path);
        assert_eq!(stored.keep_running, Some(false));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn the_ui_sends_the_answers_in_lowercase() {
        for (text, answer) in [
            ("quit", CloseAnswer::Quit),
            ("background", CloseAnswer::Background),
            ("cancel", CloseAnswer::Cancel),
        ] {
            assert_eq!(
                serde_json::from_value::<CloseAnswer>(text.into()).unwrap(),
                answer
            );
        }
    }
}
