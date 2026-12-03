import { normalize } from './normalize';
import { NodeSizeMath } from './math/NodeSizeMath';
import { LayerLayoutMath } from './math/LayerLayoutMath';
import { EdgeRouteMath, edgePath } from './math/EdgeRouteMath';

/**
 * The graph engine — a structure-agnostic orchestrator.
 *
 * It normalizes any raw structure, delegates the math to three pluggable
 * classes (sizing, layout, edge routing), then resolves port anchors, edge
 * paths and canvas bounds into a renderable Scene.
 *
 * Interactivity:
 *   - setNodePosition() records a user-chosen position (grid-snapped) and
 *     layout() keeps it, so devices can be dragged and re-snap to the grid.
 */
export class GraphEngine {
  /**
   * @param {object} structure — RawStructure (map of device -> definition)
   * @param {{
   *   unit?: number,
   *   sizeMath?: NodeSizeMath,
   *   layoutMath?: LayerLayoutMath,
   *   edgeMath?: EdgeRouteMath,
   *   sizeOptions?: object,
   *   layoutOptions?: object,
   *   edgeOptions?: object,
   * }} [options]
   */
  constructor(structure, options = {}) {
    this.model = normalize(structure);
    this.unit = options.unit ?? 44;
    this.sizeMath = options.sizeMath ?? new NodeSizeMath(options.sizeOptions);
    this.layoutMath = options.layoutMath ?? new LayerLayoutMath(options.layoutOptions, this.sizeMath);
    this.edgeMath = options.edgeMath ?? new EdgeRouteMath(options.edgeOptions);
    this.positions = new Map();
  }

  get pixelsPerUnit() {
    return this.unit;
  }

  setUnit(unit) {
    this.unit = unit;
  }

  /** Swap in a new raw structure (re-normalizes and resets drag positions). */
  setStructure(structure) {
    this.model = normalize(structure);
    this.positions.clear();
  }

  /** Compute a fresh, fully-resolved scene. */
  layout() {
    const nodes = this.layoutMath.compute(this.model);

    // Re-apply user-chosen positions (drag & snap overrides auto layout).
    for (const n of nodes) {
      const override = this.positions.get(n.id);
      if (override) {
        n.x = override.x;
        n.y = override.y;
      }
    }

    this.resolveAnchors(nodes);
    const edges = this.edgeMath.compute(this.model, nodes).map((e) => ({
      ...e,
      d: edgePath(e.from, e.to, { curvature: 0.45, minReach: 1.5 }),
    }));

    const pad = this.layoutMargin();
    const width =
      nodes.length === 0
        ? 10
        : Math.max(...nodes.map((n) => n.x + n.width)) + pad;
    const height =
      nodes.length === 0
        ? 10
        : Math.max(...nodes.map((n) => n.y + n.height)) + pad;

    return {
      unit: this.unit,
      width: Math.ceil(width),
      height: Math.ceil(height),
      nodes,
      edges,
    };
  }

  /** Record a device position. When `snap` is true it rounds to whole units. */
  setNodePosition(id, x, y, snap = true) {
    this.positions.set(id, {
      x: snap ? Math.round(x) : x,
      y: snap ? Math.round(y) : y,
    });
  }

  clearPositions() {
    this.positions.clear();
  }

  resolveAnchors(nodes) {
    for (const n of nodes) {
      for (const groups of [n.inputGroups, n.outputGroups]) {
        for (const g of groups) {
          for (const p of g.ports) {
            p.anchor = {
              x: n.x + p.relAnchor.x,
              y: n.y + p.relAnchor.y,
            };
          }
        }
      }
    }
  }

  layoutMargin() {
    const opts = this.layoutMath.opts;
    return (opts && opts.margin) ?? 2;
  }
}
