// Жизненный цикл Node-sidecar'а: запуск, handshake endpoint'а моста, остановка.
//
// Обмен — только через каналы процессов:
//   stdin  — держим открытым; его закрытие (смерть оболочки) = сигнал к остановке;
//   stdout — одна машиночитаемая строка `V2-BRIDGE {json}` с портом и токеном;
//   stderr — обычный лог, уводится в консоль dev-сборки.
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::io::{BufRead, BufReader};
use std::path::PathBuf;
use std::process::{Child, ChildStderr, ChildStdout, Command, Stdio};
use std::sync::mpsc;
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

const MARKER: &str = "V2-BRIDGE ";
const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(15);
const DEFAULT_HOST: &str = "127.0.0.1";

/// Endpoint WS-моста sidecar'а, который оболочка вкладывает в webview.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct BridgeInfo {
    pub host: String,
    pub port: u16,
    pub token: String,
}

impl BridgeInfo {
    pub fn ws_url(&self) -> String {
        let host = if self.host.is_empty() {
            DEFAULT_HOST.to_string()
        } else {
            self.host.clone()
        };
        format!("ws://{host}:{}/bridge", self.port)
    }
}

/// Запущенный процесс sidecar'а. Пока жив держится `Child` — его закрытие
/// убивает процесс (сироты с занятым портом не остаются).
pub struct Sidecar {
    child: Child,
}

impl Sidecar {
    pub fn spawn(app: &AppHandle) -> Result<(Sidecar, BridgeInfo), String> {
        let token = new_token();
        let launch = resolve_launch(app)?;
        let mut cmd = Command::new(&launch.program);
        cmd.args(&launch.args)
            .env("V2_BRIDGE_TOKEN", &token)
            .env("V2_APP_VERSION", app.package_info().version.to_string())
            .env("V2_PLATFORM", node_platform())
            .env("V2_PPID", std::process::id().to_string())
            .env_remove("ELECTRON_RUN_AS_NODE")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
             .stderr(Stdio::piped());
        // Windows: без этого флага дочерний процесс GUI-приложения получает
        // собственное консольное окно — рядом с окном приложения висит чёрный
        // прямоугольник с путём к vrack2-sidecar.exe.
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        if let Some(dir) = app.path().app_data_dir().ok() {
            cmd.env("V2_DATA_DIR", dir);
        }

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("не удалось запустить sidecar ({}): {e}", launch.label))?;
        drain(child.stderr.take());
        let info = read_handshake(child.stdout.take(), &token)?;
        Ok((Sidecar { child }, info))
    }

    pub fn shutdown(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

// Логи sidecar'а в консоль сборки как есть: у них свой префикс [sidecar].
fn drain(stream: Option<ChildStderr>) {
    let Some(stream) = stream else { return };
    thread::spawn(move || {
        for line in BufReader::new(stream).lines().map_while(Result::ok) {
            eprintln!("{line}");
        }
    });
}

// Читает stdout sidecar'а до строки handshake; остальное — в лог.
// Таймер нужен, чтобы не зависнуть, если sidecar упал на старте.
fn read_handshake(stream: Option<ChildStdout>, token: &str) -> Result<BridgeInfo, String> {
    let Some(stream) = stream else {
        return Ok(BridgeInfo {
            host: DEFAULT_HOST.to_string(),
            port: 0,
            token: token.to_string(),
        });
    };
    let (tx, rx) = mpsc::channel::<BridgeInfo>();
    thread::spawn(move || {
        let mut sent = false;
        for line in BufReader::new(stream).lines().map_while(Result::ok) {
            if !sent {
                if let Some(json) = line.strip_prefix(MARKER) {
                    match serde_json::from_str::<BridgeInfo>(json) {
                        Ok(info) => {
                            sent = true;
                            let _ = tx.send(info);
                            continue;
                        }
                        Err(e) => eprintln!("[sidecar] bad handshake: {e}"),
                    }
                }
            }
            eprintln!("{line}");
        }
    });

    let info = rx
        .recv_timeout(HANDSHAKE_TIMEOUT)
        .map_err(|_| "sidecar не сообщил endpoint моста (timeout)".to_string())?;
    Ok(BridgeInfo {
        token: token.to_string(),
        ..info
    })
}

/// Запущенный процесс во managed-state, чтобы убить его при выходе из приложения.
pub struct SidecarState(pub Mutex<Option<Sidecar>>);

/// Endpoint моста во managed-state: нужен при повторном создании окна (macOS dock).
#[derive(Clone)]
pub struct Endpoint(pub BridgeInfo);

/// Запуск + регистрация состояния. Падение sidecar'а не фатально: окно
/// открывается, а renderer показывает «мост недоступен».
pub fn start(app: &AppHandle) -> BridgeInfo {
    let (info, sidecar) = match Sidecar::spawn(app) {
        Ok((child, info)) => (info, Some(child)),
        Err(err) => {
            eprintln!("[vrack2-manager] {err}");
            (
                BridgeInfo {
                    host: DEFAULT_HOST.to_string(),
                    port: 0,
                    token: String::new(),
                },
                None,
            )
        }
    };
    app.manage(SidecarState(Mutex::new(sidecar)));
    app.manage(Endpoint(info.clone()));
    info
}

pub fn shutdown(app: &AppHandle) {
    let Some(state) = app.try_state::<SidecarState>() else {
        return;
    };
    kill(&state);
}

// Отдельная функция, чтобы MutexGuard гарантированно освобождался раньше,
// чем завершается заимствование из managed-state.
fn kill(state: &SidecarState) {
    if let Ok(mut guard) = state.0.lock() {
        if let Some(mut sidecar) = guard.take() {
            sidecar.shutdown();
        }
    }
}

/// Диагностика для renderer'а: тем же путём, что и initialization script.
#[tauri::command]
pub fn bridge_endpoint(state: tauri::State<'_, Endpoint>) -> BridgeInfo {
    state.0.clone()
}

/// Имя платформы в нотации Node: renderer сравнивает `platform === "darwin"`,
/// а std::env::consts::OS на macOS отдаёт "macos".
pub fn node_platform() -> &'static str {
    match std::env::consts::OS {
        "macos" => "darwin",
        "windows" => "win32",
        other => other,
    }
}

struct Launch {
    program: String,
    args: Vec<String>,
    label: String,
}

fn resolve_launch(app: &AppHandle) -> Result<Launch, String> {
    if let Some(launch) = launch_from_env() {
        return Ok(launch);
    }
    // dev: исходники sidecar'а рядом с манифестом crate — правки применяются сразу.
    if cfg!(debug_assertions) {
        if let Some(launch) = launch_from_source() {
            return Ok(launch);
        }
    }
    if let Some(launch) = launch_from_resources(app) {
        return Ok(launch);
    }
    if let Some(launch) = launch_from_source() {
        return Ok(launch);
    }
    Err("sidecar не найден: соберите dist/sidecar или укажите V2_SIDECAR_CMD".to_string())
}

// V2_SIDECAR_CMD — полный переопределённый командный ряд (отладка, CI).
fn launch_from_env() -> Option<Launch> {
    let spec = std::env::var("V2_SIDECAR_CMD").ok()?;
    let mut parts = spec.split_whitespace().map(str::to_string);
    let program = parts.next()?;
    Some(Launch {
        program,
        args: parts.collect(),
        label: spec,
    })
}

// Собранный sidecar: сначала единый бинарник (bun compile / externalBin),
// затем JS-бандл из ресурсов + системный node.
fn launch_from_resources(app: &AppHandle) -> Option<Launch> {
    let dir = app.path().resource_dir().ok()?;
    // bun дописывает windows-целям .exe — искать надо ровно под этим именем.
    let name = if cfg!(windows) {
        "vrack2-sidecar.exe"
    } else {
        "vrack2-sidecar"
    };
    let bin = dir.join("binaries").join(name);
    if bin.exists() {
        return Some(Launch {
            program: bin.to_string_lossy().to_string(),
            args: vec![],
            label: bin.display().to_string(),
        });
    }
    let entry = dir.join("sidecar").join("index.js");
    if entry.exists() {
        return Some(Launch {
            program: node_bin(),
            args: vec![entry.to_string_lossy().to_string()],
            label: entry.display().to_string(),
        });
    }
    None
}

fn launch_from_source() -> Option<Launch> {
    let entry = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("src")
        .join("sidecar")
        .join("index.js");
    if !entry.exists() {
        return None;
    }
    Some(Launch {
        program: node_bin(),
        args: vec![entry.to_string_lossy().to_string()],
        label: entry.display().to_string(),
    })
}

fn node_bin() -> String {
    std::env::var("V2_NODE_BIN").unwrap_or_else(|_| "node".to_string())
}

// Одноразовый токен моста: к ephemeral-порту на loopback может подключиться
// любой локальный процесс, поэтому доступ — только по токену из handshake.
fn new_token() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let mut first = DefaultHasher::new();
    (nanos, std::process::id(), std::env::args().count()).hash(&mut first);
    let a = first.finish();
    let mut second = DefaultHasher::new();
    (a, nanos ^ 0x5deec0_de, std::ptr::addr_of!(nanos) as usize).hash(&mut second);
    format!("{a:016x}{:016x}", second.finish())
}
