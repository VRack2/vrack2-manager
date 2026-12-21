/**
 * Normalize any raw service structure into a generic Model.
 *
 * - Ports are split into a group key (prefix before the first dot) and a
 *   display label (the remainder). Ports without a dot belong to "main".
 * - Edges are collected from both `outputs` (source -> target) and `inputs`
 *   (target -> source) and de-duplicated, so any consistent structure works.
 *   Each endpoint carries `dir` ('output' for the source, 'input' for the
 *   target): VRack2 connections are always output -> input and port names may
 *   repeat on both sides of the same device.
 *
 * @param {Record<string, object>} structure — map of device id -> device definition
 * @returns {{ nodes: object[], edges: object[] }}
 */
export function normalize(structure) {
  const nodes = [];
  const edges = [];
  const seen = new Set();
  const known = new Set(Object.keys(structure ?? {}));

  const addEdge = (fromNode, fromPort, toNode, toPort) => {
    if (fromNode === toNode) return;
    // Drop references to unknown devices (typo or malformed connection data)
    // so a phantom edge can never corrupt the layout's topological pass.
    if (!known.has(fromNode) || !known.has(toNode)) return;
    const id = `${fromNode}:${fromPort}\u2192${toNode}:${toPort}`;
    if (seen.has(id)) return;
    seen.add(id);
    // VRack2 connections are always output -> input. A device may reuse the
    // same port name on both sides (e.g. OwenSlaveRTU "buffer"), so each edge
    // endpoint carries the side it must bind to; without it the router cannot
    // tell a same-named input apart from an output and anchors both ends of an
    // edge to the same side.
    edges.push({
      id,
      from: { nodeId: fromNode, portKey: fromPort, dir: 'output' },
      to: { nodeId: toNode, portKey: toPort, dir: 'input' },
    });
  };

  for (const [id, raw] of Object.entries(structure ?? {})) {
    const ports = (raw.ports ?? []).map((p) => {
      const key = p.port;
      const dot = key.indexOf('.');
      const groupKey = dot >= 0 ? key.slice(0, dot) : 'main';
      // Adapters may carry a short display label (resource ports name the
      // object only — the wire already shows the provider).
      const label = p.label ?? (dot >= 0 ? key.slice(dot + 1) : key);
      return {
        key,
        label,
        direction: p.direct,
        groupKey,
        description: p.description,
        type: p.type,
      };
    });

    for (const [portKey, conns] of Object.entries(raw.outputs ?? {})) {
      for (const c of conns ?? []) addEdge(id, portKey, c.device, c.port);
    }
    for (const [portKey, conns] of Object.entries(raw.inputs ?? {})) {
      for (const c of conns ?? []) addEdge(c.device, c.port, id, portKey);
    }

    nodes.push({
      id,
      label: raw.label ?? id,
      type: raw.type ?? id,
      ports,
      compact: raw.compact === true,
      chrome: raw.chrome ?? null,
    });
  }

  return { nodes, edges };
}

/** Display title for a port group. */
export function groupTitle(groupKey, direction) {
  if (groupKey === 'main') {
    return direction === 'input' ? 'MAIN INPUTS' : 'MAIN OUTPUTS';
  }
  return groupKey.toUpperCase();
}
