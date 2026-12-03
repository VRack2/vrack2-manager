# Миграция на новый унифицированный журнал VRack2 (для v2manager)

Что изменилось в платформе (`vrack2-service`, устройство `vrack2.Journal` на мастере) и что должен использовать новый дашборд.

## Главное

Раньше у каждого сервиса был свой журнал (`./journals/<serviceId>/`: таблицы `device_log`, `port_log`, метрики в VRackDB) и команды шли через submaster конкретного сервиса. Теперь **один унифицированный журнал уровня платформы**: стор `./journals/vrack2` (vrack2-journal-db), три таблицы:

| Таблица | Содержимое | Схема |
|---|---|---|
| `service_event` | события каналов устройств | `{ts, svc, device, event, data, trace}` |
| `service_port` | исходящие порт-пуши | `{ts, svc, device, port, data}` |
| `service_metric` | метрики (Graphite-подобные тир-бакеты r500/r1000/… с rollups min/max/sum/count/last/first) | `{ts, svc, device, metric, value}` |

Все команды журнала — **команды главного процесса мастера**, отвечаются независимо от того, запущен ли сервис (не submaster-команды, сервис не нужно поднимать для чтения истории). Уровень доступа — 3 (низкий).

## Идентификатор контейнера (`service` параметр)

Единая схема для всех команд журнала и метрик:

- `<serviceId>` (например `backup-server`) — контейнер сервиса (устройства сервиса);
- `worker::<serviceId>` (например `worker::backup-server`) — главный контейнер процесса воркера (метрики устройства `Service`: `memory.*` и т.п.);
- `vrack2` — сам мастер (его события и метрики теперь тоже в журнале; отдельной таблицы `device_log` и boot-класса `ServiceLogger` больше нет).

## Команды: старые → новые

| Старое (удалено) | Новое |
|---|---|
| `serviceLog` / `serviceLogClear` per-service (submaster, `vrack2.ServiceJournal`/`ServiceLogger`) | `serviceLog` / `serviceLogClear` — мастер, параметр `service` = id контейнера |
| `systemMetric` (метрики мастера) | `serviceDeviceMetric` с `service: "vrack2"` |
| `serviceMetric` (метрики сервиса, VRackDB `DeviceMetrics`) | `serviceDeviceMetric` с `service: "<svc>"` или `"worker::<svc>"` |
| чтение истории только при запущенном сервисе | все команды работают всегда |

`vrack2.ServiceLogger`, `vrack2.ServiceJournal` удалены из `list.json` — любые ссылки на них в конфигах/коде нужно убрать.

## Новые команды (полные контракты)

### `serviceLog` — чтение событий + порт-пушей
Параметры: `service` (обяз.), `limit` (1..100000, по умолч. 20 — последние записи), `device` (фильтр), `type` (`port|notify|alert|event|terminal|error|terminate`), `since`/`until` (мс или спека `"now-3d"`; `until` по умолч. `"now"`).

Возврат: `{ entries: { count, captions: ["t","l","n","type","device","port","value"], rows: [[ts, ts, 1, "notify", "Mcp", null, "started"], ...] }, total }`.
- `port` = `null` для событий устройств; для пушей — имя порта.
- Подряд идущие одинаковые значения компактируются в одну запись: `t` — время первой, `l` — время последней, `n` — число повторов.
- `total` — всего записей в выборке (до компакции).

### `serviceLogStats` — статистика по бакетам
Параметры: `service` (обяз.), `period` (`"start:end"`, мс или `"now-1h"`-спеки; по умолч. `now-24h:now`), `interval` (`"15m"|"1h"|"1d"|"1w"` или мс; по умолч. `1h`), `types` (массив), `devices` (массив), `maxBuckets` (2..20000, по умолч. 5000).

Возврат: `{ start, end, interval, total, buckets: { count, captions: ["start","end","senders"], rows } }`, где `senders` — массив пар `[device, byType]`.

### `serviceLogClear` — очистка журнала одного сервиса
Параметры: `service`. Удаляет его строки из `service_event`/`service_port` (другие сервисы не трогает); метрические тиры сохраняются. Возврат: `{ cleared, removedRows }`.

### `serviceLogSet` — тумблеры захвата (live + persist в meta сервиса)
Параметры: `service`, `journal` = `{ events, ports, metrics }` или `null` (сброс к дефолтам). Дефолты: `events`/`metrics` — вкл, `ports` — выкл (логирование портов всегда opt-in). Возврат: `{ journal }` — эффективная конфигурация.
Персист — плоские ключи в `<id>.meta.json`: `journalEvents`, `journalMetrics`, `journalPorts`. У мастера тумблеров нет: его события/метрики пишутся всегда, порт-пуши мастера не пишутся.

### `serviceDeviceMetric` — ЕДИНЫЙ интерфейс чтения метрик (вместо systemMetric/serviceMetric)
Параметры (все обязательные, кроме `func`): `service` (id контейнера, см. выше), `device`, `metric` (путь метрики), `period` (`"now-1h:now"`), `precision` (размер бакета: интервал `"30s"` или число точек), `func` (`last|first|min|max|avg|sum`, по умолч. `last`).

Возврат: `{ relevant, start, end, rows: [{time, value}] }` (`time` в секундах; формат — как в документации чтений vrack2-journal-db).

## Подводные камни

- **Регистр**: события/порты хранятся как есть (регистр device сохраняется, напр. `Mcp`, `Guard`); **метрики приводятся к нижнему регистру** — в `serviceDeviceMetric` `device`/`metric` передавать строчными.
- **Метрики мастера** (`cpu`, `memory`, uptime и т.п. устройства `System` и др.) — читать через `serviceDeviceMetric` с `service: "vrack2"`. В старом дашборде это был `addMetric(...)` на `systemMetric` — заменить (в старом vrack2-manager: `src/classes/Metrics.js` default command → `serviceDeviceMetric`, `IndexView.vue` → `addMetric('vrack2', ...)`).
- **Метрики процесса сервиса** (memory воркера) — `service: "worker::<svc>"`, устройство `Service`; метрики устройств сервиса — `service: "<svc>"`.
- История до апгрейда унификации в новых таблицах отсутствует (пер-service сторы удалены); старые `./journals/<serviceId>/` больше не пишутся.
- События мастера (`service: "vrack2"`) включают `notify/terminal/error/alert/event/terminate` его устройств (System, Mcp, WSProvider, …) — удобно для диагностики самой платформы.
- `limit` в `serviceLog` — количество последних записей (не первых): дашборд должен просить `limit` и отображать хвост.

## Где смотреть актуальные контракты

- `vrack2-service/devices/vrack2/ai-docs/api/Journal.md` — справочник устройства Journal;
- `vrack2-service/ai-doc-en/04-platform.md` (раздел журнала), `03-device.md` (метрики);
- `vrack2-service/devices/vrack2/docs/ServiceFile.md` (rus, тумблеры журнала);
- MCP-инструменты платформы: `service_log`, `service_log_stats`, `service_log_set`, `service_log_clear` (через `command_execute` доступны и `serviceDeviceMetric`, `serviceCommandInfo` — карточка команды).
