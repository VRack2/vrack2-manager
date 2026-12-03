//! Сессионный слой: одна активная сессия, карта сервисов и каналы устройств.
//! Имена событий, состояний и снапшотов совпадают с эталонным сайдкером,
//! поэтому renderer не меняется.

pub mod device_channels;
pub mod event_sink;
pub mod probe;
pub mod service_channel;
pub mod session_error;
pub mod session_manager;
pub mod session_snapshot;
pub mod session_status;
pub mod vrack_session;

pub use device_channels::{DeviceChannels, DeviceUpdate, RENDER_TARGET};
pub use event_sink::{EventSink, MCP_CHANNEL, SESSION_CHANNEL};
pub use probe::{probe, ProbeResult, PROBE_TIMEOUT};
pub use service_channel::{ServiceChannel, SERVICE_CHANNEL};
pub use session_error::SessionError;
pub use session_manager::SessionManager;
pub use session_snapshot::SessionSnapshot;
pub use session_status::SessionStatus;
pub use vrack_session::{VrackSession, SESSION_TIMEOUT};
