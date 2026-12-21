/**
 * Return-port marker geometry: a small arrow drawn ABOVE the port row,
 * pointing back along the wire toward the connection source (left on the
 * LR canvas). The arrow is shifted sideways by its own length toward the
 * card — left for outgoing (output) ports, right for incoming (input) ports —
 * so it never overlaps the dot or the wire.
 *
 * @param {'input'|'output'} direction — the port's side; shifts the arrow
 *   toward the card so it stays clear of the dot.
 * @param {number} x — anchor x in unit space.
 * @param {number} y — anchor y in unit space.
 * @returns {string} SVG path data for the arrow (shaft + head), tip on the
 *   left, centered at (x + shift, y - 0.3).
 */
export function returnArrowPath(direction, x, y) {
  const cy = y - 0.3;
  const half = 0.14;
  const head = 0.07;
  const cx = x + (direction === 'output' ? -2 * half : 2 * half);
  const tipX = cx - half;
  const tailX = cx + half;
  return `M ${tailX} ${cy} L ${tipX} ${cy} M ${tipX} ${cy} L ${tipX + head} ${cy - head} M ${tipX} ${cy} L ${tipX + head} ${cy + head}`;
}