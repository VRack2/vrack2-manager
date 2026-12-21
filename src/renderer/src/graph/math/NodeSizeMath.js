import { groupTitle } from '../normalize';

/**
 * Math class that computes a device's size (in grid units) from its ports.
 *
 * Layout contract (all in units):
 *   - header ............ 1
 *   - each group ........ 1 (header) + N (one per port)
 *   - footer ............ 1 (0 when hidden — then a small endPad row follows)
 *
 * Inputs live in the left column, outputs in the right column. The device
 * height is driven by the taller column. The width fits both columns plus
 * padding and the inter-column gap. Each port also gets a relative anchor
 * (its connection dot) that the engine later makes absolute.
 */
export class NodeSizeMath {
  constructor(opts = {}) {
    this.opts = opts;
  }

  compute(node) {
    const chrome = node.chrome ?? {};
    const header = chrome.header === false ? 0 : (this.opts.headerRows ?? 1);
    // Compact cards (local scheme neighbors) skip the footer and the group
    // title rows: header + connected ports only.
    const footer =
      node.compact || chrome.footer === false ? 0 : (this.opts.footerRows ?? 1);
    // A card without a footer ends right under its last port row — keep a
    // small breathing space so the port does not stick to the bottom edge.
    const endPad = footer === 0 ? (this.opts.endPadRows ?? 0.4) : 0;
    const groupHeader = node.compact ? 0 : (this.opts.groupHeaderRows ?? 1);
    const portRow = this.opts.portRows ?? 1;
    const pad = this.opts.pad ?? 0.3;
    const colGap = this.opts.colGap ?? 0.5;
    const minColWidth = this.opts.minColWidth ?? 3;
    const halfWidth = this.opts.halfWidth ?? 4;
    const charUnits = this.opts.labelCharUnits ?? 0.28;

    const build = (direction) => {
      const groups = this.groupPorts(node, direction);
      let cursor = header; // body starts right under the header
      const layoutGroups = [];

      for (const g of groups) {
        const group = {
          key: g.key,
          title: groupTitle(g.key, direction),
          row: cursor,
          height: groupHeader + g.ports.length * portRow,
          colX: 0,
          colWidth: 0,
          ports: [],
        };
        cursor += groupHeader;
        for (const p of g.ports) {
          group.ports.push({
            key: p.key,
            label: p.label,
            direction: p.direction,
            type: p.type,
            rowTop: cursor,
            rowHeight: portRow,
            relAnchor: { x: 0, y: cursor + portRow / 2 },
          });
          cursor += portRow;
        }
        layoutGroups.push(group);
      }

      return { groups: layoutGroups, body: Math.max(0, cursor - header) };
    };

    const input = build('input');
    const output = build('output');
    const body = Math.max(input.body, output.body);
    const height = header + body + footer + endPad;

    // Width is driven by data port labels only — group titles are small text
    // and resource (publish/resolve) ports must not inflate the column.
    const labelUnits = (groups) => {
      let maxLabel = 0;
      for (const g of groups) {
        for (const p of g.ports) {
          if (p.type === 'resource') continue;
          maxLabel = Math.max(maxLabel, p.label.length);
        }
      }
      if (maxLabel === 0) return 0;
      return Math.ceil(maxLabel * charUnits) + 1; // +1 for the anchor dot
    };

    const hasInput = input.groups.length > 0;
    const hasOutput = output.groups.length > 0;

    // Force both halves to the SAME width so every device is symmetric. The
    // value still grows if a label (input or output) outgrows the fixed half.
    const half = Math.max(
      minColWidth,
      halfWidth,
      hasInput ? labelUnits(input.groups) : 0,
      hasOutput ? labelUnits(output.groups) : 0,
    );

    let width;
    let inputX = 0;
    let outputX = 0;
    let inputW = 0;
    let outputW = 0;
    if (hasInput && hasOutput) {
      width = 2 * pad + 2 * half + colGap;
      inputX = pad;
      inputW = half;
      outputX = pad + half + colGap;
      outputW = half;
    } else if (hasInput) {
      width = 2 * pad + half;
      inputX = pad;
      inputW = half;
    } else if (hasOutput) {
      width = 2 * pad + half;
      outputX = pad;
      outputW = half;
    } else {
      width = 2 * pad + minColWidth;
    }

    // Assign column geometry + final anchors.
    for (const g of input.groups) {
      g.colX = inputX;
      g.colWidth = inputW;
      for (const p of g.ports) p.relAnchor.x = inputX; // dot at left edge
    }
    for (const g of output.groups) {
      g.colX = outputX;
      g.colWidth = outputW;
      for (const p of g.ports) p.relAnchor.x = width - pad; // dot at right edge
    }

    return { inputGroups: input.groups, outputGroups: output.groups, width, height };
  }

  /** Group a node's ports by groupKey, preserving first-seen order. */
  groupPorts(node, direction) {
    const order = [];
    const map = new Map();
    for (const p of node.ports) {
      if (p.direction !== direction) continue;
      if (!map.has(p.groupKey)) {
        map.set(p.groupKey, []);
        order.push(p.groupKey);
      }
      map.get(p.groupKey).push(p);
    }
    return order.map((key) => ({ key, ports: map.get(key) }));
  }
}
