/**
 * Adapter: full service structure (from `structureGet`) -> RawStructure
 * subgraph centered on one device — the input of the local connection
 * scheme. The layered LR layout then places the source column on the left,
 * the center device in the middle and the target column on the right.
 *
 * The center device keeps ALL of its ports (connected or not) and renders as
 * a full card (name header, port-group titles, type footer).
 *
 * Every neighbor renders as one port-group INSIDE a single merged column
 * card (no header, no footer, `chrome` descriptor switches them off):
 *   - `deviceId~in` (left column) — all neighbor ports feeding the center's
 *     inputs; ports are `direct: 'output'` (anchors on the card's right edge,
 *     facing the center).
 *   - `deviceId~out` (right column) — all neighbor ports receiving the
 *     center's outputs; ports are `direct: 'input'` (anchors on the left
 *     edge).
 * A port's group key is the neighbor's device id, so each device appears as
 * a titled section inside the continuous column card. Port keys are namespaced
 * `device.port` to stay unique inside the merged node, and the center's
 * connection references are rewritten to `~in`/`~out` + namespaced port keys.
 * Splitting the neighbors into acyclic source/target columns keeps every edge
 * flowing left-to-right; connections between other devices are dropped.
 */
const toConnList = (conn) => (conn == null ? [] : Array.isArray(conn) ? conn : [conn]);

const IN_SUFFIX = '~in';
const OUT_SUFFIX = '~out';
const COLUMN_CHROME = { header: false, footer: false };

export function toLocalStructure(devices, deviceId) {
  const center = (devices ?? {})[deviceId];
  if (!center) return {};

  const ports = [];
  const seen = new Set();
  const addPort = (port, direct, meta) => {
    if (seen.has(port)) return;
    seen.add(port);
    ports.push({
      port,
      direct,
      type: meta && meta.type,
      description: meta && meta.description,
    });
  };

  for (const p of center.ports ?? []) {
    if (p.direct === 'input' || p.direct === 'output') addPort(p.port, p.direct, p);
  }
  // Ports present only in the connection maps (defensive: payloads without
  // the `ports` array still render).
  for (const port of Object.keys(center.inputs ?? {})) addPort(port, 'input');
  for (const port of Object.keys(center.outputs ?? {})) addPort(port, 'output');

  const inputs = {};
  const outputs = {};

  // Merged column cards: one continuous card per side of the center.
  const inNode = { id: deviceId + IN_SUFFIX, ports: [], seen: new Set(), outputs: {} };
  const outNode = { id: deviceId + OUT_SUFFIX, ports: [], seen: new Set(), inputs: {} };

  const addColumnPort = (column, neighborId, neighborPort, centerPort, centerConns) => {
    if (!(devices ?? {})[neighborId] || neighborId === deviceId) return null;
    const key = `${neighborId}.${neighborPort}`;
    if (!column.seen.has(key)) {
      column.seen.add(key);
      // A source-port feeds the center (output side of the column); a
      // target-port receives from it (input side).
      column.ports.push({ port: key, direct: column === inNode ? 'output' : 'input' });
      const bucket = column === inNode ? column.outputs : column.inputs;
      (bucket[key] ??= []).push({ device: deviceId, port: centerPort });
    }
    centerConns.push({ device: column.id, port: key });
    return key;
  };

  for (const [port, conn] of Object.entries(center.inputs ?? {})) {
    inputs[port] = [];
    for (const c of toConnList(conn)) {
      addColumnPort(inNode, c.device, c.port, port, inputs[port]);
    }
  }
  for (const [port, conn] of Object.entries(center.outputs ?? {})) {
    outputs[port] = [];
    for (const c of toConnList(conn)) {
      addColumnPort(outNode, c.device, c.port, port, outputs[port]);
    }
  }

  const raw = { [deviceId]: { type: center.type ?? deviceId, ports, inputs, outputs } };
  if (inNode.ports.length > 0) {
    raw[inNode.id] = {
      label: '',
      chrome: COLUMN_CHROME,
      ports: inNode.ports,
      inputs: {},
      outputs: inNode.outputs,
    };
  }
  if (outNode.ports.length > 0) {
    raw[outNode.id] = {
      label: '',
      chrome: COLUMN_CHROME,
      ports: outNode.ports,
      inputs: outNode.inputs,
      outputs: {},
    };
  }
  return raw;
}
