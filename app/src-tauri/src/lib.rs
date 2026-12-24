mod diagnostics;
mod sidecar;
mod site_check;
mod updater;
mod video_host;

use tauri::{Manager, RunEvent, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        // The save dialog of Export logs and the downloads folder picker, used from Rust only.
        .plugin(tauri_plugin_dialog::init())
        // The app's own updates (src/updater.rs), driven from Rust; the feed and the key in tauri.conf.json.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(updater::AppUpdates::new())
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
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            sidecar::get_backend_status,
            sidecar::get_backend_info,
            sidecar::had_data,
            sidecar::restart_backend,
            sidecar::open_backend_logs,
            sidecar::log_from_ui,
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
            if let RunEvent::Exit = event {
                // Normal shutdown: the backend closes its database. Crashes are covered by the Windows job object.
                app.state::<sidecar::Backend>().stop();
            }
        });
}
