import crypto from 'crypto';

const SUITS = ['S', 'H', 'D', 'C'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUIT_ORDER = { S: 0, D: 1, C: 2, H: 3 };
const SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };
const SEATS = [0, 1, 2, 3];

export const MIN_CALL = 1;
export const MAX_CALL = 13;
export const TURN_MS = 12000;
export const PLAY_MS = 30000;
export const DEAL_MS = 7800;
export const ROUND_OPTIONS = [1, 3, 5, 8];
export const DEFAULT_ROUNDS = 5;

function rankValue(rank) {
  return RANKS.indexOf(rank) + 2;
}

export function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `${suit}${rank}`, suit, rank, value: rankValue(rank) });
    }
  }
  return deck;
}

export function shuffle(cards) {
  let deck = cards.slice();
  for (let pass = 0; pass < 3; pass += 1) {
    for (let i = deck.length - 1; i > 0; i -= 1) {
      const j = crypto.randomInt(0, i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const cut = crypto.randomInt(0, deck.length);
    deck = deck.slice(cut).concat(deck.slice(0, cut));
  }
  return deck;
}

export function presentCard(card) {
  return {
    id: card.id,
    suit: card.suit,
    rank: card.rank,
    red: card.suit === 'H' || card.suit === 'D',
    symbol: SYMBOL[card.suit],
  };
}

export function sortHand(hand) {
  return hand.slice().sort((a, b) => SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || b.value - a.value);
}

export function nextSeat(match, seat) {
  return match?.antiClockwise ? (seat + 3) % 4 : (seat + 1) % 4;
}

export function scoreTenths(bid, tricks) {
  if (tricks < bid) return -bid * 10;
  if (bid >= 8) return 130;
  return bid * 10 + (tricks - bid);
}

export function formatTenths(tenths) {
  const neg = tenths < 0;
  const abs = Math.abs(tenths);
  const whole = Math.floor(abs / 10);
  const frac = abs % 10;
  const body = frac ? `${whole}.${frac}` : `${whole}`;
  return neg ? `-${body}` : body;
}

function pushLog(match, line) {
  match.log.push(line);
  if (match.log.length > 40) match.log.splice(0, match.log.length - 40);
}

function handOk(hand) {
  const spade = hand.some((card) => card.suit === 'S');
  const face = hand.some((card) => card.value >= 11);
  return spade && face;
}

function winningPlay(trick) {
  const seat = trickWinner(trick);
  return trick.find((play) => play.seat === seat);
}

export function legalCards(hand, trick) {
  if (!trick.length) return hand.slice();
  const lead = trick[0].card.suit;
  const follow = hand.filter((card) => card.suit === lead);
  const best = winningPlay(trick).card;

  if (follow.length) {
    if (best.suit !== lead) return follow;
    const higher = follow.filter((card) => card.value > best.value);
    return higher.length ? higher : follow;
  }

  const spades = hand.filter((card) => card.suit === 'S');
  if (!spades.length) return hand.slice();
  if (best.suit === 'S') {
    const higher = spades.filter((card) => card.value > best.value);
    return higher.length ? higher : spades;
  }
  return spades;
}

export function playRule(hand, trick) {
  if (!trick.length) return 'lead';
  const lead = trick[0].card.suit;
  const follow = hand.filter((card) => card.suit === lead);
  const legal = legalCards(hand, trick);
  if (follow.length) return legal.length < follow.length ? 'must-beat' : 'follow';
  const spades = hand.filter((card) => card.suit === 'S');
  if (!spades.length) return 'discard';
  return legal.length < spades.length ? 'overtrump' : 'trump';
}

function beats(card, best, leadSuit) {
  const cardTrump = card.suit === 'S';
  const bestTrump = best.suit === 'S';
  if (cardTrump !== bestTrump) return cardTrump;
  if (cardTrump && bestTrump) return card.value > best.value;
  if (card.suit !== leadSuit) return false;
  if (best.suit !== leadSuit) return true;
  return card.value > best.value;
}

export function trickWinner(trick) {
  const leadSuit = trick[0].card.suit;
  let best = trick[0];
  for (let i = 1; i < trick.length; i += 1) {
    if (beats(trick[i].card, best.card, leadSuit)) best = trick[i];
  }
  return best.seat;
}

function currentlyWins(card, trick) {
  if (!trick.length) return true;
  const best = winningPlay(trick).card;
  return beats(card, best, trick[0].card.suit);
}

function groupBySuit(hand) {
  const grouped = { S: [], H: [], D: [], C: [] };
  for (const card of hand) grouped[card.suit].push(card);
  return grouped;
}

function lowest(cards) {
  return cards.reduce((best, card) => (card.value < best.value ? card : best));
}

function highest(cards) {
  return cards.reduce((best, card) => (card.value > best.value ? card : best));
}

export function chooseBid(hand) {
  const bySuit = groupBySuit(hand);
  let tricks = 0;
  for (const card of bySuit.S) {
    if (card.value === 14) tricks += 1;
    else if (card.value >= 12) tricks += 0.8;
    else if (card.value >= 10) tricks += 0.45;
    else tricks += 0.15;
  }
  if (bySuit.S.length >= 5) tricks += 0.4;
  for (const suit of ['H', 'D', 'C']) {
    const cards = bySuit[suit];
    if (cards.some((card) => card.value === 14)) tricks += 1;
    if (cards.some((card) => card.value === 13) && cards.length >= 2) tricks += 0.6;
    if (cards.some((card) => card.value === 12) && cards.length >= 4) tricks += 0.3;
  }
  if (crypto.randomInt(0, 5) === 0) tricks += crypto.randomInt(0, 2) === 0 ? -1 : 1;
  return Math.max(MIN_CALL, Math.min(MAX_CALL, Math.round(tricks) || 1));
}

export function choosePlay(match, seat) {
  const hand = match.hands[seat];
  const legal = legalCards(hand, match.trick);
  const wantWin = match.tricks[seat] < match.bids[seat];

  if (!match.trick.length) {
    const side = legal.filter((card) => card.suit !== 'S');
    if (!wantWin) return lowest(side.length ? side : legal);
    const ace = side.find((card) => card.rank === 'A');
    if (ace) return ace;
    const king = side.find((card) => card.rank === 'K');
    if (king) return king;
    if (side.length) return highest(side);
    return highest(legal);
  }

  const winners = legal.filter((card) => currentlyWins(card, match.trick));
  if (wantWin && winners.length) return lowest(winners);
  const losers = legal.filter((card) => !currentlyWins(card, match.trick));
  const pool = losers.length ? losers : legal;
  const side = pool.filter((card) => card.suit !== 'S');
  return lowest(side.length ? side : pool);
}

function armTimer(match) {
  const waiting = match.turn === 0 && (match.phase === 'bidding' || match.phase === 'playing');
  const limit = match.phase === 'playing' ? PLAY_MS : TURN_MS;
  match.turnDeadline = waiting ? Date.now() + limit : null;
}

function ensureMatch(match) {
  if (!Array.isArray(match.totals)) match.totals = [0, 0, 0, 0];
  if (!Array.isArray(match.history)) match.history = [];
  if (!match.round) match.round = 1;
  if (!match.roundsTotal) match.roundsTotal = 1;
  if (!Array.isArray(match.log)) match.log = [];
  return match;
}

function dealRound(match) {
  let hands = null;
  let tries = 0;
  do {
    tries += 1;
    const deck = shuffle(createDeck());
    hands = [[], [], [], []];
    let seat = nextSeat(match, match.dealer);
    for (let i = 0; i < deck.length; i += 1) {
      hands[seat].push(deck[i]);
      seat = nextSeat(match, seat);
    }
  } while (hands.some((hand) => !handOk(hand)) && tries < 40);

  match.hands = hands;
  match.bids = [null, null, null, null];
  match.tricks = [0, 0, 0, 0];
  match.tricksPlayed = 0;
  match.trick = [];
  match.lastTrick = null;
  match.roundScores = null;
  match.phase = 'dealing';
  match.firstBidder = nextSeat(match, match.dealer);
  match.turn = null;
  match.dealUntil = Date.now() + DEAL_MS;
  match.turnDeadline = null;
  if (tries > 1) pushLog(match, 'A hand had no spade or face card. Dealt again.');
  const label = match.tieBreak ? 'Tie-break' : `Round ${match.round}/${match.roundsTotal}`;
  pushLog(match, `${label}. ${match.players[match.dealer].name} deals. Spades are trump.`);
}

function leadersOf(scores, pool) {
  const best = Math.max(...pool.map((seat) => scores[seat]));
  return pool.filter((seat) => scores[seat] === best);
}

function judge(match) {
  if (match.round < match.roundsTotal) return { done: false, kind: 'next' };
  if (match.tieBreak) {
    const pool = match.tieLeaders?.length ? match.tieLeaders : SEATS;
    const last = match.history[match.history.length - 1].scores;
    return { done: true, leaders: leadersOf(last, pool) };
  }
  let leaders = leadersOf(match.totals, SEATS);
  if (leaders.length === 1) return { done: true, leaders };
  const last = match.history[match.history.length - 1].scores;
  leaders = leadersOf(last, leaders);
  if (leaders.length === 1) return { done: true, leaders };
  return { done: false, kind: 'tiebreak', leaders };
}

function closeMatch(match, leaders) {
  match.phase = 'finished';
  match.turn = null;
  match.turnDeadline = null;
  const youWon = leaders.length === 1 && leaders[0] === 0;
  const tiedForWin = leaders.includes(0) && leaders.length > 1;
  match.result = {
    youWon,
    tiedForWin,
    outcome: youWon ? 'win' : tiedForWin ? 'tie' : 'loss',
    winnerSeat: leaders.length === 1 ? leaders[0] : null,
    winnerName: leaders.length === 1 ? match.players[leaders[0]].name : null,
    payout: 0,
  };
  const winnerLabel = match.result.winnerName ? `${match.result.winnerName} wins the match` : 'Top score is tied';
  pushLog(match, `Match over. ${winnerLabel}.`);
}

function finishRound(match) {
  const scores = match.bids.map((bid, seat) => scoreTenths(bid, match.tricks[seat]));
  match.roundScores = scores;
  match.totals = match.totals.map((total, seat) => total + scores[seat]);
  match.history.push({
    round: match.round,
    bids: match.bids.slice(),
    tricks: match.tricks.slice(),
    scores,
  });
  match.phase = 'roundEnd';
  match.turn = null;
  match.turnDeadline = null;
  pushLog(match, `Round ${match.round} over.`);
}

export function finishDealing(match) {
  ensureMatch(match);
  if (match.phase !== 'dealing') return false;
  if (Date.now() + 600 < (match.dealUntil || 0)) throw new Error('Still shuffling');
  match.phase = 'bidding';
  match.turn = match.firstBidder;
  match.dealUntil = null;
  armTimer(match);
  return true;
}

export function placeBid(match, seat, bid) {
  ensureMatch(match);
  if (match.phase !== 'bidding') throw new Error('Bidding is closed');
  if (match.turn !== seat) throw new Error('Wait for your turn to call');
  const call = Number(bid);
  if (!Number.isInteger(call) || call < MIN_CALL || call > MAX_CALL) {
    throw new Error(`Call between ${MIN_CALL} and ${MAX_CALL}`);
  }
  match.bids[seat] = call;
  pushLog(match, `${match.players[seat].name} called ${call}`);
  if (match.bids.every((value) => value != null)) {
    match.phase = 'playing';
    match.turn = match.firstBidder;
    pushLog(match, `${match.players[match.firstBidder].name} leads`);
    armTimer(match);
    return;
  }
  match.turn = nextSeat(match, seat);
  armTimer(match);
}

export function playCard(match, seat, cardId) {
  ensureMatch(match);
  if (match.phase !== 'playing') throw new Error('Cards are not in play');
  if (match.turn !== seat) throw new Error('Wait for your turn');
  const hand = match.hands[seat];
  const legal = legalCards(hand, match.trick);
  const card = legal.find((item) => item.id === cardId);
  if (!card) {
    if (hand.some((item) => item.id === cardId)) throw new Error('That card cannot be played');
    throw new Error('That card is not in your hand');
  }

  match.hands[seat] = hand.filter((item) => item.id !== card.id);
  match.trick.push({ seat, card });
  pushLog(match, `${match.players[seat].name} played ${card.rank}${SYMBOL[card.suit]}`);

  if (match.trick.length < 4) {
    match.turn = nextSeat(match, seat);
    armTimer(match);
    return;
  }

  const winner = trickWinner(match.trick);
  match.tricks[winner] += 1;
  match.tricksPlayed += 1;
  match.lastTrick = {
    winnerSeat: winner,
    cards: match.trick.map((play) => ({ seat: play.seat, card: play.card })),
  };
  pushLog(match, `${match.players[winner].name} won the trick`);
  match.trick = [];

  if (match.tricksPlayed === 13) {
    finishRound(match);
    return;
  }
  match.turn = winner;
  armTimer(match);
}

export function autoMove(match, seat) {
  ensureMatch(match);
  pushLog(match, `${match.players[seat].name} timed out`);
  if (match.phase === 'bidding') {
    placeBid(match, seat, chooseBid(match.hands[seat]));
    return;
  }
  if (match.phase === 'playing') {
    const legal = legalCards(match.hands[seat], match.trick);
    playCard(match, seat, lowest(legal).id);
  }
}

export function stepBot(match) {
  ensureMatch(match);
  if (match.phase !== 'bidding' && match.phase !== 'playing') return false;
  if (match.turn == null || match.turn === 0) return false;
  if (match.phase === 'bidding') placeBid(match, match.turn, chooseBid(match.hands[match.turn]));
  else playCard(match, match.turn, choosePlay(match, match.turn).id);
  return true;
}

export function advanceBots(match) {
  let guard = 0;
  while (stepBot(match)) {
    guard += 1;
    if (guard > 80) throw new Error('Call Break could not continue');
  }
}

export function continueMatch(match) {
  ensureMatch(match);
  if (match.phase !== 'roundEnd') throw new Error('This round is still going');
  const decision = judge(match);
  if (decision.done) {
    closeMatch(match, decision.leaders);
    return;
  }
  if (decision.kind === 'tiebreak') {
    match.tieBreak = true;
    match.tieLeaders = decision.leaders;
  }
  match.round += 1;
  match.dealer = nextSeat(match, match.dealer);
  dealRound(match);
}

export function forfeit(match, reason = 'leave') {
  ensureMatch(match);
  if (match.phase === 'finished') return;
  const timedOut = reason === 'timeout';
  match.phase = 'finished';
  match.turn = null;
  match.turnDeadline = null;
  match.forfeited = true;
  match.result = {
    youWon: false,
    tiedForWin: false,
    outcome: 'loss',
    winnerSeat: null,
    winnerName: null,
    forfeited: true,
    timedOut,
    payout: 0,
  };
  pushLog(match, timedOut
    ? 'No card in 30 seconds. You are out of the game.'
    : 'You left the table. The entry stays lost.');
}

export function peekContinue(match) {
  if (match.phase !== 'roundEnd') return null;
  const decision = judge(match);
  if (decision.done) return 'finish';
  if (decision.kind === 'tiebreak') return 'tiebreak';
  return 'next';
}

export function createMatch({ id, betAmount, winPayout, youName, youAvatar, opponentNames, opponentAvatars, rounds }) {
  const roundsTotal = ROUND_OPTIONS.includes(Number(rounds)) ? Number(rounds) : DEFAULT_ROUNDS;
  const dealer = crypto.randomInt(0, 4);
  const match = {
    version: 2,
    antiClockwise: true,
    id,
    betAmount,
    winPayout,
    roundsTotal,
    round: 1,
    dealer,
    totals: [0, 0, 0, 0],
    history: [],
    tieBreak: false,
    tieLeaders: null,
    turn: null,
    phase: 'bidding',
    hands: [[], [], [], []],
    bids: [null, null, null, null],
    tricks: [0, 0, 0, 0],
    tricksPlayed: 0,
    trick: [],
    lastTrick: null,
    players: [
      { name: youName || 'You', avatarUrl: youAvatar || null },
      { name: opponentNames[0], avatarUrl: opponentAvatars?.[0] || null },
      { name: opponentNames[1], avatarUrl: opponentAvatars?.[1] || null },
      { name: opponentNames[2], avatarUrl: opponentAvatars?.[2] || null },
    ],
    result: null,
    settled: betAmount <= 0,
    log: [],
  };
  dealRound(match);
  return match;
}

const RULE_HINT = {
  lead: 'Your lead. Play any card.',
  follow: 'Follow suit.',
  'must-beat': 'You must play a higher card.',
  trump: 'No suit. A spade is required.',
  overtrump: 'Play a higher spade.',
  discard: 'No suit and no spade. Any card.',
};

export function publicState(match) {
  ensureMatch(match);
  const yourHand = sortHand(match.hands?.[0] || []).map(presentCard);
  const onYou = (match.phase === 'playing' || match.phase === 'bidding') && match.turn === 0;
  const legalIds = match.phase === 'playing' && match.turn === 0
    ? legalCards(match.hands[0], match.trick).map((card) => card.id)
    : [];
  const rule = match.phase === 'playing' && match.turn === 0 ? playRule(match.hands[0], match.trick) : null;

  return {
    id: match.id,
    version: match.version || 1,
    phase: match.phase,
    betAmount: match.betAmount,
    winPayout: match.winPayout,
    turn: match.turn,
    dealer: match.dealer,
    round: match.round,
    roundsTotal: match.roundsTotal,
    tieBreak: !!match.tieBreak,
    continueAs: peekContinue(match),
    tricksPlayed: match.tricksPlayed,
    trickNumber: match.phase === 'bidding' ? 0 : Math.min(13, (match.tricksPlayed || 0) + (match.phase === 'playing' ? 1 : 0)),
    leadSuit: match.trick?.[0]?.card.suit || null,
    leadSymbol: match.trick?.[0] ? SYMBOL[match.trick[0].card.suit] : null,
    dealLeftMs: match.phase === 'dealing' ? Math.max(0, (match.dealUntil || 0) - Date.now()) : 0,
    yourHand,
    legalCardIds: legalIds,
    rule,
    ruleHint: rule ? RULE_HINT[rule] : null,
    turnLeftMs: match.turnDeadline ? Math.max(0, match.turnDeadline - Date.now()) : null,
    trick: (match.trick || []).map((play) => ({ seat: play.seat, card: presentCard(play.card) })),
    lastTrick: match.lastTrick
      ? {
          winnerSeat: match.lastTrick.winnerSeat,
          winnerName: match.players[match.lastTrick.winnerSeat].name,
          cards: match.lastTrick.cards.map((play) => ({ seat: play.seat, card: presentCard(play.card) })),
        }
      : null,
    players: match.players.map((player, seat) => ({
      seat,
      name: player.name,
      avatarUrl: player.avatarUrl || null,
      isYou: seat === 0,
      isTurn: match.turn === seat,
      isDealer: match.dealer === seat,
      bid: match.bids[seat],
      tricks: match.tricks[seat],
      cardsLeft: match.hands?.[seat]?.length || 0,
      total: formatTenths(match.totals[seat] || 0),
      roundScore: match.roundScores ? formatTenths(match.roundScores[seat]) : null,
    })),
    totals: match.totals.map((score) => formatTenths(score)),
    history: match.history.map((round) => ({
      round: round.round,
      rows: round.bids.map((bid, seat) => ({
        seat,
        bid,
        tricks: round.tricks[seat],
        score: formatTenths(round.scores[seat]),
      })),
    })),
    result: match.result,
    log: match.log.slice(-8),
  };
}
