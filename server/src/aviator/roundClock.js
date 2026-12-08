import { BET_MS, CRASH_PAUSE_MS, crashPointForRound, multiplierAt, publicRound } from './engine.js';
import { getLive, setLive } from './live.js';
import {
  cashoutAutos,
  ensureRound,
  listHistory,
  nextRoundId,
  settleAbandoned,
  settleLosses,
} from './store.js';

const TICK_MS = 100;

let io = null;
let timer = null;
let history = [];
let stepping = false;
let booting = false;
let nextBootAt = 0;

function startBetting(roundId, now = Date.now()) {
  const crashPoint = crashPointForRound(roundId);
  setLive({
    roundId,
    phase: 'betting',
    crashPoint,
    bettingEndsAt: now + BET_MS,
    flightStartedAt: null,
    crashedAt: null,
  });
}

async function beginFlight(live) {
  await ensureRound(live.roundId, live.crashPoint);
  const now = Date.now();
  setLive({
    ...live,
    phase: 'flying',
    flightStartedAt: now,
  });
}

async function crashRound(live) {
  await settleLosses(live.roundId);
  const now = Date.now();
  setLive({
    ...live,
    phase: 'crashed',
    crashedAt: now,
  });
  history = [live.crashPoint, ...history.filter((_, index) => index < 24)];
  io?.emit('aviator:crash', {
    ...publicRound(getLive(), now),
    history,
  });
}

async function step() {
  if (stepping) return;
  const live = getLive();
  if (!live) return;
  stepping = true;
  try {
    const now = Date.now();
    if (live.phase === 'betting' && now >= live.bettingEndsAt) {
      await beginFlight(live);
    } else if (live.phase === 'flying') {
      const multiplier = multiplierAt(now - live.flightStartedAt);
      const reached = Math.min(multiplier, Math.round((live.crashPoint - 0.01) * 100) / 100);
      if (reached >= 1.1) {
        const cashed = await cashoutAutos(live.roundId, reached, live.crashPoint);
        if (cashed) io?.emit('aviator:bets');
      }
      if (multiplier >= live.crashPoint) await crashRound(live);
    } else if (live.phase === 'crashed' && now >= live.crashedAt + CRASH_PAUSE_MS) {
      startBetting(live.roundId + 1, now);
    }
    const current = getLive();
    if (current?.phase !== 'crashed' || current.crashedAt === live.crashedAt) {
      io?.emit('aviator:tick', publicRound(current));
    }
  } catch (err) {
    console.error('Aviator tick failed:', err.message);
  } finally {
    stepping = false;
  }
}

async function boot() {
  if (getLive() || booting) return;
  booting = true;
  try {
    await settleAbandoned();
    history = await listHistory();
    const roundId = await nextRoundId();
    startBetting(roundId);
    io?.emit('aviator:tick', publicRound(getLive()));
  } catch (err) {
    console.error('Aviator boot failed:', err.message);
  } finally {
    booting = false;
  }
}

export function startAviatorRoundClock(socketIo) {
  if (timer) return;
  io = socketIo;
  boot();
  timer = setInterval(() => {
    if (!getLive()) {
      if (Date.now() < nextBootAt) return;
      nextBootAt = Date.now() + 5000;
      boot();
      return;
    }
    step();
  }, TICK_MS);
}

export function emitAviatorStateToSocket(socket) {
  const live = getLive();
  if (!live) return;
  socket.emit('aviator:tick', publicRound(live));
}

export function emitAviatorBets() {
  io?.emit('aviator:bets');
}
