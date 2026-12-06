// The desktop shell (docs/24-milestone-v0.3-spec.md, 11.3): a window around the
// built client. Everything the game does happens in the client and on the server.
// The shell only opens the system browser for Google sign-in and hands the
// azalea://auth link that comes back to the client (section 9).

// No console window behind the game on Windows in a release build.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;

fn main() {
    tauri::Builder::default()
        // First: a second launch (such as the sign-in link opening the app) passes its
        // link to the window that is already open instead of starting another game.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|_app| {
            // Windows and Linux learn the azalea:// scheme from the installer. A build run
            // straight from the folder (or an AppImage) registers it here instead.
            #[cfg(any(windows, target_os = "linux"))]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                _app.deep_link().register_all()?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("the Azalea window could not start");
}
