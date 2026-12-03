// Приёмник событий: то, что сайдкер отправлял по WebSocket-мосту, Tauri
// рассылает штатными событиями. Каналы те же — `session:event` и `mcp:event`,
// payload — тот же конверт `{ event, payload }`.
use serde_json::Value;
use tauri::{AppHandle, Emitter};
use vrack2_session::EventSink;

pub struct TauriEventSink {
    handle: AppHandle,
}

impl TauriEventSink {
    pub fn new(handle: &AppHandle) -> Self {
        TauriEventSink {
            handle: handle.clone(),
        }
    }
}

impl EventSink for TauriEventSink {
    fn send(&self, channel: &str, payload: Value) {
        // Ошибка доставки невозможна для зарегистрированного окна; игнорируем,
        // как сайдкер игнорировал переполненный буфер сокета.
        let _ = self.handle.emit(channel, payload);
    }
}
