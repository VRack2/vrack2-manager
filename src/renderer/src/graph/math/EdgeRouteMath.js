const PALETTE = [
  '#5b8def', // blue
  '#43c463', // green
  '#9c6bff', // violet
  '#ff6b9d', // pink
  '#ff9840', // orange
  '#ffd54f', // yellow
  '#26c6da', // cyan
  '#e0a96d', // tan
  '#f43f5e', // red
  '#34d399', // emerald
  '#a3e635', // lime
  '#38bdf8', // sky
  '#c084fc', // lavender
  '#e879f9', // fuchsia
  '#fbbf24', // amber
  '#2dd4bf', // teal
];

/**
 * Math class that turns resolved anchors into SVG edge paths + accent colors.
 *
 * Edges are cubic beziers that leave an output anchor going right and arrive
 * at an input anchor coming from the left (or the mirror of that, for reverse
 * direction). Each edge gets a stable color from a palette, shared by both of
 * its endpoint dots. This is an extension point: swap in a different router
 * (orthogonal, straight, ...) by passing another EdgeRouteMath.
 */
export class EdgeRouteMath {
  constructor(opts = {}) {
    this.opts = opts;
  }

  compute(model, nodes) {
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    // Port names may collide across directions on one device (e.g. OwenSlaveRTU
    // has "buffer" as both an input and an output). The edge endpoint's `dir`
    // (set by normalize: output -> input) picks the matching side first; the
    // opposite side stays as a fallback for malformed structures.
    const findPort = (node, portKey, dir) => {
      const preferred = dir === 'input' ? node.inputGroups : node.outputGroups;
      const other = dir === 'input' ? node.outputGroups : node.inputGroups;
      return (
        preferred.flatMap((g) => g.ports).find((p) => p.key === portKey) ??
        other.flatMap((g) => g.ports).find((p) => p.key === portKey)
      );
    };

    const edges = [];

    model.edges.forEach((e) => {
      const fromPort = findPort(nodeById.get(e.from.nodeId) ?? {}, e.from.portKey, e.from.dir);
      const toPort = findPort(nodeById.get(e.to.nodeId) ?? {}, e.to.portKey, e.to.dir);
      if (!fromPort?.anchor || !toPort?.anchor) return;
      const color = hashColor(e.id);

      // Tint both endpoint ports with this edge's color.
      fromPort.color = color;
      toPort.color = color;

      edges.push({ id: e.id, from: fromPort.anchor, to: toPort.anchor, color });
    });

    return edges;
  }
}

/**
 * Stable color for a connection: djb2 hash of its unique id mapped into the
 * fixed palette. Same id -> same color, always.
 */
function hashColor(id) {
  let h = 5381;
  for (let i = 0; i < id.length; i++) h = ((h << 5) + h + id.charCodeAt(i)) | 0;
  return PALETTE[(h >>> 0) % PALETTE.length];
}

/** Build an SVG path (in units) between two anchors. */
export function edgePath(from, to, opts = {}) {
  const curvature = opts.curvature ?? 0.45;
  const minReach = opts.minReach ?? 1.5;
  const sign = to.x >= from.x ? 1 : -1;
  const reach = Math.max(minReach, Math.abs(to.x - from.x) * curvature);
  const c1x = from.x + sign * reach;
  const c2x = to.x - sign * reach;
  return `M ${round(from.x)} ${round(from.y)} C ${round(c1x)} ${round(from.y)}, ${round(c2x)} ${round(to.y)}, ${round(to.x)} ${round(to.y)}`;
}

function round(n) {
  return Math.round(n * 100) / 100;
}
