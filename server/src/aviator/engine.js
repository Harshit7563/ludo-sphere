import crypto from 'crypto';

export const BET_MS = 7000;
export const CRASH_PAUSE_MS = 3000;
export const MIN_STAKE = 10;
export const MAX_STAKE = 10000;
export const QUICK_STAKES = [10, 20, 50, 100];
/** Public crash-game growth. About 11s to 2x. */
export const GROWTH = 0.00006;

function secret() {
  return process.env.JWT_SECRET || 'ludo-sphere-aviator';
}

function divisible(hash, mod) {
  let val = 0;
  const offset = hash.length % 4;
  for (let i = offset > 0 ? offset - 4 : 0; i < hash.length; i += 4) {
    val = ((val << 16) + parseInt(hash.substring(i, i + 4), 16)) % mod;
  }
  return val === 0;
}

/** Shared crash point. 1.00 means the plane flies away immediately (~3% house edge). */
export function crashPointForRound(roundId) {
  const hash = crypto.createHmac('sha256', secret()).update(`aviator:${roundId}`).digest('hex');
  if (divisible(hash, 33)) return 1;
  const h = parseInt(hash.slice(0, 13), 16);
  const e = 2 ** 52;
  const point = Math.floor((100 * e - h) / (e - h)) / 100;
  return Math.max(1, point);
}

export function multiplierAt(elapsedMs) {
  if (elapsedMs <= 0) return 1;
  const value = Math.exp(GROWTH * elapsedMs);
  return Math.max(1, Math.floor(value * 100) / 100);
}

export function publicRound(live, now = Date.now()) {
  if (!live) return null;
  let multiplier = 1;
  if (live.phase === 'flying' && live.flightStartedAt) {
    multiplier = multiplierAt(now - live.flightStartedAt);
  } else if (live.phase === 'crashed') {
    multiplier = live.crashPoint;
  }
  return {
    roundId: live.roundId,
    phase: live.phase,
    multiplier,
    bettingEndsAt: live.bettingEndsAt,
    flightStartedAt: live.flightStartedAt,
    serverTime: now,
    crashPoint: live.phase === 'crashed' ? live.crashPoint : null,
    betMs: BET_MS,
  };
}
