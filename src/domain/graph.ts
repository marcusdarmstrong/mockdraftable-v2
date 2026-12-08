// Spider (radar) graph geometry. Axes start at 12 o'clock and go clockwise.

export interface Point {
  x: number;
  y: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Unit-circle axis endpoints scaled to `radius`, centred on the origin. */
export const axisPoints = (count: number, radius: number): Point[] => {
  const increment = (2 * Math.PI) / count;
  const start = (3 * Math.PI) / 2;
  return Array.from({ length: count }, (_, i) => ({
    x: round2(radius * Math.cos(start + i * increment)),
    y: round2(radius * Math.sin(start + i * increment)),
  }));
};

/** Points scaled along each axis by its factor (0-1), translated by `center`. */
export const scaledPoints = (axes: readonly Point[], factors: readonly number[], center: number): Point[] =>
  axes.map((axis, i) => ({
    x: round2((factors[i] ?? 0) * axis.x + center),
    y: round2((factors[i] ?? 0) * axis.y + center),
  }));

export const polygonPoints = (points: readonly Point[]): string => points.map(({ x, y }) => `${x},${y}`).join(' ');
