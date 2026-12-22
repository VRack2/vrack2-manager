/**
 * Return-port marker geometry: a short white left-pointing triangle ("&lt;")
 * drawn at the port's own level (same y as the dot and the label), at the
 * row end opposite the label. Filled — no shaft.
 *
 * @param {number} x — center x of the triangle in unit space.
 * @param {number} y — anchor y in unit space.
 * @returns {string} SVG path data for the filled triangle, tip on the left.
 */
export function returnArrowPath(x, y) {
  const tipX = x - 0.11;
  const baseX = x + 0.07;
  return `M ${tipX} ${y} L ${baseX} ${y - 0.09} L ${baseX} ${y + 0.09} Z`;
}