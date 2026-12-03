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

    for (const [port, conn] of Object.entries(dev.inputs ?? {})) {
      ports.push({ port, direct: 'input' });
      inputs[port] = toConnList(conn).map(cleanConn);
    }

    for (const [port, conns] of Object.entries(dev.outputs ?? {})) {
      ports.push({ port, direct: 'output' });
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
