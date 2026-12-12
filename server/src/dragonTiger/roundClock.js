/** Shared Dragon Tiger clock. Ace is low, king is high, suits do not break a tie. */
import crypto from 'crypto';

export const ROUND_MS = 15_000;
export const ROUND_SECONDS = 15;
export const REVEAL_SECONDS = 4;

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];
export const SUITS = ['S', 'H', 'D', 'C'];

const TICK_MS = 250;
let io = null;
let tickTimer = null;

export function rankValue(rank) {
  const value = RANKS.indexOf(rank);
  return value < 0 ? 0 : value + 1;
}

export function cardCode(card) {
  return `${card.rank}${card.suit}`;
}

export function parseCard(code) {
  const raw = String(code || '');
  const suit = raw.slice(-1);
  const rank = raw.slice(0, -1);
  if (!RANKS.includes(rank) || !SUITS.includes(suit)) return null;
  return { rank, suit };
}

export function cardsForRound(roundId) {
  const secret = process.env.JWT_SECRET || 'ludo-sphere-dragon-tiger';
  const buf = crypto.createHmac('sha256', secret).update(`dragon-tiger:${roundId}`).digest();
  const dragon = { rank: RANKS[buf[0] % RANKS.length], suit: SUITS[buf[1] % SUITS.length] };
  const tiger = { rank: RANKS[buf[2] % RANKS.length], suit: SUITS[buf[3] % SUITS.length] };
  if (dragon.rank === tiger.rank && dragon.suit === tiger.suit) {
    tiger.suit = SUITS[(SUITS.indexOf(tiger.suit) + 1) % SUITS.length];
  }
  const dragonValue = rankValue(dragon.rank);
  const tigerValue = rankValue(tiger.rank);
  const winner = dragonValue === tigerValue ? 'tie' : dragonValue > tigerValue ? 'dragon' : 'tiger';
  return { dragon, tiger, winner };
}

export function getCurrentRoundState(overrides = {}, now = Date.now()) {
  const betSeconds = overrides.betSeconds ?? ROUND_SECONDS;
  const betCloseSeconds = Math.min(
    betSeconds - 1,
    Math.max(1, overrides.betCloseSeconds ?? REVEAL_SECONDS),
  );
  const roundIndex = Math.floor(now / ROUND_MS);
  const roundStart = roundIndex * ROUND_MS;
  const roundEndsAt = roundStart + ROUND_MS;
  const msLeft = Math.max(0, roundEndsAt - now);
  const secondsLeft = Math.max(0, Math.floor(msLeft / 1000));
  const betsOpen = secondsLeft > betCloseSeconds;
  return {
    roundId: roundIndex,
    serverTime: now,
    roundStart,
    roundEndsAt,
    secondsLeft,
    betSeconds,
    betCloseSeconds,
    betsOpen,
  };
}

export function revealForRound(roundId, now = Date.now()) {
  const id = Number(roundId);
  const state = getCurrentRoundState({}, now);
  if (!Number.isFinite(id)) return null;
  if (id > state.roundId) return null;
  if (id === state.roundId && state.betsOpen) return null;
  return { roundId: id, ...cardsForRound(id) };
}

export function recentResults(count = 14, now = Date.now()) {
  const state = getCurrentRoundState({}, now);
  let id = state.betsOpen ? state.roundId - 1 : state.roundId;
  const rows = [];
  for (let i = 0; i < count; i += 1) {
    rows.push({ roundId: id, winner: cardsForRound(id).winner });
    id -= 1;
  }
  return rows;
}

export function startDragonTigerRoundClock(socketIo) {
  if (tickTimer) return;
  io = socketIo;
  const broadcast = () => {
    if (!io) return;
    io.emit('dt:tick', getCurrentRoundState());
  };
  broadcast();
  tickTimer = setInterval(broadcast, TICK_MS);
}

export function emitDragonTigerStateToSocket(socket) {
  socket.emit('dt:tick', getCurrentRoundState());
}
