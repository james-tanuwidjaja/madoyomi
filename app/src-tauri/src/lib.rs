mod autostart;
mod background;
mod diagnostics;
mod instance;
mod settings_file;
mod sidecar;
mod site_check;
mod updater;
mod video_host;

use std::sync::Arc;
use tauri::{Manager, RunEvent, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Before anything else starts: opened again, Madoyomi shows the window of the one that runs (src/instance.rs).
    let instance = match instance::claim(
        sidecar::known_data_dir().as_deref(),
        !autostart::in_background(std::env::args_os().skip(1)),
    ) {
        instance::Claim::First(instance) => instance,
        instance::Claim::AlreadyRunning => return,
    };
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        // The save dialog of Export logs and the downloads folder picker, used from Rust only.
        .plugin(tauri_plugin_dialog::init())
        // The app's own updates (src/updater.rs), driven from Rust; the feed and the key in tauri.conf.json.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(updater::AppUpdates::new())
        .manage(background::Background::default())
        .manage(instance)
        .setup(|app| {
            // The video window mpv draws into when episodes play in the Madoyomi window (src/video_host.rs): made
            // before the backend starts, which gets its handle, and kept at the window's size.
            let video_wid = app.get_webview_window("main").and_then(|main| {
                let host = video_host::VideoHost::create(&main);
                let wid = host.env_value();
                let hwnd = host.hwnd();
                app.manage(host);
                if hwnd != 0 {
                    let handle = app.handle().clone();
                    main.on_window_event(move |event| {
                        let size = match event {
                            WindowEvent::Resized(size) => *size,
                            WindowEvent::ScaleFactorChanged { new_inner_size, .. } => {
                                *new_inner_size
                            }
                            _ => return,
                        };
                        handle
                            .state::<video_host::VideoHost>()
                            .fit(size.width, size.height);
                    });
                }
                wid
            });
            // Start the JVM backend right away. The UI follows it through the `backend-status` event and
            // `get_backend_status`, and gets `{ baseUrl, token }` from `get_backend_info` once it is healthy.
            app.manage(sidecar::Backend::start(app.handle(), video_wid));
            // Shows the window, or not at sign-in; closing it may keep Madoyomi running in the tray
            // (src/background.rs).
            background::start(app.handle());
            if let Some(main) = app.get_webview_window("main") {
                let handle = app.handle().clone();
                main.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        background::close_requested(&handle, api);
                    }
                });
            }
            let handle = app.handle().clone();
            app.state::<Arc<instance::Instance>>()
                .listen(move || background::show(&handle));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            sidecar::get_backend_status,
            sidecar::get_backend_info,
            sidecar::had_data,
            sidecar::restart_backend,
            sidecar::open_backend_logs,
            sidecar::log_from_ui,
            background::get_background_settings,
            background::set_keep_running,
            background::set_start_with_windows,
            background::answer_close,
            diagnostics::export_logs,
            diagnostics::pick_folder,
            site_check::open_site_check,
            updater::get_app_update_settings,
            updater::set_app_update_check,
            updater::skip_app_update,
            updater::check_app_update,
            updater::install_app_update,
            updater::go_back_to_old_design,
            updater::restart_app,
            video_host::set_video_host,
            video_host::set_video_insets,
            video_host::video_host_available,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if let RunEvent::ExitRequested { .. } | RunEvent::Exit = event {
                app.state::<Arc<instance::Instance>>().closing();
            }
            if let RunEvent::Exit = event {
                // Normal shutdown: the backend closes its database. Crashes are covered by the Windows job object.
                app.state::<sidecar::Backend>().stop();
            }
        });
}
