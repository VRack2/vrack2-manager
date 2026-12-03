//! Каталог данных приложения: назначенный оболочкой каталог, собственный или
//! унаследованный Electron-каталог «V2 Manager» — данные не должны обнулиться
//! при переезде. Порт `app-paths.js`.

use std::ffi::OsString;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

pub const APP_DIR: &str = "vrack2-manager";
pub const LEGACY_DIR: &str = "V2 Manager";
pub const CONNECTIONS_FILE: &str = "connections.json";

pub struct AppPaths {
    root: PathBuf,
}

impl AppPaths {
    pub fn new(root: PathBuf) -> Self {
        AppPaths { root }
    }

    /// Каталог по умолчанию, определённый по текущему окружению.
    pub fn resolve(assigned: Option<&Path>) -> PathBuf {
        Self::resolve_with(
            assigned,
            |name| std::env::var_os(name),
            &home_dir(),
            std::env::consts::OS,
        )
    }

    /// Та же логика, но с подставляемым окружением — для тестов.
    ///
    /// Приоритет: каталог, где данные уже лежат — назначенный оболочкой,
    /// затем собственный, затем унаследованный; если данных нет нигде —
    /// назначенный (или собственный, если оболочка ничего не назначила).
    pub fn resolve_with(
        assigned: Option<&Path>,
        env: impl Fn(&str) -> Option<OsString>,
        home: &Path,
        platform: &str,
    ) -> PathBuf {
        let (modern, legacy) = roots(&env, home, platform);
        let populated = |dir: &Path| dir.join(CONNECTIONS_FILE).is_file();
        if let Some(dir) = assigned.filter(|d| populated(d)) {
            return dir.to_path_buf();
        }
        if populated(&modern) {
            return modern;
        }
        if populated(&legacy) {
            return legacy;
        }
        assigned.map(Path::to_path_buf).unwrap_or(modern)
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    pub fn file(&self, name: &str) -> PathBuf {
        self.root.join(name)
    }

    pub fn connections_file(&self) -> PathBuf {
        self.file(CONNECTIONS_FILE)
    }

    pub fn ensure(&self) -> io::Result<PathBuf> {
        fs::create_dir_all(&self.root)?;
        Ok(self.root.clone())
    }
}

fn roots(env: &impl Fn(&str) -> Option<OsString>, home: &Path, platform: &str) -> (PathBuf, PathBuf) {
    if platform == "macos" {
        let base = home.join("Library").join("Application Support");
        return (base.join(APP_DIR), base.join(LEGACY_DIR));
    }
    if platform == "windows" {
        let base = osstring_path(env("APPDATA")).unwrap_or_else(|| {
            home.join("AppData").join("Roaming")
        });
        return (base.join(APP_DIR), base.join(LEGACY_DIR));
    }
    let modern = osstring_path(env("XDG_DATA_HOME"))
        .unwrap_or_else(|| home.join(".local").join("share"))
        .join(APP_DIR);
    let legacy = osstring_path(env("XDG_CONFIG_HOME"))
        .unwrap_or_else(|| home.join(".config"))
        .join(LEGACY_DIR);
    (modern, legacy)
}

fn osstring_path(value: Option<OsString>) -> Option<PathBuf> {
    value.filter(|v| !v.is_empty()).map(PathBuf::from)
}

fn home_dir() -> PathBuf {
    if cfg!(windows) {
        std::env::var_os("USERPROFILE")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("."))
    } else {
        std::env::var_os("HOME")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("."))
    }
}
