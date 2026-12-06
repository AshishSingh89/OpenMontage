// AKPixelEffects: the resolution of the whole render. `k` is how many screen pixels one effect "cell" is wide
// (1 = the original pixelfx, 2 = twice as fine, 3 = three times). `dot` scales the single-pixel stamps
// (px, dot, light, thin lines) relative to a cell: 1 keeps their on-screen size, 0.5 makes them half as big.
// Set once, before rendering: setRes({ k: 2 }).
export const RES = { k: 1, dot: 1 };
export function setRes({ k = RES.k, dot = RES.dot } = {}) {
  RES.k = Math.max(1, Math.round(k));
  RES.dot = dot;
  return RES;
}
