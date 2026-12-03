//! Одна активная сессия на приложение и прокси к ней для маршрутов
//! `session:*`. Порт `session-manager.js`: переключение подключения сначала
//! закрывает текущее, сбой открытия снимает сессию.

use crate::event_sink::EventSink;
use crate::session_error::SessionError;
use crate::session_snapshot::SessionSnapshot;
use crate::vrack_session::VrackSession;
use serde_json::Value;
use std::sync::{Arc, Mutex};
use vrack2_store::{Connection, ConnectionsStore};

pub struct SessionManager {
    store: Arc<ConnectionsStore>,
    sink: Arc<dyn EventSink>,
    current: Mutex<Option<Arc<VrackSession>>>,
}

impl SessionManager {
    pub fn new(store: Arc<ConnectionsStore>, sink: Arc<dyn EventSink>) -> Self {
        SessionManager {
            store,
            sink,
            current: Mutex::new(None),
        }
    }

    /// Открыть подключение по id; уже активная сессия закрывается первой.
    pub async fn open(&self, id: &str) -> Result<SessionSnapshot, SessionError> {
        let previous = self.current.lock().expect("current lock").take();
        if let Some(previous) = previous {
            previous.close().await;
        }

        let record = self
            .store
            .get(id)
            .ok_or_else(|| SessionError::NotFound(id.to_string()))?;
        let conn = Connection::from_value(&record)
            .ok_or_else(|| SessionError::NotFound(id.to_string()))?;

        let session = Arc::new(VrackSession::new(conn, Arc::clone(&self.sink)));
        *self.current.lock().expect("current lock") = Some(Arc::clone(&session));

        match session.open().await {
            Ok(snapshot) => Ok(snapshot),
            Err(error) => {
                self.clear_if_current(&session);
                Err(error)
            }
        }
    }

    /// Сброс сессии; статус `closed` всё равно уходит в UI (сессия держит
    /// ссылку на приёмник событий).
    pub async fn close(&self) {
        let session = self.current.lock().expect("current lock").take();
        if let Some(session) = session {
            session.close().await;
        }
    }

    pub fn sync(&self) -> Result<SessionSnapshot, SessionError> {
        Ok(self.session()?.snapshot())
    }

    pub async fn command(&self, command: &str, payload: Value) -> Result<Value, SessionError> {
        self.session()?.command(command, payload).await
    }

    pub async fn subscribe(&self, service: &str, device: &str, target: &str) -> Result<(), SessionError> {
        self.session()?.subscribe(service, device, target).await
    }

    pub async fn unsubscribe(&self, service: &str, device: &str, target: &str) -> Result<(), SessionError> {
        self.session()?.unsubscribe(service, device, target).await
    }

    pub fn device_snapshot(&self, service: &str, device: &str) -> Result<Value, SessionError> {
        self.session()?.device_snapshot(service, device)
    }

    pub fn channels_snapshot(&self) -> Result<Value, SessionError> {
        self.session()?.channels_snapshot()
    }

    pub fn session(&self) -> Result<Arc<VrackSession>, SessionError> {
        self.current
            .lock()
            .expect("current lock")
            .clone()
            .ok_or(SessionError::NoSession)
    }

    fn clear_if_current(&self, session: &Arc<VrackSession>) {
        let mut current = self.current.lock().expect("current lock");
        let same = current
            .as_ref()
            .map(|held| Arc::ptr_eq(held, session))
            .unwrap_or(false);
        if same {
            *current = None;
        }
    }
}
