/**
 * Adapter: legacy vrack2 structure (from `structureGet`) -> RawStructure
 * (the input format of GraphCanvas / GraphEngine).
 *
 * Legacy device shape:
 *   {
 *     type: 'service.Device',
 *     display: { row, col, ... },            // ignored — the new engine auto-lays out
 *     inputs:  { [port]: null | { device, port } | [{ device, port }] },
 *     outputs: { [port]: [{ device, port }] },
 *   }
 *
 * RawStructure device shape:
 *   {
 *     type: 'service.Device',
 *     ports:   [{ port, direct: 'input' | 'output' }],
 *     inputs:  { [port]: [{ device, port }] },
 *     outputs: { [port]: [{ device, port }] },
 *   }
 */
const cleanConn = (c) => ({ device: c.device, port: c.port });

// Connections arrive either as a single object (legacy), an array (current
// server format) or null/absent (unconnected port). Normalize to an array.
const toConnList = (conn) => (conn == null ? [] : Array.isArray(conn) ? conn : [conn]);

export function toRawStructure(devices) {
  const list = Object.entries(devices ?? {});

  // Resource contract: a published name (key or its alias value) -> the
  // provider device and the output port carrying it. Resolve entries are
  // paired against this registry, so object maps become ordinary wires.
  const providers = new Map();
  for (const [id, dev] of list) {
    for (const [key, alias] of Object.entries(dev.publish ?? {})) {
      const port = `publish.${key}`;
      if (!providers.has(key)) providers.set(key, { device: id, port });
      if (typeof alias === 'string' && alias !== key && !providers.has(alias)) {
        providers.set(alias, { device: id, port });
      }
    }
  }

  const raw = {};
  for (const [id, dev] of list) {
    const ports = [];
    const inputs = {};
    const outputs = {};

    // Per-port metadata (type, description) lives in the server's `ports`
    // array; carry it onto the derived port so the canvas can highlight it.
    const meta = new Map(
      (Array.isArray(dev.ports) ? dev.ports : []).map((p) => [p && p.port, p]),
    );

    for (const [port, conn] of Object.entries(dev.inputs ?? {})) {
      const m = meta.get(port) ?? {};
      ports.push({ port, direct: 'input', type: m.type, description: m.description });
      inputs[port] = toConnList(conn).map(cleanConn);
    }

    for (const [port, conns] of Object.entries(dev.outputs ?? {})) {
      const m = meta.get(port) ?? {};
      ports.push({ port, direct: 'output', type: m.type, description: m.description });
      outputs[port] = toConnList(conns).map(cleanConn);
    }

    // Object resources: publish -> output ports, resolve -> input ports
    // wired to the provider's publish port (groups PUBLISH / RESOLVE). The
    // display label is the object name only (no device key) — the wire shows
    // the provider; the full key lives in the port key for tooltips.
    // Object name only: drop the kind/device prefix before the first dot
    // ("BackupDB.chartTable" -> "chartTable"). The colon inside is part of
    // the object identity — driveId is namespaced `<provider>:<name>`
    // (vrack2-storage StorageManager.driveUpdate), so it stays intact.
    const objectLabel = (key) => {
      const dot = key.indexOf('.');
      return dot >= 0 ? key.slice(dot + 1) : key;
    };
    for (const key of Object.keys(dev.publish ?? {})) {
      ports.push({
        port: `publish.${key}`,
        direct: 'output',
        type: 'resource',
        label: objectLabel(key),
      });
      outputs[`publish.${key}`] = [];
    }
    for (const [key, alias] of Object.entries(dev.resolve ?? {})) {
      const from = providers.get(key) ?? providers.get(alias);
      ports.push({
        port: `resolve.${key}`,
        direct: 'input',
        type: 'resource',
        label: objectLabel(key),
      });
      inputs[`resolve.${key}`] = from ? [{ device: from.device, port: from.port }] : [];
    }

    raw[id] = {
      type: dev.type ?? id,
      ports,
      inputs,
      outputs,
    };
  }
  return raw;
}
