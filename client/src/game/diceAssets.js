/** 3D dice render frames — /public/dice/frame-01.png … frame-32.png */

export const DICE_FRAME_COUNT = 32;

/**
 * Frame whose top face is that pip count.
 * Counted from the dark pips on frame-01…32 (same art as the roll strip).
 */
export const DICE_SETTLE_FRAMES = {
  1: 10,
  2: 26,
  3: 17,
  4: 21,
  5: 3,
  6: 28,
};

export function getDiceFramePath(frameNumber) {
  const n = Math.max(1, Math.min(DICE_FRAME_COUNT, Number(frameNumber) || 1));
  return `/dice/frame-${String(n).padStart(2, '0')}.png`;
}

export function getDiceFrameForValue(value) {
  const v = Math.min(6, Math.max(1, Number(value) || 1));
  return getDiceFramePath(DICE_SETTLE_FRAMES[v] ?? 1);
}
