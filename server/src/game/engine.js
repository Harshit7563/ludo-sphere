// Standard Ludo: 52-cell ring + 6-cell home stretch + center finish
export const COLORS = ['red', 'green', 'yellow', 'blue'];
export const COLOR_START = { red: 0, green: 13, yellow: 26, blue: 39 };

/** Safe ring indices (clockwise from red entry) — color starts + star cells */
export const SAFE_RING_INDICES = [0, 8, 13, 21, 26, 34, 39, 47];

export const AI_2P_COLORS = ['blue', 'green']; // you = blue, AI = green

const PARTNER = { red: 'yellow', yellow: 'red', green: 'blue', blue: 'green' };
const QUICK_MS = 5 * 60 * 1000;
const QUICK_CUT = 20;
const QUICK_HOME = 56;

export function teamOf(color) {
  return color === 'red' || color === 'yellow' ? 'a' : 'b';
}

function entrySquare(color) {
  const start = COLOR_START[color] ?? 0;
  return start + 1;
}

export function createInitialState(mode = '4p', playerIds = [], colorList = null, options = {}) {
  const rules = options.rules === 'team' || options.rules === 'quick' ? options.rules : 'classic';
  const activeColors = colorList ?? (mode === '2p' ? ['red', 'yellow'] : COLORS);
  const players = playerIds.map((id, i) => {
    const color = activeColors[i] ?? COLORS[i];
    const tokens = rules === 'quick' ? [entrySquare(color), 0, 0, 0] : [0, 0, 0, 0];
    return {
      id,
      color,
      seatIndex: i,
      tokens,
      finishedTokens: 0,
      isConnected: true,
      skips: 0,
      forfeited: false,
      rank: null,
      points: 0,
    };
  });

  return {
    mode,
    rules,
    players,
    currentTurn: 0,
    actorSeat: 0,
    diceValue: null,
    diceRolled: false,
    canRoll: true,
    movableTokens: [],
    consecutiveSixes: 0,
    phase: 'rolling',
    winner: null,
    winners: [],
    ranks: [],
    matchEndsAt: rules === 'quick' ? Date.now() + QUICK_MS : null,
    turnStartedAt: Date.now(),
    turnTimerSeconds: 10,
    chat: [],
    lastAction: null,
  };
}

export function getRingIndex(position) {
  if (position < 1 || position > 52) return null;
  return (position - 1) % 52;
}

export function isSafePosition(position) {
  if (position <= 0 || position > 52) return true;
  const idx = getRingIndex(position);
  return idx !== null && SAFE_RING_INDICES.includes(idx);
}

export function getStepsFromStart(color, position) {
  const start = COLOR_START[color];
  if (position === 0) return -1;
  if (position === 59) return 58;
  if (position >= 53 && position <= 58) return 51 + (position - 52);
  if (position >= 1 && position <= 52) {
    let steps = position - start;
    if (steps <= 0) steps += 52;
    return steps;
  }
  return -1;
}

export function positionFromSteps(color, steps) {
  const start = COLOR_START[color];
  if (steps < 1 || steps > 58) return null;
  if (steps <= 51) {
    let p = start + steps;
    if (p > 52) p -= 52;
    return p;
  }
  if (steps <= 57) return 52 + (steps - 51);
  return 59;
}

export function calculateNewPosition(color, currentPos, dice) {
  if (currentPos === 0) return dice === 6 ? COLOR_START[color] + 1 : null;
  if (currentPos === 59) return null;

  const steps = getStepsFromStart(color, currentPos);
  if (steps < 0) return null;

  const newSteps = steps + dice;
  if (newSteps > 58) return null;

  return positionFromSteps(color, newSteps);
}

function tokenCountsAt(state, position) {
  const counts = {};
  for (const p of state.players) {
    for (const t of p.tokens) {
      if (t === position) counts[p.color] = (counts[p.color] || 0) + 1;
    }
  }
  return counts;
}

export function isBlockForMover(state, position, moverColor) {
  if (position <= 0 || position > 52 || isSafePosition(position)) return false;
  if (state?.rules === 'team') {
    const mine = teamOf(moverColor);
    let other = 0;
    for (const p of state.players) {
      if (teamOf(p.color) === mine) continue;
      for (const t of p.tokens) if (t === position) other += 1;
    }
    return other >= 2;
  }
  const counts = tokenCountsAt(state, position);
  for (const [color, n] of Object.entries(counts)) {
    if (n >= 2 && color !== moverColor) return true;
  }
  return false;
}

function partnerIndex(state, player) {
  const color = PARTNER[player.color];
  return state.players.findIndex((p) => p.color === color);
}

function actorIndex(state) {
  const seat = state.currentTurn;
  const player = state.players[seat];
  if (!player) return seat;
  if (state.rules === 'team' && player.finishedTokens >= 4 && !player.forfeited) {
    const mate = partnerIndex(state, player);
    const partner = mate >= 0 ? state.players[mate] : null;
    if (partner && !partner.forfeited && partner.finishedTokens < 4) return mate;
  }
  return seat;
}

function turnIsSkipped(state, index) {
  const player = state.players[index];
  if (!player || player.forfeited) return true;
  if (state.rules === 'team') {
    if (player.finishedTokens < 4) return false;
    const mate = partnerIndex(state, player);
    const partner = mate >= 0 ? state.players[mate] : null;
    return !partner || partner.forfeited || partner.finishedTokens >= 4;
  }
  return player.finishedTokens >= 4;
}

function rankedIds(state) {
  return [...state.players]
    .filter((p) => p.rank != null)
    .sort((a, b) => a.rank - b.rank)
    .map((p) => p.id);
}

function finishWith(state, winnerIds) {
  state.winners = winnerIds.filter(Boolean);
  state.winner = state.winners[0] || null;
  state.phase = 'finished';
  state.canRoll = false;
  state.movableTokens = [];
  return true;
}

function closeIfDecided(state) {
  if (state.phase === 'finished') return true;
  if (state.rules === 'quick') return false;

  if (state.rules === 'team') {
    const home = { a: 0, b: 0 };
    const alive = { a: 0, b: 0 };
    for (const p of state.players) {
      const side = teamOf(p.color);
      if (!p.forfeited) {
        alive[side] += 1;
        home[side] += p.finishedTokens;
      }
    }
    let winning = null;
    if (home.a >= 8) winning = 'a';
    else if (home.b >= 8) winning = 'b';
    else if (alive.a === 0 && alive.b > 0) winning = 'b';
    else if (alive.b === 0 && alive.a > 0) winning = 'a';
    if (!winning) return false;
    return finishWith(state, state.players.filter((p) => teamOf(p.color) === winning).map((p) => p.id));
  }

  const alive = state.players.filter((p) => !p.forfeited);
  if (state.players.length <= 2) {
    const champ = state.players.find((p) => !p.forfeited && p.finishedTokens >= 4);
    if (champ || alive.length <= 1) {
      return finishWith(state, [champ?.id || alive[0]?.id]);
    }
    return false;
  }

  const ranked = state.players.filter((p) => p.rank != null);
  const stillIn = state.players.filter((p) => !p.forfeited && p.finishedTokens < 4);
  if (ranked.length < state.players.length - 1 && stillIn.length > 1) return false;

  const rest = state.players
    .filter((p) => p.rank == null)
    .sort((a, b) => Number(a.forfeited) - Number(b.forfeited) || b.finishedTokens - a.finishedTokens);
  let next = ranked.length + 1;
  for (const p of rest) p.rank = next++;
  state.ranks = rankedIds(state);
  const first = state.players.find((p) => p.rank === 1);
  return finishWith(state, first ? [first.id] : []);
}

function grantRank(state, player) {
  if (player.rank != null || player.finishedTokens < 4) return;
  if (state.rules === 'quick' || state.rules === 'team') return;
  player.rank = state.players.filter((p) => p.rank != null).length + 1;
  state.ranks = rankedIds(state);
}

export function expireQuick(state, now = Date.now()) {
  if (state.rules !== 'quick' || state.phase === 'finished' || !state.matchEndsAt) return false;
  if (now < state.matchEndsAt) return false;
  const order = [...state.players].sort((a, b) => (b.points || 0) - (a.points || 0) || a.seatIndex - b.seatIndex);
  order.forEach((p, i) => { p.rank = i + 1; });
  state.ranks = order.map((p) => p.id);
  state.lastAction = { type: 'time', playerId: order[0]?.id || null };
  return finishWith(state, order[0] ? [order[0].id] : []);
}

function forfeitPlayer(state, index) {
  const player = state.players[index];
  player.forfeited = true;
  player.isConnected = false;
  state.lastAction = { type: 'forfeit', playerId: player.id };
  if (closeIfDecided(state)) return;
  advanceTurn(state);
}

function isPathBlocked(state, color, fromPos, dice) {
  const fromSteps = getStepsFromStart(color, fromPos);
  if (fromSteps < 0) return true;

  for (let s = fromSteps + 1; s <= fromSteps + dice; s++) {
    const cell = positionFromSteps(color, s);
    if (cell && cell <= 52 && isBlockForMover(state, cell, color)) return true;
  }
  return false;
}

export function getMovableTokens(state) {
  const player = state.players[actorIndex(state)];
  const dice = state.diceValue;
  const movable = [];

  for (let i = 0; i < 4; i++) {
    const pos = player.tokens[i];
    if (pos === 59) continue;

    if (pos === 0) {
      if (dice === 6) movable.push(i);
      continue;
    }

    const newPos = calculateNewPosition(player.color, pos, dice);
    if (newPos === null) continue;
    if (isPathBlocked(state, player.color, pos, dice)) continue;
    movable.push(i);
  }
  return movable;
}

export function rollDice(state) {
  if (expireQuick(state)) return null;
  if (!state.canRoll || state.diceRolled || state.phase === 'finished') return null;
  const value = Math.floor(Math.random() * 6) + 1;
  const roller = state.players[state.currentTurn];
  if (roller) roller.skips = 0;
  state.diceValue = value;
  state.diceRolled = true;
  state.canRoll = false;

  if (value === 6) {
    state.consecutiveSixes++;
  } else {
    state.consecutiveSixes = 0;
  }

  if (state.consecutiveSixes >= 3) {
    state.consecutiveSixes = 0;
    state.movableTokens = [];
    state.lastAction = { type: 'three_sixes', value };
    advanceTurn(state);
    return value;
  }

  state.actorSeat = actorIndex(state);
  state.movableTokens = getMovableTokens(state);

  if (state.movableTokens.length === 0) {
    if (value === 6) {
      state.canRoll = true;
      state.diceRolled = false;
      state.diceValue = null;
      state.phase = 'rolling';
    } else {
      advanceTurn(state);
    }
  } else {
    state.phase = 'moving';
  }

  state.turnStartedAt = Date.now();
  if (state.lastAction?.type !== 'three_sixes') {
    state.lastAction = { type: 'dice_roll', value };
  }
  return value;
}

export function moveToken(state, tokenIndex) {
  if (expireQuick(state)) return { success: true, captures: [], gameOver: true };
  if (state.phase !== 'moving') return { success: false, error: 'Not in moving phase' };
  if (!state.movableTokens.includes(tokenIndex)) return { success: false, error: 'Invalid token' };

  const player = state.players[actorIndex(state)];
  const oldPos = player.tokens[tokenIndex];
  const diceUsed = state.diceValue;
  const wasSix = diceUsed === 6;
  const sixCount = state.consecutiveSixes;

  const newPos = calculateNewPosition(player.color, oldPos, diceUsed);
  if (newPos === null) return { success: false, error: 'Invalid move' };

  const captures = [];
  player.tokens[tokenIndex] = newPos;
  if (state.rules === 'quick') player.points += diceUsed;

  let reachedHome = false;
  if (newPos === 59) {
    player.finishedTokens++;
    reachedHome = true;
    if (state.rules === 'quick') player.points += QUICK_HOME;
    grantRank(state, player);
  }

  if (newPos > 0 && newPos <= 52 && !isSafePosition(newPos) && !isBlockForMover(state, newPos, player.color)) {
    for (const opp of state.players) {
      if (opp.color === player.color) continue;
      if (state.rules === 'team' && teamOf(opp.color) === teamOf(player.color)) continue;
      for (let i = 0; i < 4; i++) {
        if (opp.tokens[i] === newPos) {
          opp.tokens[i] = 0;
          captures.push({ playerId: opp.id, tokenIndex: i });
          if (state.rules === 'quick') {
            player.points += QUICK_CUT;
            opp.points -= QUICK_CUT;
          }
        }
      }
    }
  }

  state.lastAction = {
    type: 'token_move',
    playerId: player.id,
    tokenIndex,
    from: oldPos,
    to: newPos,
    captures,
  };

  if (closeIfDecided(state)) {
    return { success: true, captures, gameOver: true };
  }

  state.diceRolled = false;
  state.diceValue = null;
  state.movableTokens = [];

  const extraFromSix = wasSix && sixCount < 3;
  const extraFromCapture = captures.length > 0;
  const extraFromHome = reachedHome;

  if (extraFromSix || extraFromCapture || extraFromHome) {
    state.canRoll = true;
    state.phase = 'rolling';
    state.actorSeat = actorIndex(state);
    if (!extraFromSix) state.consecutiveSixes = 0;
  } else {
    state.consecutiveSixes = 0;
    advanceTurn(state);
  }

  state.turnStartedAt = Date.now();
  return { success: true, captures, gameOver: false };
}

function advanceTurn(state) {
  const count = state.players.length;
  let next = (state.currentTurn + 1) % count;
  let attempts = 0;
  while (turnIsSkipped(state, next) && attempts < count) {
    next = (next + 1) % count;
    attempts++;
  }
  state.currentTurn = next;
  state.actorSeat = actorIndex(state);
  state.canRoll = true;
  state.diceRolled = false;
  state.diceValue = null;
  state.movableTokens = [];
  state.consecutiveSixes = 0;
  state.phase = 'rolling';
  state.turnStartedAt = Date.now();
}

export function handleTurnTimeout(state) {
  if (expireQuick(state)) return;
  const player = state.players[state.currentTurn];
  if (!player || state.phase === 'finished') return;
  player.skips = (player.skips || 0) + 1;

  if (player.skips >= 3) {
    forfeitPlayer(state, state.currentTurn);
    return;
  }

  if (state.phase === 'moving' && state.movableTokens.length > 0) {
    moveToken(state, state.movableTokens[0]);
  } else {
    advanceTurn(state);
  }
}

export function addChatMessage(state, userId, username, message, emoji = null) {
  const msg = {
    id: Date.now().toString(),
    userId,
    username,
    message,
    emoji,
    timestamp: Date.now(),
  };
  state.chat.push(msg);
  if (state.chat.length > 50) state.chat.shift();
  return msg;
}
