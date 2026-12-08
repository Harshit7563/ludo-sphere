import crypto from 'crypto';

export const ROUND_MS = 60_000;
export const BASE_STAKE = 10;
export const MULTIPLIERS = [1, 5, 10, 20, 50, 100];
export const BET_CLOSE_SECONDS = 5;
/** WinGo 1 min game code. Sits in the middle of the 17-digit period. */
export const GAME_CODE = '10001';
/** Real WinGo service fee, taken from the stake before the multiplier. */
export const SERVICE_FEE = 0.02;
export const COMMISSION_RATE = 2;

export function colorsOf(n) {
  if (n === 0) return ['red', 'violet'];
  if (n === 5) return ['green', 'violet'];
  return n % 2 === 1 ? ['green'] : ['red'];
}

export function sizeOf(n) {
  return n >= 5 ? 'Big' : 'Small';
}

export function periodLabel(roundId) {
  const startMs = roundId * ROUND_MS;
  const d = new Date(startMs);
  const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const sequence = Math.floor((startMs - dayStart) / ROUND_MS) + 1;
  const stamp = [
    d.getUTCFullYear(),
    String(d.getUTCMonth() + 1).padStart(2, '0'),
    String(d.getUTCDate()).padStart(2, '0'),
  ].join('');
  return `${stamp}${GAME_CODE}${String(sequence).padStart(4, '0')}`;
}

export function outcomeForRound(roundId) {
  const secret = process.env.JWT_SECRET || 'ludo-sphere-color';
  const buf = crypto.createHmac('sha256', secret).update(`color:${roundId}`).digest();
  return buf[0] % 10;
}

export function getCurrentRoundState() {
  const now = Date.now();
  const roundId = Math.floor(now / ROUND_MS);
  const roundEndsAt = (roundId + 1) * ROUND_MS;
  const secondsLeft = Math.max(0, Math.floor((roundEndsAt - now) / 1000));
  return {
    roundId,
    period: periodLabel(roundId),
    serverTime: now,
    roundEndsAt,
    secondsLeft,
    betSeconds: ROUND_MS / 1000,
    betCloseSeconds: BET_CLOSE_SECONDS,
    betsOpen: secondsLeft > BET_CLOSE_SECONDS,
  };
}

/** Gross return multiple. 0 means the pick lost. */
export function grossMultiplier(type, value, number) {
  const colors = colorsOf(number);
  if (type === 'number') return Number(value) === Number(number) ? 9 : 0;
  if (type === 'size') return String(value) === sizeOf(number) ? 2 : 0;
  if (type === 'color') {
    if (!colors.includes(value)) return 0;
    if (value === 'violet') return 4.5;
    return colors.includes('violet') ? 1.5 : 2;
  }
  return 0;
}

export function payoutFor(amount, multiplier) {
  if (multiplier <= 0) return 0;
  return Math.round(amount * (1 - SERVICE_FEE) * multiplier * 100) / 100;
}

export function publicRound(roundId, number = outcomeForRound(roundId)) {
  return {
    roundId,
    period: periodLabel(roundId),
    number,
    size: sizeOf(number),
    colors: colorsOf(number),
  };
}
