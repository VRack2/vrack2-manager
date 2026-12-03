//! Хранилище подключений VRack2 Manager и каталог его данных.

pub mod app_paths;
pub mod connection;
pub mod connections_store;

pub use app_paths::AppPaths;
pub use connection::Connection;
pub use connections_store::{ConnectionsStore, StoreError};
