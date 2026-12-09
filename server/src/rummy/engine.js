import crypto from 'crypto';

const SUITS = ['S', 'H', 'D', 'C'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣', J: '★' };
const SUIT_POWER = { S: 4, H: 3, D: 2, C: 1, J: 0 };
const HIGH = { A: 14, K: 13, Q: 12, J: 11, 10: 10, 9: 9, 8: 8, 7: 7, 6: 6, 5: 5, 4: 4, 3: 3, 2: 2 };
const LOW = { ...HIGH, A: 1 };

export const PLAYER_OPTIONS = [2, 3, 4, 5, 6];
export const POINT_OPTIONS = [0, 0.1, 0.25, 0.5, 1, 2, 5];
export const TURN_MS = 30000;
export const SHOW_MS = 20000;
export const TOSS_MS = 2600;
export const POINT_CAP = 80;
export const COMMISSION_RATE = 5;

function rankValue(rank) {
  return HIGH[rank] || 0;
}

function pushLog(match, line) {
  match.log.push(line);
  if (match.log.length > 40) match.log.splice(0, match.log.length - 40);
}

export function shuffle(cards) {
  const deck = cards.slice();
  for (let pass = 0; pass < 3; pass += 1) {
    for (let i = deck.length - 1; i > 0; i -= 1) {
      const j = crypto.randomInt(0, i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const cut = crypto.randomInt(0, deck.length);
    const cutDeck = deck.slice(cut).concat(deck.slice(0, cut));
    deck.splice(0, deck.length, ...cutDeck);
  }
  return deck;
}

function buildDeck(players) {
  const copies = players === 2 ? 1 : 2;
  const cards = [];
  for (let deck = 0; deck < copies; deck += 1) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        cards.push({
          id: `${deck}${suit}${rank}`,
          deck,
          suit,
          rank,
          value: rankValue(rank),
        });
      }
    }
    cards.push({ id: `pj${deck}`, deck, suit: 'J', rank: 'PJ', value: 0 });
  }
  return cards;
}

export function presentCard(card) {
  if (!card) return null;
  return {
    id: card.id,
    suit: card.suit,
    rank: card.rank,
    red: card.suit === 'H' || card.suit === 'D',
    joker: card.rank === 'PJ',
    symbol: card.rank === 'PJ' ? 'Joker' : SYMBOL[card.suit],
    label: card.rank === 'PJ' ? 'Joker' : card.rank,
  };
}

function isPrinted(card) {
  return card.rank === 'PJ';
}

function isWild(card, wildRank) {
  return isPrinted(card) || card.rank === wildRank;
}

export function cardPoints(card, wildRank) {
  if (isWild(card, wildRank)) return 0;
  if (card.rank === 'A' || card.rank === 'K' || card.rank === 'Q' || card.rank === 'J') return 10;
  return Number(card.rank) || 0;
}

function cap(points) {
  return Math.min(POINT_CAP, Math.max(0, points));
}

function consecutive(cards, table) {
  if (cards.length < 3) return false;
  const suit = cards[0].suit;
  if (!SUITS.includes(suit)) return false;
  if (cards.some((card) => card.suit !== suit)) return false;
  const values = cards.map((card) => table[card.rank]).sort((a, b) => a - b);
  if (new Set(values).size !== values.length) return false;
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] !== values[i - 1] + 1) return false;
  }
  return true;
}

function fillable(naturals, jokers) {
  if (!naturals.length) return jokers >= 3;
  const suit = naturals[0].suit;
  if (!SUITS.includes(suit) || naturals.some((card) => card.suit !== suit)) return false;
  if (new Set(naturals.map((card) => card.rank)).size !== naturals.length) return false;
  const fits = (table) => {
    const values = naturals.map((card) => table[card.rank]).sort((a, b) => a - b);
    let gaps = 0;
    for (let i = 1; i < values.length; i += 1) gaps += values[i] - values[i - 1] - 1;
    return jokers >= gaps;
  };
  return fits(HIGH) || fits(LOW);
}

export function meldKind(cards, wildRank) {
  if (!cards || cards.length < 3) return null;
  if (isSet(cards, wildRank)) return 'set';
  const wilds = [];
  const fixed = [];
  cards.forEach((card) => {
    if (!isPrinted(card) && card.rank === wildRank) wilds.push(card);
    else fixed.push(card);
  });
  let pure = false;
  let impure = false;
  const masks = 1 << wilds.length;
  for (let mask = 0; mask < masks; mask += 1) {
    const naturals = fixed.filter((card) => !isPrinted(card));
    let jokers = fixed.filter(isPrinted).length;
    wilds.forEach((card, index) => {
      if (mask & (1 << index)) jokers += 1;
      else naturals.push(card);
    });
    if (jokers === 0 && (consecutive(naturals, HIGH) || consecutive(naturals, LOW))) pure = true;
    else if (fillable(naturals, jokers)) impure = true;
  }
  if (pure) return 'pure';
  if (impure) return 'impure';
  return isSet(cards, wildRank) ? 'set' : null;
}

function isSet(cards, wildRank) {
  if (cards.length < 3 || cards.length > 4) return false;
  const printed = cards.filter(isPrinted);
  const faces = cards.filter((card) => !isPrinted(card));
  const naturals = faces.filter((card) => card.rank !== wildRank);
  const wilds = faces.filter((card) => card.rank === wildRank);
  const rank = naturals[0]?.rank || wildRank;
  if (naturals.some((card) => card.rank !== rank)) return false;
  const sameRankWilds = rank === wildRank ? wilds : [];
  const substitutes = printed.length + (rank === wildRank ? 0 : wilds.length);
  const used = naturals.concat(sameRankWilds);
  if (!used.length) return false;
  const suits = used.map((card) => card.suit);
  if (new Set(suits).size !== suits.length) return false;
  return used.length + substitutes === cards.length;
}

function enumerateMelds(cards, wildRank) {
  const melds = [];
  const n = cards.length;
  const total = 1 << n;
  for (let mask = 1; mask < total; mask += 1) {
    let count = 0;
    for (let bit = mask; bit; bit >>= 1) count += bit & 1;
    if (count < 3) continue;
    const group = [];
    for (let i = 0; i < n; i += 1) if (mask & (1 << i)) group.push(cards[i]);
    const kind = meldKind(group, wildRank);
    if (!kind) continue;
    const points = group.reduce((sum, card) => sum + cardPoints(card, wildRank), 0);
    melds.push({ mask, kind, points });
  }
  return melds;
}

const assessCache = new Map();

export function assess(cards, wildRank) {
  const key = `${wildRank}|${cards.map((card) => card.id).sort().join(',')}`;
  if (assessCache.has(key)) return assessCache.get(key);
  const n = cards.length;
  const full = (1 << n) - 1;
  const total = cap(cards.reduce((sum, card) => sum + cardPoints(card, wildRank), 0));
  if (!n) return { points: 0, canShow: false, groups: [] };
  const melds = enumerateMelds(cards, wildRank);
  const dp = Array(full + 1);
  dp[0] = { pures: 0, seqs: 0, groups: 0, purePts: 0, qualified: false, path: [] };
  let showGroups = null;
  for (let mask = 0; mask <= full; mask += 1) {
    const state = dp[mask];
    if (!state) continue;
    for (let m = 0; m < melds.length; m += 1) {
      const meld = melds[m];
      if (mask & meld.mask) continue;
      const next = mask | meld.mask;
      const pures = state.pures + (meld.kind === 'pure' ? 1 : 0);
      const seqs = state.seqs + (meld.kind === 'set' ? 0 : 1);
      const groups = state.groups + 1;
      const purePts = state.purePts + (meld.kind === 'pure' ? meld.points : 0);
      const qualified = pures >= 1 && seqs >= 2;
      const path = groups <= 4 ? state.path.concat(m) : null;
      const cand = { pures, seqs, groups, purePts, qualified, path };
      const have = dp[next];
      const better = !have
        || (cand.qualified && !have.qualified)
        || (cand.qualified === have.qualified && cand.purePts > have.purePts);
      if (!better) continue;
      dp[next] = cand;
      if (next === full && qualified && path && (groups === 3 || groups === 4)) {
        showGroups = path.map((index) => {
          const found = melds[index];
          const group = [];
          for (let i = 0; i < n; i += 1) if (found.mask & (1 << i)) group.push(cards[i]);
          return group;
        });
      }
    }
  }

  let best = total;
  for (let mask = 0; mask <= full; mask += 1) {
    const state = dp[mask];
    if (!state) continue;
    let points = total;
    if (state.pures > 0 && !state.qualified) points = cap(total - state.purePts);
    if (state.qualified) {
      let covered = 0;
      for (let i = 0; i < n; i += 1) {
        if (mask & (1 << i)) covered += cardPoints(cards[i], wildRank);
      }
      points = cap(total - covered);
    }
    if (points < best) best = points;
  }

  const shown = dp[full];
  const canShow = Boolean(shown?.qualified && (shown.groups === 3 || shown.groups === 4) && showGroups?.length);
  const result = { points: best, canShow, groups: canShow ? showGroups : [] };
  if (assessCache.size > 300) assessCache.clear();
  assessCache.set(key, result);
  return result;
}

export function scoreSubmission(cards, idGroups, wildRank) {
  const groups = groupsFromIds(cards, idGroups);
  const covered = new Set();
  let purePoints = 0;
  let pures = 0;
  let sequences = 0;
  groups.forEach((group) => {
    const kind = meldKind(group, wildRank);
    if (!kind) return;
    const points = group.reduce((sum, card) => sum + cardPoints(card, wildRank), 0);
    group.forEach((card) => covered.add(card.id));
    if (kind === 'pure') {
      pures += 1;
      sequences += 1;
      purePoints += points;
    } else if (kind === 'impure') sequences += 1;
  });
  const raw = cards.reduce((sum, card) => sum + cardPoints(card, wildRank), 0);
  if (pures < 1) return cap(raw);
  if (sequences < 2) return cap(raw - purePoints);
  const loose = cards
    .filter((card) => !covered.has(card.id))
    .reduce((sum, card) => sum + cardPoints(card, wildRank), 0);
  return cap(loose);
}

export function scoreGroups(cards, groups, wildRank) {
  const seen = new Set();
  const flat = [];
  for (const group of groups || []) {
    for (const card of group) {
      if (!card || seen.has(card.id)) return { ok: false, points: POINT_CAP, reason: 'Repeat a card once' };
      seen.add(card.id);
      flat.push(card);
    }
  }
  if (flat.length !== cards.length || cards.some((card) => !seen.has(card.id))) {
    return { ok: false, points: POINT_CAP, reason: 'Arrange all 13 cards' };
  }
  if (groups.length < 3 || groups.length > 4) {
    return { ok: false, points: assess(cards, wildRank).points, reason: 'Use 3 or 4 groups' };
  }
  let pures = 0;
  let seqs = 0;
  for (const group of groups) {
    const kind = meldKind(group, wildRank);
    if (!kind) return { ok: false, points: assess(cards, wildRank).points, reason: 'A group is not a sequence or set' };
    if (kind === 'pure') pures += 1;
    if (kind !== 'set') seqs += 1;
  }
  if (pures < 1 || seqs < 2) {
    return { ok: false, points: assess(cards, wildRank).points, reason: 'Need a pure sequence and a second sequence' };
  }
  return { ok: true, points: 0, reason: '' };
}

function byId(cards, id) {
  return cards.find((card) => card.id === id) || null;
}

function groupsFromIds(hand, idGroups) {
  return (idGroups || []).map((ids) => ids.map((id) => byId(hand, id)).filter(Boolean)).filter((group) => group.length);
}

function syncGroups(player) {
  const ids = new Set(player.hand.map((card) => card.id));
  const kept = [];
  const seen = new Set();
  for (const group of player.groups || []) {
    const next = group.filter((id) => ids.has(id) && !seen.has(id));
    next.forEach((id) => seen.add(id));
    if (next.length) kept.push(next);
  }
  player.hand.forEach((card) => {
    if (!seen.has(card.id)) kept.push([card.id]);
  });
  player.groups = kept;
}

function initialGroups(hand) {
  const order = ['S', 'H', 'D', 'C', 'J'];
  const buckets = new Map();
  const sorted = hand.slice().sort((a, b) => order.indexOf(a.suit) - order.indexOf(b.suit) || b.value - a.value);
  sorted.forEach((card) => {
    if (!buckets.has(card.suit)) buckets.set(card.suit, []);
    buckets.get(card.suit).push(card.id);
  });
  return [...buckets.values()];
}

function alive(match) {
  return match.players.filter((player) => !player.out);
}

function nextAlive(match, seat) {
  const count = match.players.length;
  for (let step = 1; step <= count; step += 1) {
    const next = (seat + step) % count;
    if (!match.players[next].out) return next;
  }
  return null;
}

function armTurn(match, seat) {
  match.turn = seat;
  match.phase = 'pick';
  match.turnDeadline = Date.now() + TURN_MS;
  match.pickedCardId = null;
}

function openTop(match) {
  return match.open[match.open.length - 1] || null;
}

function canTakeOpen(match) {
  const top = openTop(match);
  if (!top) return false;
  if (!isWild(top, match.wildRank)) return true;
  return match.firstAction && match.turn === match.firstPlayer;
}

function recycle(match) {
  if (match.closed.length || match.open.length <= 1) return;
  const top = match.open.pop();
  match.closed = shuffle(match.open);
  match.open = [top];
  pushLog(match, 'Closed deck rebuilt from the discard pile');
}

function finish(match, winnerSeat) {
  match.phase = 'finished';
  match.turn = null;
  match.turnDeadline = null;
  match.showDeadline = null;
  const rows = match.players.map((player) => ({
    seat: player.seat,
    name: player.name,
    points: player.seat === winnerSeat ? 0 : player.points,
    out: player.out,
    reason: player.seat === winnerSeat ? 'winner' : player.reason,
  }));
  if (winnerSeat != null) match.players[winnerSeat].points = 0;
  const pool = rows.reduce((sum, row) => sum + (row.seat === winnerSeat ? 0 : row.points), 0) * match.pointValue;
  const payout = winnerSeat === 0
    ? Math.round(pool * (1 - COMMISSION_RATE / 100) * 100) / 100
    : 0;
  const you = rows.find((row) => row.seat === 0);
  match.result = {
    winnerSeat,
    winnerName: winnerSeat == null ? null : match.players[winnerSeat].name,
    youWon: winnerSeat === 0,
    yourPoints: you?.points || 0,
    pool: Math.round(pool * 100) / 100,
    payout: winnerSeat === 0 ? payout : 0,
    loss: winnerSeat === 0 ? 0 : Math.round((you?.points || 0) * match.pointValue * 100) / 100,
    rows,
  };
  pushLog(match, winnerSeat == null ? 'Round closed' : `${match.players[winnerSeat].name} won the round`);
}

function eliminate(match, seat, points, reason) {
  const player = match.players[seat];
  player.out = true;
  player.points = points;
  player.reason = reason;
  pushLog(match, `${player.name} is out · ${points} points`);
  if (alive(match).length <= 1) {
    const winner = alive(match)[0];
    finish(match, winner ? winner.seat : null);
    return true;
  }
  return false;
}

function compareToss(a, b) {
  if (a.card.value !== b.card.value) return b.card.value - a.card.value;
  if (SUIT_POWER[a.card.suit] !== SUIT_POWER[b.card.suit]) return SUIT_POWER[b.card.suit] - SUIT_POWER[a.card.suit];
  return a.seat - b.seat;
}

export function createMatch({ id, pointValue, players, youName, youAvatar, opponentNames, opponentAvatars }) {
  const count = PLAYER_OPTIONS.includes(players) ? players : 2;
  const value = POINT_OPTIONS.includes(pointValue) ? pointValue : 0;
  let deck = shuffle(buildDeck(count));
  const toss = [];
  for (let seat = 0; seat < count; seat += 1) {
    toss.push({ seat, card: deck.pop() });
  }
  const ranked = toss.slice().sort(compareToss);
  const firstPlayer = ranked[0].seat;
  deck = shuffle(deck.concat(toss.map((item) => item.card)));

  const seats = Array.from({ length: count }, (_, seat) => ({
    seat,
    name: seat === 0 ? (youName || 'You') : opponentNames[seat - 1],
    avatarUrl: seat === 0 ? (youAvatar || null) : (opponentAvatars?.[seat - 1] || null),
    hand: [],
    groups: [],
    out: false,
    points: 0,
    reason: '',
    pickedOnce: false,
    missed: 0,
  }));
  let dealSeat = firstPlayer;
  for (let n = 0; n < 13 * count; n += 1) {
    seats[dealSeat].hand.push(deck.pop());
    dealSeat = (dealSeat + 1) % count;
  }
  seats.forEach((player) => {
    player.groups = initialGroups(player.hand);
  });

  const wildIndex = crypto.randomInt(0, deck.length);
  const wildCard = deck.splice(wildIndex, 1)[0];
  const wildRank = wildCard.rank === 'PJ' ? 'A' : wildCard.rank;
  const open = [deck.pop()];

  const match = {
    id,
    pointValue: value,
    playerCount: count,
    players: seats,
    closed: deck,
    open,
    wildCard,
    wildRank,
    toss: toss.map((item) => ({ seat: item.seat, card: item.card })),
    firstPlayer,
    firstAction: true,
    turn: null,
    phase: 'toss',
    turnDeadline: null,
    showDeadline: null,
    pickedCardId: null,
    finishCard: null,
    declarer: null,
    result: null,
    settled: value <= 0,
    log: [],
  };
  pushLog(match, `${seats[firstPlayer].name} won the toss`);
  pushLog(match, wildCard.rank === 'PJ' ? 'Printed joker turned. Aces are wild.' : `${wildCard.rank} is wild`);
  return match;
}

export function ready(match) {
  if (match.phase !== 'toss') throw new Error('Toss is over');
  armTurn(match, match.firstPlayer);
  pushLog(match, `${match.players[match.firstPlayer].name} to play`);
  return match;
}

export function setGroups(match, seat, idGroups) {
  const player = match.players[seat];
  if (!player || player.out) throw new Error('You are out of this round');
  const incoming = Array.isArray(idGroups) ? idGroups : [];
  const seen = new Set();
  const groups = [];
  incoming.forEach((ids) => {
    const next = [];
    (Array.isArray(ids) ? ids : []).forEach((id) => {
      if (byId(player.hand, id) && !seen.has(id)) {
        seen.add(id);
        next.push(id);
      }
    });
    if (next.length) groups.push(next);
  });
  player.hand.forEach((card) => {
    if (!seen.has(card.id)) groups.push([card.id]);
  });
  player.groups = groups;
  return match;
}

function drawClosed(match) {
  recycle(match);
  if (!match.closed.length) throw new Error('No card left to draw');
  return match.closed.pop();
}

export function pickCard(match, seat, source) {
  if (match.phase !== 'pick' || match.turn !== seat) throw new Error('Wait for your turn');
  const player = match.players[seat];
  if (player.out) throw new Error('You are out of this round');
  if (player.hand.length !== 13) throw new Error('Pick with 13 cards');
  let card;
  if (source === 'open') {
    if (!canTakeOpen(match)) throw new Error('That open card cannot be picked');
    card = match.open.pop();
  } else {
    card = drawClosed(match);
  }
  player.hand.push(card);
  player.groups.push([card.id]);
  player.pickedOnce = true;
  player.missed = 0;
  match.firstAction = false;
  match.phase = 'discard';
  match.pickedCardId = card.id;
  pushLog(match, `${player.name} picked from the ${source === 'open' ? 'open' : 'closed'} deck`);
  return match;
}

function throwCard(match, seat, cardId) {
  const player = match.players[seat];
  const index = player.hand.findIndex((card) => card.id === cardId);
  if (index < 0) throw new Error('That card is not in your hand');
  if (player.hand.length !== 14) throw new Error('Discard with 14 cards');
  const [card] = player.hand.splice(index, 1);
  player.groups = player.groups.map((group) => group.filter((id) => id !== card.id)).filter((group) => group.length);
  match.open.push(card);
  match.pickedCardId = null;
  return card;
}

export function discardCard(match, seat, cardId, idGroups) {
  if (match.phase !== 'discard' || match.turn !== seat) throw new Error('Pick a card first');
  if (idGroups) setGroups(match, seat, idGroups);
  const player = match.players[seat];
  const card = throwCard(match, seat, cardId);
  pushLog(match, `${player.name} discarded ${card.rank === 'PJ' ? 'Joker' : `${card.rank}${SYMBOL[card.suit]}`}`);
  const next = nextAlive(match, seat);
  if (next == null) {
    finish(match, seat);
    return match;
  }
  armTurn(match, next);
  return match;
}

export function declareHand(match, seat, cardId, idGroups) {
  if (match.phase !== 'discard' || match.turn !== seat) throw new Error('Declare after you pick');
  const player = match.players[seat];
  if (!cardId) {
    const finish = player.hand.find((card) => assess(player.hand.filter((item) => item.id !== card.id), match.wildRank).canShow);
    if (!finish) throw new Error('This hand cannot be shown');
    const rest = player.hand.filter((card) => card.id !== finish.id);
    const view = assess(rest, match.wildRank);
    player.groups = view.groups.map((group) => group.map((card) => card.id));
    cardId = finish.id;
  } else if (idGroups) setGroups(match, seat, idGroups);
  const card = throwCard(match, seat, cardId);
  match.open.pop();
  const grouped = groupsFromIds(player.hand, player.groups);
  const verdict = scoreGroups(player.hand, grouped, match.wildRank);
  if (!verdict.ok) {
    player.hand.push(card);
    syncGroups(player);
    const ended = eliminate(match, seat, POINT_CAP, 'invalid');
    pushLog(match, `${player.name} made an invalid show. 80 points`);
    if (!ended) armTurn(match, nextAlive(match, seat));
    return match;
  }
  match.finishCard = card;
  match.declarer = seat;
  player.points = 0;
  player.reason = 'show';
  match.phase = 'show';
  match.turn = null;
  match.turnDeadline = null;
  match.showDeadline = Date.now() + SHOW_MS;
  match.players.forEach((other) => {
    if (other.seat === seat || other.out) {
      other.shown = true;
      return;
    }
    if (other.seat !== 0) {
      const view = assess(other.hand, match.wildRank);
      other.points = view.points;
      other.reason = 'show';
      other.shown = true;
      if (view.groups.length) other.groups = view.groups.map((group) => group.map((item) => item.id));
    } else {
      other.shown = false;
    }
  });
  pushLog(match, `${player.name} declared`);
  closeShowIfReady(match);
  return match;
}

function closeShowIfReady(match) {
  if (match.phase !== 'show') return;
  if (match.players.some((player) => !player.out && player.seat !== match.declarer && !player.shown)) return;
  finish(match, match.declarer);
}

export function submitShow(match, seat, idGroups) {
  if (match.phase !== 'show') throw new Error('No declaration is open');
  const player = match.players[seat];
  if (!player || player.out || seat === match.declarer) throw new Error('You do not submit a show');
  if (idGroups) setGroups(match, seat, idGroups);
  player.points = scoreSubmission(player.hand, player.groups, match.wildRank);
  player.reason = 'show';
  player.shown = true;
  closeShowIfReady(match);
  return match;
}

export function dropHand(match, seat) {
  if (match.phase !== 'pick' || match.turn !== seat) throw new Error('You can drop before you pick');
  const player = match.players[seat];
  const points = player.pickedOnce ? 40 : 20;
  const reason = player.pickedOnce ? 'middle' : 'first';
  const ended = eliminate(match, seat, points, reason);
  if (!ended) {
    match.firstAction = false;
    armTurn(match, nextAlive(match, seat));
  }
  return match;
}

function autoPlay(match, seat) {
  const player = match.players[seat];
  if (match.phase === 'discard' && match.pickedCardId) {
    discardCard(match, seat, match.pickedCardId);
    return;
  }
  const card = drawClosed(match);
  player.hand.push(card);
  player.groups.push([card.id]);
  player.pickedOnce = true;
  match.firstAction = false;
  match.phase = 'discard';
  match.pickedCardId = card.id;
  discardCard(match, seat, card.id);
}

export function timeoutSeat(match, seat) {
  if (match.phase === 'show') {
    if (seat === 0 && match.declarer !== 0 && !match.players[0].shown) submitShow(match, 0);
    return match;
  }
  if (match.turn !== seat || (match.phase !== 'pick' && match.phase !== 'discard')) return match;
  const player = match.players[seat];
  player.missed += 1;
  if (player.missed >= 3) {
    const ended = eliminate(match, seat, 40, 'timeout');
    if (!ended) armTurn(match, nextAlive(match, seat));
    return match;
  }
  autoPlay(match, seat);
  player.missed += 0;
  return match;
}

function botDiscard(match, seat) {
  const player = match.players[seat];
  let bestId = player.hand[0].id;
  let best = Infinity;
  let showId = null;
  player.hand.forEach((card) => {
    const rest = player.hand.filter((item) => item.id !== card.id);
    const view = assess(rest, match.wildRank);
    if (view.canShow && showId == null) showId = card.id;
    if (view.points < best) {
      best = view.points;
      bestId = card.id;
    }
  });
  if (showId) {
    const rest = player.hand.filter((card) => card.id !== showId);
    const view = assess(rest, match.wildRank);
    player.groups = view.groups.map((group) => group.map((card) => card.id));
    declareHand(match, seat, showId);
    return;
  }
  discardCard(match, seat, bestId);
}

export function stepBot(match) {
  if (match.phase === 'toss' || match.phase === 'finished' || match.phase === 'show') return false;
  if (match.turn == null || match.turn === 0) return false;
  const seat = match.turn;
  const player = match.players[seat];
  if (match.phase === 'pick') {
    const view = assess(player.hand, match.wildRank);
    const naturals = player.hand.filter((card) => !isWild(card, match.wildRank));
    const pair = naturals.some((card, index) => naturals.some((other, otherIndex) => otherIndex > index && other.rank === card.rank));
    const touch = naturals.some((card, index) => naturals.some((other, otherIndex) => otherIndex > index && other.suit === card.suit && Math.abs(other.value - card.value) === 1));
    if (!player.pickedOnce && view.points >= 40 && !pair && !touch) {
      dropHand(match, seat);
      return true;
    }
    const top = openTop(match);
    const takeOpen = top && canTakeOpen(match) && (isWild(top, match.wildRank) || top.rank === 'A' || player.hand.some((card) => card.rank === top.rank || card.suit === top.suit));
    pickCard(match, seat, takeOpen ? 'open' : 'closed');
    return true;
  }
  botDiscard(match, seat);
  return true;
}

export function packGroups(cards, wildRank) {
  const view = assess(cards, wildRank);
  if (view.canShow && view.groups.length) return view.groups;
  const melds = enumerateMelds(cards, wildRank);
  const order = { pure: 0, impure: 1, set: 2 };
  melds.sort((a, b) => order[a.kind] - order[b.kind] || b.points - a.points);
  let used = 0;
  const groups = [];
  melds.forEach((meld) => {
    if (used & meld.mask) return;
    used |= meld.mask;
    const group = [];
    for (let i = 0; i < cards.length; i += 1) if (meld.mask & (1 << i)) group.push(cards[i]);
    groups.push(group);
  });
  const loose = cards.filter((_, index) => (used & (1 << index)) === 0);
  if (loose.length) groups.push(loose);
  return groups.length ? groups : [cards.slice()];
}

export function arrange(match, seat) {
  const player = match.players[seat];
  if (!player || player.out) throw new Error('You are out of this round');
  player.groups = packGroups(player.hand, match.wildRank).map((group) => group.map((card) => card.id));
  return match;
}

export function leave(match) {
  if (match.phase === 'finished') return match;
  const player = match.players[0];
  if (!player.out) {
    const points = player.pickedOnce ? 40 : 20;
    player.out = true;
    player.points = points;
    player.reason = player.pickedOnce ? 'middle' : 'first';
  }
  const winner = alive(match).find((item) => item.seat !== 0) || null;
  finish(match, winner ? winner.seat : null);
  return match;
}

export function minBalance(pointValue) {
  return Math.round(pointValue * POINT_CAP * 100) / 100;
}

export function publicState(match) {
  const you = match.players[0];
  const showCards = match.phase === 'finished' || match.phase === 'show';
  return {
    id: match.id,
    phase: match.phase,
    pointValue: match.pointValue,
    minBalance: minBalance(match.pointValue),
    playerCount: match.playerCount,
    wildRank: match.wildRank,
    wildCard: presentCard(match.wildCard),
    openCard: presentCard(openTop(match)),
    closedCount: match.closed.length,
    finishCard: presentCard(match.finishCard),
    declarer: match.declarer,
    firstPlayer: match.firstPlayer,
    canPickOpen: match.phase === 'pick' && canTakeOpen(match),
    turn: match.turn,
    yourTurn: match.turn === 0,
    turnLeftMs: match.turnDeadline ? Math.max(0, match.turnDeadline - Date.now()) : null,
    showLeftMs: match.showDeadline ? Math.max(0, match.showDeadline - Date.now()) : null,
    toss: (match.toss || []).map((item) => ({
      seat: item.seat,
      name: match.players[item.seat].name,
      card: presentCard(item.card),
      won: item.seat === match.firstPlayer,
    })),
    yourHand: you.hand.map(presentCard),
    yourGroups: (you.groups || []).map((ids) => ids.map((id) => presentCard(byId(you.hand, id))).filter(Boolean)),
    yourPoints: assess(you.hand, match.wildRank).points,
    canShow: match.phase === 'discard' && match.turn === 0 && you.hand.length === 14
      ? you.hand.some((card) => assess(you.hand.filter((item) => item.id !== card.id), match.wildRank).canShow)
      : false,
    players: match.players.map((player) => ({
      seat: player.seat,
      name: player.name,
      avatarUrl: player.avatarUrl || null,
      isYou: player.seat === 0,
      isTurn: match.turn === player.seat,
      cards: player.hand.length,
      out: player.out,
      points: showCards || player.out ? player.points : null,
      reason: player.reason || '',
      hand: showCards ? player.hand.map(presentCard) : null,
    })),
    result: match.result,
    log: match.log.slice(-8),
  };
}
