//! "Start with Windows": Madoyomi's entry among the apps Windows opens at sign-in, which opens it in the tray
//! ([`BACKGROUND_ARG`]; src/background.rs).
//!
//! - The entry is the value [`NAME`] under `HKCU\...\CurrentVersion\Run`, for this user only (no admin). There is no
//!   copy of the setting: Windows' own list is the truth, so removing it there turns the switch off.
//! - Task Manager and Windows' settings switch an entry off without removing it, in `StartupApproved\Run`. That counts
//!   as off, and turning the switch on here turns the entry on there.
//! - Only for an installed copy: the entry of a dev build would point into its build folder.
//! - The per-user installer's uninstall removes the value (Tauri's template does); an update keeps it. The MSI's
//!   uninstall leaves it, and Windows skips an entry whose program is gone.

use crate::updater::InstallKind;
use std::ffi::OsStr;
use std::path::Path;

/// On the command line of the start at sign-in: no window, only the tray icon.
pub const BACKGROUND_ARG: &str = "--background";
/// The entry's name; Tauri's uninstaller removes the one with the product's name.
const NAME: &str = "Madoyomi";
const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const APPROVED: &str = r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";

/// Whether this start is the one at sign-in.
pub fn in_background(args: impl IntoIterator<Item = std::ffi::OsString>) -> bool {
    args.into_iter().any(|a| a == BACKGROUND_ARG)
}

/// Whether Madoyomi starts with Windows; `None` when this build isn't installed.
pub fn is_on() -> Option<bool> {
    if InstallKind::current() == InstallKind::None {
        return None;
    }
    let exe = std::env::current_exe().ok()?;
    Some(platform::is_on(RUN, APPROVED, &exe))
}

/// Adds or removes the entry. `data_dir`: the one from `--data-dir`, which the start at sign-in needs too.
pub fn set(on: bool, data_dir: Option<&Path>) -> Result<(), String> {
    if InstallKind::current() == InstallKind::None {
        return Err("This build isn't installed, so it can't start with Windows.".into());
    }
    let command = if on {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        Some(command(&exe, data_dir))
    } else {
        None
    };
    platform::set(RUN, APPROVED, command.as_deref())
        .map_err(|e| format!("Windows didn't take the change: {e}"))
}

fn command(exe: &Path, data_dir: Option<&Path>) -> String {
    let mut command = format!("{} {BACKGROUND_ARG}", quoted(exe.as_os_str()));
    if let Some(dir) = data_dir {
        command.push_str(" --data-dir ");
        command.push_str(&quoted(dir.as_os_str()));
    }
    command
}

/// A path as one argument: in quotes, with the backslashes at its end doubled, or the last would escape the quote.
fn quoted(path: &OsStr) -> String {
    let path = path.to_string_lossy();
    let end = path.len() - path.trim_end_matches('\\').len();
    format!("\"{path}{}\"", "\\".repeat(end))
}

/// Whether `command` starts `exe`, whatever its arguments.
fn starts(command: &str, exe: &Path) -> bool {
    let exe = quoted(exe.as_os_str()).to_lowercase();
    command.to_lowercase().starts_with(&exe)
}

/// Whether a `StartupApproved` value says off: its first byte is odd. No value, or an even one, is on.
fn switched_off(approved: Option<&[u8]>) -> bool {
    approved.and_then(<[u8]>::first).is_some_and(|b| b % 2 == 1)
}

#[cfg(windows)]
mod platform {
    use super::{NAME, starts, switched_off};
    use std::io;
    use std::path::Path;
    use winreg::RegKey;
    use winreg::enums::HKEY_CURRENT_USER;

    fn user() -> RegKey {
        RegKey::predef(HKEY_CURRENT_USER)
    }

    pub fn is_on(run: &str, approved: &str, exe: &Path) -> bool {
        let command: Option<String> = user()
            .open_subkey(run)
            .and_then(|key| key.get_value(NAME))
            .ok();
        let approved = user()
            .open_subkey(approved)
            .and_then(|key| key.get_raw_value(NAME))
            .ok();
        command.is_some_and(|c| starts(&c, exe))
            && !switched_off(approved.as_ref().map(|v| v.bytes.as_ref()))
    }

    pub fn set(run: &str, approved: &str, command: Option<&str>) -> io::Result<()> {
        let (key, _) = user().create_subkey(run)?;
        match command {
            Some(command) => key.set_value(NAME, &command)?,
            None => absent_is_fine(key.delete_value(NAME))?,
        }
        // without a value there, Windows takes the entry as on
        let (key, _) = user().create_subkey(approved)?;
        absent_is_fine(key.delete_value(NAME))
    }

    fn absent_is_fine(result: io::Result<()>) -> io::Result<()> {
        match result {
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
            other => other,
        }
    }
}

#[cfg(not(windows))]
mod platform {
    use std::io;
    use std::path::Path;

    pub fn is_on(_: &str, _: &str, _: &Path) -> bool {
        false
    }

    pub fn set(_: &str, _: &str, _: Option<&str>) -> io::Result<()> {
        Err(io::ErrorKind::Unsupported.into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const EXE: &str = r"C:\Users\A B\AppData\Local\Madoyomi\madoyomi.exe";

    #[test]
    fn the_command_opens_the_same_madoyomi_in_the_background() {
        let exe = Path::new(EXE);
        assert_eq!(
            command(exe, None),
            format!("\"{EXE}\" --background"),
            "a path with a space stays one argument"
        );
        assert_eq!(
            command(exe, Some(Path::new(r"D:\my data\"))),
            format!("\"{EXE}\" --background --data-dir \"D:\\my data\\\\\"")
        );
    }

    #[test]
    fn an_entry_of_another_copy_is_not_this_one() {
        let exe = Path::new(EXE);
        assert!(starts(&command(exe, None), exe));
        assert!(starts(&command(exe, None).to_uppercase(), exe));
        assert!(!starts(
            r#""C:\Program Files\Madoyomi\madoyomi.exe" --background"#,
            exe
        ));
    }

    #[test]
    fn only_the_start_at_sign_in_is_in_the_background() {
        let args = |a: &[&str]| a.iter().map(std::ffi::OsString::from).collect::<Vec<_>>();
        assert!(in_background(args(&["--data-dir", "x", "--background"])));
        assert!(!in_background(args(&["--data-dir", "x"])));
    }

    #[test]
    fn task_manager_can_switch_the_entry_off() {
        assert!(!switched_off(None));
        assert!(!switched_off(Some(&[2, 0, 0, 0])));
        assert!(switched_off(Some(&[3, 0, 0, 0, 1, 2])));
        assert!(!switched_off(Some(&[])));
    }

    #[cfg(windows)]
    #[test]
    fn the_entry_goes_in_and_out_of_the_registry() {
        use winreg::enums::{HKEY_CURRENT_USER, REG_BINARY};
        use winreg::{RegKey, RegValue};
        // keys of the test's own, not Windows' list
        let root = format!(r"Software\madoyomi-test-{}", std::process::id());
        let (run, approved) = (format!(r"{root}\Run"), format!(r"{root}\Approved"));
        let exe = Path::new(EXE);
        let user = RegKey::predef(HKEY_CURRENT_USER);

        assert!(!platform::is_on(&run, &approved, exe));
        platform::set(&run, &approved, Some(&command(exe, None))).unwrap();
        assert!(platform::is_on(&run, &approved, exe));

        // Task Manager's "Disabled", then on again here
        let off = RegValue {
            bytes: vec![3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0].into(),
            vtype: REG_BINARY,
        };
        let (key, _) = user.create_subkey(&approved).unwrap();
        key.set_raw_value(NAME, &off).unwrap();
        assert!(!platform::is_on(&run, &approved, exe));
        platform::set(&run, &approved, Some(&command(exe, None))).unwrap();
        assert!(platform::is_on(&run, &approved, exe));

        platform::set(&run, &approved, None).unwrap();
        assert!(!platform::is_on(&run, &approved, exe));
        // off twice is fine
        platform::set(&run, &approved, None).unwrap();
        user.delete_subkey_all(&root).unwrap();
    }
}
