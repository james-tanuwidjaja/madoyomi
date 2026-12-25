//! One Madoyomi per data dir. Opening it again shows the window of the one that runs, which may be in the tray
//! (src/background.rs), instead of a second one on the same database.
//!
//! The first one owns a named mutex for as long as its process lives. A second one asks it to show its window through
//! a named event and ends once the first has answered through another. A first one that is quitting doesn't answer: its
//! process ends, the mutex comes free, and the second one starts as usual. Two data dirs (`--data-dir`) are two
//! Madoyomis.

use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

pub enum Claim {
    /// This process is the data dir's Madoyomi.
    First(Arc<Instance>),
    /// Another one is.
    AlreadyRunning,
}

/// This process's claim on its data dir, managed by Tauri. It ends with the process.
pub struct Instance {
    /// `None` where there are no named events (not Windows, or Windows refused them): any number may run.
    signals: Option<platform::Signals>,
    closing: AtomicBool,
}

/// Claims `data_dir`. With `show`, a Madoyomi that already runs there shows its window (not for a start at sign-in). Call it on the main thread: the mutex belongs to the thread that made it.
pub fn claim(data_dir: Option<&Path>, show: bool) -> Claim {
    let first = |signals| {
        Claim::First(Arc::new(Instance {
            signals,
            closing: AtomicBool::new(false),
        }))
    };
    let Some(dir) = data_dir else {
        return first(None);
    };
    match platform::claim(&name(dir), show) {
        platform::Claimed::First(signals) => first(signals),
        platform::Claimed::AlreadyRunning => Claim::AlreadyRunning,
    }
}

/// The same for every spelling of a path that differs in case or in its slashes.
fn name(dir: &Path) -> String {
    let text = dir.to_string_lossy().to_lowercase().replace('/', "\\");
    // FNV-1a: the same in every version of the app, unlike the standard library's hasher
    let hash = text
        .trim_end_matches('\\')
        .bytes()
        .fold(0xcbf2_9ce4_8422_2325_u64, |h, b| {
            (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3)
        });
    format!("Local\\Madoyomi-{hash:016x}")
}

impl Instance {
    /// Runs `show` on a thread of its own each time Madoyomi is opened again.
    pub fn listen(self: &Arc<Self>, show: impl Fn() + Send + 'static) {
        if self.signals.is_none() {
            return;
        }
        let this = self.clone();
        let spawned = std::thread::Builder::new()
            .name("instance".into())
            .spawn(move || {
                let Some(signals) = &this.signals else { return };
                while signals.wait_for_show() {
                    if !this.closing.load(Ordering::SeqCst) {
                        show();
                        signals.shown();
                    }
                }
            });
        if let Err(e) = spawned {
            eprintln!("instance: {e}");
        }
    }

    /// From now on this process is on its way out: one opened now waits for its end, then starts.
    pub fn closing(&self) {
        self.closing.store(true, Ordering::SeqCst);
    }
}

#[cfg(windows)]
mod platform {
    use windows_sys::Win32::Foundation::{
        CloseHandle, ERROR_ALREADY_EXISTS, GetLastError, HANDLE, WAIT_ABANDONED_0, WAIT_OBJECT_0,
    };
    use windows_sys::Win32::System::Threading::{
        CreateEventW, CreateMutexW, INFINITE, ResetEvent, SetEvent, WaitForMultipleObjects,
        WaitForSingleObject,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{ASFW_ANY, AllowSetForegroundWindow};

    /// How long a second one waits for the first to answer or to end: longer than stopping the backend takes.
    const ANSWER_MS: u32 = 20_000;

    pub enum Claimed {
        First(Option<Signals>),
        AlreadyRunning,
    }

    /// The two events, by which a second process asks (`show`) and the first answers (`shown`). Both reset by
    /// themselves once waited for.
    pub struct Signals {
        show: HANDLE,
        shown: HANDLE,
    }

    // The handles are only waited on, set and reset, which any thread may do.
    unsafe impl Send for Signals {}
    unsafe impl Sync for Signals {}

    impl Signals {
        fn create(name: &str) -> Option<Self> {
            let event = |suffix: &str| {
                let name = wide(&format!("{name}-{suffix}"));
                // SAFETY: the name outlives the call
                unsafe { CreateEventW(std::ptr::null(), 0, 0, name.as_ptr()) }
            };
            let signals = Self {
                show: event("show"),
                shown: event("shown"),
            };
            (!signals.show.is_null() && !signals.shown.is_null()).then_some(signals)
        }

        /// Blocks until another process asks; false when it can't wait.
        pub fn wait_for_show(&self) -> bool {
            // SAFETY: the handle lives as long as `self`
            unsafe { WaitForSingleObject(self.show, INFINITE) == WAIT_OBJECT_0 }
        }

        pub fn shown(&self) {
            // SAFETY: as above
            unsafe { SetEvent(self.shown) };
        }
    }

    impl Drop for Signals {
        fn drop(&mut self) {
            for handle in [self.show, self.shown] {
                if !handle.is_null() {
                    // SAFETY: made in `create`, closed only here
                    unsafe { CloseHandle(handle) };
                }
            }
        }
    }

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(Some(0)).collect()
    }

    pub fn claim(name: &str, show: bool) -> Claimed {
        let mutex_name = wide(name);
        // SAFETY: the name outlives the call. The mutex's handle is never closed: Windows does it, and frees the mutex,
        // when the process ends.
        let (mutex, existed) = unsafe {
            let mutex = CreateMutexW(std::ptr::null(), 1, mutex_name.as_ptr());
            (mutex, GetLastError() == ERROR_ALREADY_EXISTS)
        };
        let signals = Signals::create(name);
        if mutex.is_null() || !existed {
            return Claimed::First(signals);
        }
        if !show {
            return Claimed::AlreadyRunning;
        }
        let Some(signals) = signals else {
            return Claimed::First(None);
        };
        // SAFETY: the handles are open, and the array outlives the call
        let answer = unsafe {
            ResetEvent(signals.shown);
            // the one that runs may take the focus this process has from the user's click
            AllowSetForegroundWindow(ASFW_ANY);
            SetEvent(signals.show);
            WaitForMultipleObjects(2, [signals.shown, mutex].as_ptr(), 0, ANSWER_MS)
        };
        if answer == WAIT_OBJECT_0 + 1 || answer == WAIT_ABANDONED_0 + 1 {
            // it ended without an answer, so this one takes over; its own request isn't for itself
            // SAFETY: as above
            unsafe { ResetEvent(signals.show) };
            return Claimed::First(Some(signals));
        }
        Claimed::AlreadyRunning
    }
}

#[cfg(not(windows))]
mod platform {
    pub enum Claimed {
        First(Option<Signals>),
        #[allow(dead_code)]
        AlreadyRunning,
    }

    pub struct Signals;

    impl Signals {
        pub fn wait_for_show(&self) -> bool {
            false
        }

        pub fn shown(&self) {}
    }

    pub fn claim(_: &str, _: bool) -> Claimed {
        Claimed::First(None)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_folder_has_one_name_however_it_is_written() {
        let of = |s: &str| name(Path::new(s));
        assert_eq!(of(r"C:\Users\A\Madoyomi"), of(r"c:\users\a\madoyomi\"));
        assert_eq!(of("D:/scratch/one"), of(r"D:\scratch\one"));
        assert_ne!(of(r"D:\scratch\one"), of(r"D:\scratch\two"));
        assert!(!of(r"D:\a")["Local\\".len()..].contains('\\'));
    }

    #[cfg(windows)]
    mod on_windows {
        use super::*;
        use std::sync::mpsc;
        use std::thread;

        fn folder(test: &str) -> std::path::PathBuf {
            std::env::temp_dir().join(format!("madoyomi-{test}-{}", std::process::id()))
        }

        /// Threads stand in for processes: a mutex belongs to its thread, and is freed when the thread ends.
        fn first_on_a_thread(
            dir: std::path::PathBuf,
            closing: bool,
        ) -> (mpsc::Receiver<()>, mpsc::Sender<()>, thread::JoinHandle<()>) {
            let (ready_tx, ready) = mpsc::channel();
            let (end, ended) = mpsc::channel::<()>();
            let (shown_tx, shown) = mpsc::channel();
            let thread = thread::spawn(move || {
                let Claim::First(instance) = claim(Some(&dir), true) else {
                    panic!("nothing else runs in this folder");
                };
                instance.listen(move || shown_tx.send(()).unwrap_or(()));
                if closing {
                    instance.closing();
                }
                ready_tx.send(()).unwrap();
                let _ = ended.recv();
            });
            ready.recv().unwrap();
            (shown, end, thread)
        }

        #[test]
        fn a_second_one_shows_the_first_and_ends() {
            let dir = folder("second");
            let (shown, end, thread) = first_on_a_thread(dir.clone(), false);
            // a start at sign-in leaves the window as it is
            assert!(matches!(claim(Some(&dir), false), Claim::AlreadyRunning));
            assert!(shown.try_recv().is_err());
            assert!(matches!(claim(Some(&dir), true), Claim::AlreadyRunning));
            assert!(shown.try_recv().is_ok());
            // another data dir is another Madoyomi
            assert!(matches!(
                claim(Some(&folder("other")), true),
                Claim::First(_)
            ));
            drop(end);
            thread.join().unwrap();
        }

        #[test]
        fn one_opened_while_the_first_quits_waits_and_starts() {
            let dir = folder("closing");
            let (shown, end, thread) = first_on_a_thread(dir.clone(), true);
            let second = thread::spawn(move || matches!(claim(Some(&dir), true), Claim::First(_)));
            thread::sleep(std::time::Duration::from_millis(200));
            assert!(!second.is_finished());
            drop(end);
            thread.join().unwrap();
            assert!(second.join().unwrap());
            assert!(shown.try_recv().is_err());
        }
    }
}
