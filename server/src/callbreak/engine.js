import crypto from 'crypto';

const SUITS = ['S', 'H', 'D', 'C'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUIT_ORDER = { S: 0, H: 1, C: 2, D: 3 };
const SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };

export const MIN_CALL = 1;
export const MAX_CALL = 8;

function rankValue(rank) {
  return RANKS.indexOf(rank) + 2;
}

export function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `${suit}${rank}`,
        suit,
        rank,
        value: rankValue(rank),
      });
    }
  }
  return deck;
}

export function shuffle(cards) {
  const deck = cards.slice();
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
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

export function scoreTenths(bid, tricks) {
  if (tricks >= bid) return bid * 10 + (tricks - bid);
  return -bid * 10;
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
  if (match.log.length > 24) match.log.splice(0, match.log.length - 24);
}

export function legalCards(hand, trick) {
  if (!trick.length) return hand.slice();
  const lead = trick[0].card.suit;
  const follow = hand.filter((card) => card.suit === lead);
  return follow.length ? follow : hand.slice();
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
  const winnerSeat = trickWinner(trick);
  const best = trick.find((play) => play.seat === winnerSeat).card;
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

function finishMatch(match) {
  match.phase = 'finished';
  match.turn = null;
  match.scores = match.bids.map((bid, seat) => scoreTenths(bid, match.tricks[seat]));
  const best = Math.max(...match.scores);
  const leaders = match.scores.map((score, seat) => (score === best ? seat : -1)).filter((seat) => seat >= 0);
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
  const winnerLabel = match.result.winnerName ? `${match.result.winnerName} tops the table` : 'Top score is tied';
  pushLog(match, `Hand over. ${winnerLabel}.`);
}

export function placeBid(match, seat, bid) {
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
    return;
  }
  match.turn = (seat + 1) % 4;
}

export function playCard(match, seat, cardId) {
  if (match.phase !== 'playing') throw new Error('Cards are not in play');
  if (match.turn !== seat) throw new Error('Wait for your turn');
  const hand = match.hands[seat];
  const legal = legalCards(hand, match.trick);
  const card = legal.find((item) => item.id === cardId);
  if (!card) {
    if (hand.some((item) => item.id === cardId)) throw new Error('Follow suit');
    throw new Error('That card is not in your hand');
  }

  match.hands[seat] = hand.filter((item) => item.id !== card.id);
  match.trick.push({ seat, card });
  pushLog(match, `${match.players[seat].name} played ${card.rank}${SYMBOL[card.suit]}`);

  if (match.trick.length < 4) {
    match.turn = (seat + 1) % 4;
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
    finishMatch(match);
    return;
  }
  match.turn = winner;
}

export function advanceBots(match) {
  let guard = 0;
  while (match.phase !== 'finished' && match.turn !== 0 && guard < 80) {
    guard += 1;
    if (match.phase === 'bidding') {
      placeBid(match, match.turn, chooseBid(match.hands[match.turn]));
      continue;
    }
    const card = choosePlay(match, match.turn);
    playCard(match, match.turn, card.id);
  }
  if (guard >= 80) throw new Error('Call Break could not continue');
}

export function createMatch({ id, betAmount, winPayout, youName, opponentNames }) {
  const deck = shuffle(createDeck());
  const hands = [[], [], [], []];
  for (let i = 0; i < deck.length; i += 1) hands[i % 4].push(deck[i]);

  const dealer = crypto.randomInt(0, 4);
  const firstBidder = (dealer + 1) % 4;
  const match = {
    id,
    betAmount,
    winPayout,
    dealer,
    firstBidder,
    turn: firstBidder,
    phase: 'bidding',
    hands,
    bids: [null, null, null, null],
    tricks: [0, 0, 0, 0],
    tricksPlayed: 0,
    trick: [],
    lastTrick: null,
    players: [
      { name: youName || 'You' },
      { name: opponentNames[0] },
      { name: opponentNames[1] },
      { name: opponentNames[2] },
    ],
    scores: null,
    result: null,
    settled: betAmount <= 0,
    log: [],
  };
  pushLog(match, `${match.players[dealer].name} deals. Spades are trump.`);
  advanceBots(match);
  return match;
}

export function publicState(match) {
  const yourHand = sortHand(match.hands[0]).map(presentCard);
  const legalIds = match.phase === 'playing' && match.turn === 0
    ? legalCards(match.hands[0], match.trick).map((card) => card.id)
    : [];

  return {
    id: match.id,
    phase: match.phase,
    betAmount: match.betAmount,
    winPayout: match.winPayout,
    turn: match.turn,
    dealer: match.dealer,
    tricksPlayed: match.tricksPlayed,
    trickNumber: match.phase === 'finished' ? 13 : Math.min(13, match.tricksPlayed + 1),
    leadSuit: match.trick[0]?.card.suit || null,
    leadSymbol: match.trick[0] ? SYMBOL[match.trick[0].card.suit] : null,
    yourHand,
    legalCardIds: legalIds,
    trick: match.trick.map((play) => ({ seat: play.seat, card: presentCard(play.card) })),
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
      isYou: seat === 0,
      isTurn: match.turn === seat,
      bid: match.bids[seat],
      tricks: match.tricks[seat],
      cardsLeft: match.hands[seat].length,
      score: match.scores ? formatTenths(match.scores[seat]) : null,
    })),
    result: match.result,
    log: match.log.slice(-8),
  };
}
