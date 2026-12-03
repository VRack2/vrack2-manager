import { NodeSizeMath } from './NodeSizeMath';

/**
 * Math class that computes device positions for the whole graph.
 *
 * Base implementation is a layered graph layout (Sugiyama-style):
 *   1. Collapse node cycles (SCCs) so cyclic devices share one layer, then
 *      assign each component to a layer via longest-path on the condensation.
 *   2. Stack the nodes of each layer, centered against the tallest layer.
 *   3. Advance the offset by each layer's maximum extent.
 *
 * SCC condensation is what keeps cyclic graphs compact: relaxing cycle edges
 * instead would escalate the cycle layer by layer on every pass and leave
 * empty columns (gaps of N * layerGap) between device clusters. This is an
 * extension point: pass a different LayerLayoutMath to change placement.
 */
export class LayerLayoutMath {
  constructor(opts = {}, sizeMath = new NodeSizeMath()) {
    this.opts = opts;
    this.sizeMath = sizeMath;
  }

  compute(model) {
    const direction = this.opts.direction ?? 'LR';
    const nodeGap = this.opts.nodeGap ?? 2;
    const layerGap = this.opts.layerGap ?? 4;
    const margin = this.opts.margin ?? 2;

    const sizes = new Map();
    const byId = new Map();
    for (const n of model.nodes) {
      sizes.set(n.id, this.sizeMath.compute(n));
      byId.set(n.id, n);
    }

    // primary  = extent along the layering axis (width for LR, height for TB)
    // secondary = extent along the stacking axis  (height for LR, width for TB)
    const primary = (id) => (direction === 'LR' ? sizes.get(id).width : sizes.get(id).height);
    const secondary = (id) => (direction === 'LR' ? sizes.get(id).height : sizes.get(id).width);

    // Deduplicated adjacency without self-loops: multi-port links between the
    // same device pair must not be counted twice by the component graph.
    const outgoing = new Map();
    for (const n of model.nodes) outgoing.set(n.id, []);
    for (const e of model.edges) {
      if (e.from.nodeId === e.to.nodeId) continue;
      const list = outgoing.get(e.from.nodeId);
      if (list && !list.includes(e.to.nodeId)) list.push(e.to.nodeId);
    }

    // Contract cycles. Devices wired in a loop (provider <-> client pairs are
    // the norm in vrack2) form a strongly connected component and share one
    // column. Layering raw edges instead cannot terminate on a cycle: each
    // relaxation pass escalates the whole cycle by one layer, and every extra
    // empty layer pushes the cluster apart by a full layerGap.
    const comp = this.components(outgoing);
    const compCount = model.nodes.length ? Math.max(...comp.values()) + 1 : 0;
    const compOut = Array.from({ length: compCount }, () => []);
    const compIndeg = new Array(compCount).fill(0);
    for (const [u, succ] of outgoing) {
      const cu = comp.get(u);
      for (const v of succ) {
        const cv = comp.get(v);
        if (cu === cv || compOut[cu].includes(cv)) continue;
        compOut[cu].push(cv);
        compIndeg[cv] += 1;
      }
    }

    // Longest-path layering of the component DAG via Kahn topological order.
    // The condensation is acyclic, so Kahn drains every component.
    const compLayer = new Map();
    const queue = [];
    for (let c = 0; c < compCount; c++) if (compIndeg[c] === 0) queue.push(c);
    const remaining = compIndeg.slice();
    for (let i = 0; i < queue.length; i++) {
      const u = queue[i];
      if (!compLayer.has(u)) compLayer.set(u, 0);
      for (const v of compOut[u]) {
        compLayer.set(v, Math.max(compLayer.get(v) ?? 0, compLayer.get(u) + 1));
        remaining[v] -= 1;
        if (remaining[v] === 0) queue.push(v);
      }
    }

    const layer = new Map();
    for (const n of model.nodes) layer.set(n.id, compLayer.get(comp.get(n.id)) ?? 0);

    const maxLayer = model.nodes.reduce((m, n) => Math.max(m, layer.get(n.id) ?? 0), 0);
    const layers = Array.from({ length: maxLayer + 1 }, () => []);
    for (const n of model.nodes) layers[layer.get(n.id) ?? 0].push(n.id);

    // Barycenter ordering: stack each layer by the average order of its
    // neighbours in the previous (then next) layer. Cuts edge crossings that
    // the raw insertion order would produce on branching graphs.
    const preds = new Map();
    const succs = new Map();
    for (const e of model.edges) {
      preds.set(e.to.nodeId, [...(preds.get(e.to.nodeId) ?? []), e.from.nodeId]);
      succs.set(e.from.nodeId, [...(succs.get(e.from.nodeId) ?? []), e.to.nodeId]);
    }
    const order = new Map();
    for (const ids of layers) ids.forEach((id, i) => order.set(id, i));
    for (const dir of ['fwd', 'bwd']) {
      const seq = dir === 'fwd' ? layers.slice(1) : layers.slice(0, -1).reverse();
      const neigh = dir === 'fwd' ? preds : succs;
      for (const ids of seq) {
        const bary = (id) => {
          const ns = (neigh.get(id) ?? []).filter((x) => order.has(x));
          if (ns.length === 0) return order.get(id);
          return ns.reduce((s, x) => s + order.get(x), 0) / ns.length;
        };
        ids.sort((a, b) => bary(a) - bary(b));
        ids.forEach((id, i) => order.set(id, i));
      }
    }

    const stackSize = (ids) =>
      ids.reduce((s, id) => s + secondary(id), 0) + Math.max(0, ids.length - 1) * nodeGap;
    const tallest = layers.reduce((m, ids) => Math.max(m, stackSize(ids)), 0);

    const nodes = [];
    let offset = margin;
    for (const ids of layers) {
      const layerPrimary = ids.reduce((m, id) => Math.max(m, primary(id)), 0);
      const stack = stackSize(ids);
      let cursor = margin + Math.max(0, (tallest - stack) / 2);

      for (const id of ids) {
        const s = sizes.get(id);
        const def = byId.get(id);
        const node = {
          id,
          label: def.label,
          type: def.type,
          compact: def.compact,
          chrome: def.chrome,
          x: 0,
          y: 0,
          width: s.width,
          height: s.height,
          inputGroups: s.inputGroups,
          outputGroups: s.outputGroups,
        };
        if (direction === 'LR') {
          node.x = offset;
          node.y = cursor;
        } else {
          node.y = offset;
          node.x = cursor;
        }
        nodes.push(node);
        cursor += secondary(id) + nodeGap;
      }
      offset += layerPrimary + layerGap;
    }

    return nodes;
  }

  /**
   * Iterative Tarjan SCC: node id -> component index. Nodes reachable from
   * each other (a cycle of devices) get the same index. Iterative on purpose:
   * deep device chains must not overflow the call stack.
   */
  components(outgoing) {
    const comp = new Map();
    const index = new Map();
    const low = new Map();
    const stack = [];
    const onStack = new Set();
    let next = 0;
    let cid = 0;
    for (const root of outgoing.keys()) {
      if (index.has(root)) continue;
      const frames = [{ id: root, pi: 0 }];
      index.set(root, next);
      low.set(root, next);
      next += 1;
      stack.push(root);
      onStack.add(root);
      while (frames.length > 0) {
        const frame = frames[frames.length - 1];
        const succ = outgoing.get(frame.id) ?? [];
        if (frame.pi < succ.length) {
          const v = succ[frame.pi++];
          if (!index.has(v)) {
            index.set(v, next);
            low.set(v, next);
            next += 1;
            stack.push(v);
            onStack.add(v);
            frames.push({ id: v, pi: 0 });
          } else if (onStack.has(v)) {
            low.set(frame.id, Math.min(low.get(frame.id), index.get(v)));
          }
        } else {
          frames.pop();
          if (frames.length > 0) {
            const parent = frames[frames.length - 1];
            low.set(parent.id, Math.min(low.get(parent.id), low.get(frame.id)));
          }
          if (low.get(frame.id) === index.get(frame.id)) {
            const id = cid++;
            let w;
            do {
              w = stack.pop();
              onStack.delete(w);
              comp.set(w, id);
            } while (w !== frame.id);
          }
        }
      }
    }
    return comp;
  }
}
