import { getCurrentRoundState } from './engine.js';
import { ensureRecentRounds, settleRound } from './store.js';

const TICK_MS = 250;

let io = null;
let tickTimer = null;
let settling = false;
let caughtUpTo = null;

async function settleFinished(currentRoundId) {
  if (settling) return;
  settling = true;
  try {
    const from = caughtUpTo == null ? currentRoundId - 1 : caughtUpTo;
    for (let roundId = from; roundId < currentRoundId; roundId += 1) {
      if (roundId < 0) continue;
      const result = await settleRound(roundId);
      io?.emit('color:result', result);
    }
    caughtUpTo = currentRoundId;
  } catch (err) {
    console.error('Color settle failed:', err.message);
  } finally {
    settling = false;
  }
}

export function startColorRoundClock(socketIo) {
  if (tickTimer) return;
  io = socketIo;

  const boot = getCurrentRoundState();
  ensureRecentRounds(boot.roundId).catch((err) => {
    console.error('Color history seed failed:', err.message);
  });

  const broadcast = () => {
    if (!io) return;
    const state = getCurrentRoundState();
    if (caughtUpTo !== state.roundId) {
      settleFinished(state.roundId);
    }
    io.emit('color:tick', state);
  };

  broadcast();
  tickTimer = setInterval(broadcast, TICK_MS);
}

export function emitColorStateToSocket(socket) {
  socket.emit('color:tick', getCurrentRoundState());
}
