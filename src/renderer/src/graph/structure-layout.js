/**
 * Layout storage bridge: the server keeps device placement in each device's
 * `display` object inside `structure/<id>.json` ({ row, col, is_rotated,
 * *_bg, ... }). The graph engine works in unit-grid coordinates (x along the
 * columns, y along the rows), snapped to whole units on drag, so the mapping
 * is lossless: col = x, row = y.
 *
 * Reading: only `structureGet { id }` exposes display (the live container
 * drops it), so this class consumes the structureGet payload.
 * Writing: `structureUpdate { id, structure }` takes display from the sent
 * structure; we merge our cell into the existing display object instead of
 * replacing it, preserving background/rotation fields we don't manage.
 */
export class StructureLayout {
  /** Saved cell for one device definition -> { x, y } or null. */
  static cell(device) {
    const d = device && device.display
    if (!d || typeof d !== 'object') return null
    const x = Number(d.col)
    const y = Number(d.row)
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0) return null
    return { x: Math.round(x), y: Math.round(y) }
  }

  /** structureGet payload -> { [deviceId]: { x, y } } for the canvas seed. */
  static positions(devices) {
    const out = {}
    for (const [id, dev] of Object.entries(devices ?? {})) {
      const cell = StructureLayout.cell(dev)
      if (cell) out[id] = cell
    }
    return out
  }

  /** Scene nodes -> { [deviceId]: { x, y } } rounded to whole cells. */
  static snapshot(nodes) {
    const out = {}
    for (const n of nodes ?? []) {
      out[n.id] = { x: Math.round(n.x), y: Math.round(n.y) }
    }
    return out
  }

  /**
   * structureUpdate payload: the fresh structureGet devices with our cells
   * merged into their existing display (other display fields preserved).
   */
  static apply(devices, positions) {
    const out = {}
    for (const [id, dev] of Object.entries(devices ?? {})) {
      const pos = positions[id]
      const base = dev.display && typeof dev.display === 'object' ? dev.display : {}
      out[id] = pos
        ? { ...dev, display: { ...base, col: pos.x, row: pos.y } }
        : dev
    }
    return out
  }
}
