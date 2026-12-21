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
  const raw = {};
  for (const [id, dev] of Object.entries(devices ?? {})) {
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

    raw[id] = {
      type: dev.type ?? id,
      ports,
      inputs,
      outputs,
    };
  }
  return raw;
}
