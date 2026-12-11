import crypto from 'crypto';

export const COMMISSION_RATE = 5;
export const TURN_MS = 20000;
export const PLAYER_OPTIONS = [2, 3, 4, 5, 6];
export const BOOT_OPTIONS = [0, 10, 25, 50, 100, 250, 500];

export const VARIANTS = [
  { id: 'classic', name: 'Classic Mufliss', blurb: 'The weakest Teen Patti hand wins.', cards: 3, shop: null },
  { id: 'jokers', name: 'Mufliss Jokers', blurb: '2, 3 and 5 are jokers. Best hand wins.', cards: 3, shop: null },
  { id: 'lowest-count', name: 'Lowest Count', blurb: 'Lowest point total wins.', cards: 3, shop: null },
  { id: 'shop-easy', name: 'Shopping Easy', blurb: 'Draw one, throw one. Lowest total wins.', cards: 3, shop: 'easy' },
  { id: 'shop-normal', name: 'Shopping Normal', blurb: 'Swap one card, or skip. Lowest total wins.', cards: 3, shop: 'normal' },
  { id: 'lowest-card', name: 'Lowest Card', blurb: 'One card. Lowest rank wins. 2 is low, Ace is high.', cards: 1, shop: null },
  { id: 'jokers-3', name: 'Jokers-3', blurb: 'Your lowest card is a joker. Best hand wins.', cards: 3, shop: null },
  { id: 'jokers-4', name: 'Jokers-4', blurb: '4 cards. The 2 lowest are jokers. Best 3-card hand wins.', cards: 4, shop: null },
];

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = [
  { id: 'S', symbol: '♠', red: false },
  { id: 'H', symbol: '♥', red: true },
  { id: 'D', symbol: '♦', red: true },
  { id: 'C', symbol: '♣', red: false },
];
const SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3 };
const JOKER_RANKS = new Set(['2', '3', '5']);
const CATEGORY = ['', 'High card', 'Pair', 'Colour', 'Sequence', 'Pure sequence', 'Trail'];

const VARIANT_IDS = new Set(VARIANTS.map((item) => item.id));

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function highValue(rank) {
  if (rank === 'A') return 14;
  if (rank === 'K') return 13;
  if (rank === 'Q') return 12;
  if (rank === 'J') return 11;
  return Number(rank);
}

function lowValue(rank) {
  if (rank === 'A') return 1;
  if (rank === 'K') return 13;
  if (rank === 'Q') return 12;
  if (rank === 'J') return 11;
  return Number(rank);
}

function pointValue(rank) {
  if (rank === 'A') return 1;
  if (rank === 'K' || rank === 'Q' || rank === 'J') return 10;
  return Number(rank);
}

function variantInfo(id) {
  return VARIANTS.find((item) => item.id === id);
}

function makeDeck() {
  const cards = [];
  let n = 0;
  SUITS.forEach((suit) => {
    RANKS.forEach((rank) => {
      cards.push({
        id: `c${n}`,
        rank,
        suit: suit.id,
        symbol: suit.symbol,
        red: suit.red,
        value: highValue(rank),
        low: lowValue(rank),
        points: pointValue(rank),
      });
      n += 1;
    });
  });
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

function cmpKey(a, b) {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff) return diff;
  }
  return 0;
}

function sequenceHigh(cards) {
  const vals = [...new Set(cards.map((card) => card.value))].sort((a, b) => a - b);
  if (vals.length !== 3) return 0;
  if (vals[0] + 1 === vals[1] && vals[1] + 1 === vals[2]) return vals[2];
  if (vals[0] === 2 && vals[1] === 3 && vals[2] === 14) return 3;
  return 0;
}

function classicKey(cards) {
  const ranks = cards.map((card) => card.value).sort((a, b) => b - a);
  const flush = new Set(cards.map((card) => card.suit)).size === 1;
  const count = {};
  ranks.forEach((rank) => { count[rank] = (count[rank] || 0) + 1; });
  const groups = Object.entries(count)
    .map(([rank, n]) => [n, Number(rank)])
    .sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  if (groups[0][0] === 3) return [6, groups[0][1]];
  const straight = sequenceHigh(cards);
  if (straight && flush) return [5, straight];
  if (straight) return [4, straight];
  if (flush) return [3, ...ranks];
  if (groups[0][0] === 2) return [2, groups[0][1], groups[1][1]];
  return [1, ...ranks];
}

function cardFrom(rank, suitId) {
  const suit = SUITS.find((item) => item.id === suitId);
  return {
    id: `w-${rank}${suitId}`,
    rank,
    suit: suitId,
    symbol: suit.symbol,
    red: suit.red,
    value: highValue(rank),
    low: lowValue(rank),
    points: pointValue(rank),
  };
}

function bestClassic(cards) {
  const wilds = cards.filter((card) => card.wild);
  const fixed = cards.filter((card) => !card.wild);
  if (!wilds.length) return classicKey(fixed);
  if (wilds.length >= 3 || !fixed.length) return [6, 14];
  let best = null;
  const pick = (index, acc) => {
    if (index === wilds.length) {
      const key = classicKey(fixed.concat(acc));
      if (!best || cmpKey(key, best) > 0) best = key;
      return;
    }
    RANKS.forEach((rank) => {
      SUITS.forEach((suit) => {
        acc.push(cardFrom(rank, suit.id));
        pick(index + 1, acc);
        acc.pop();
      });
    });
  };
  pick(0, []);
  return best;
}

function countKey(cards) {
  const sum = cards.reduce((total, card) => total + card.points, 0);
  const lows = cards.map((card) => card.low).sort((a, b) => a - b);
  return [sum, ...lows];
}

function jokers3Key(cards) {
  const low = Math.min(...cards.map((card) => card.value));
  return bestClassic(cards.map((card) => ({ ...card, wild: card.value === low })));
}

function jokers4Key(cards) {
  const ordered = [...cards].sort((a, b) => a.value - b.value || SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit]);
  const wildIds = new Set([ordered[0].id, ordered[1].id]);
  let best = null;
  for (let skip = 0; skip < cards.length; skip += 1) {
    const hand = cards.filter((_, index) => index !== skip).map((card) => ({ ...card, wild: wildIds.has(card.id) }));
    const key = bestClassic(hand);
    if (!best || cmpKey(key, best) > 0) best = key;
  }
  return best;
}

export function scoreHand(variant, cards) {
  if (variant === 'classic') return classicKey(cards);
  if (variant === 'jokers') return bestClassic(cards.map((card) => ({ ...card, wild: JOKER_RANKS.has(card.rank) })));
  if (variant === 'lowest-count' || variant === 'shop-easy' || variant === 'shop-normal') return countKey(cards);
  if (variant === 'lowest-card') return [cards[0].value];
  if (variant === 'jokers-3') return jokers3Key(cards);
  if (variant === 'jokers-4') return jokers4Key(cards);
  return classicKey(cards);
}

export function lowerWins(variant) {
  return variant === 'classic'
    || variant === 'lowest-count'
    || variant === 'shop-easy'
    || variant === 'shop-normal'
    || variant === 'lowest-card';
}

export function handLabel(variant, cards) {
  if (!cards?.length) return '';
  if (variant === 'lowest-count' || variant === 'shop-easy' || variant === 'shop-normal') {
    const sum = cards.reduce((total, card) => total + card.points, 0);
    return `Count ${sum}`;
  }
  if (variant === 'lowest-card') return `${cards[0].rank}${cards[0].symbol}`;
  const key = variant === 'classic' ? classicKey(cards) : scoreHand(variant, cards);
  return CATEGORY[key[0]] || 'Hand';
}

function note(match, text) {
  match.log.push(text);
  if (match.log.length > 16) match.log.splice(0, match.log.length - 16);
}

function activePlayers(match) {
  return match.players.filter((player) => !player.packed);
}

function nextActive(match, from) {
  const count = match.players.length;
  for (let step = 1; step <= count; step += 1) {
    const seat = (from + step) % count;
    if (!match.players[seat].packed) return seat;
  }
  return null;
}

function pay(match, player, amount) {
  const stake = round2(amount);
  if (stake <= 0) return;
  if (match.boot > 0 && player.seat === 0 && (Number(match.bank) || 0) + 0.001 < stake) {
    throw new Error('Insufficient balance');
  }
  player.paid = round2(player.paid + stake);
  match.pot = round2(match.pot + stake);
  if (match.boot > 0 && player.seat === 0) match.charge = round2((match.charge || 0) + stake);
}

function face(card) {
  return {
    id: card.id,
    rank: card.rank,
    label: card.rank,
    suit: card.suit,
    symbol: card.symbol,
    red: card.red,
  };
}

function hiddenCards(cards) {
  return cards.map((_, index) => ({ id: `back-${index}`, hidden: true }));
}

function pickWinners(match, players) {
  const low = lowerWins(match.variant);
  let best = null;
  let seats = [];
  players.forEach((player) => {
    const key = scoreHand(match.variant, player.hand);
    if (!best) {
      best = key;
      seats = [player.seat];
      return;
    }
    const diff = cmpKey(key, best);
    const better = low ? diff < 0 : diff > 0;
    if (better) {
      best = key;
      seats = [player.seat];
    } else if (diff === 0) seats.push(player.seat);
  });
  return seats;
}

function finish(match) {
  if (match.phase === 'finished') return;
  const live = activePlayers(match);
  const showdown = live.length > 1;
  const winners = live.length <= 1 ? live.map((player) => player.seat) : pickWinners(match, live);
  const net = match.boot > 0 ? round2(match.pot * (1 - COMMISSION_RATE / 100)) : 0;
  const share = winners.length ? Math.floor((net / winners.length) * 100) / 100 : 0;
  const youWon = winners.includes(0);
  match.phase = 'finished';
  match.turn = null;
  match.turnDeadline = null;
  match.result = {
    winnerSeats: winners,
    youWon,
    split: winners.length > 1,
    payout: youWon ? share : 0,
    staked: match.players[0].paid,
    reason: showdown ? 'show' : 'last',
    rows: match.players.map((player) => {
      const winner = winners.includes(player.seat);
      const reveal = player.seat === 0 || winner || (showdown && !player.packed);
      return {
        seat: player.seat,
        name: player.name,
        isYou: player.seat === 0,
        packed: player.packed,
        winner,
        label: winner && !showdown ? 'Won' : player.packed ? 'Packed' : handLabel(match.variant, player.hand),
        hand: reveal ? player.hand.map(face) : [],
      };
    }),
  };
  const names = winners.map((seat) => (seat === 0 ? 'You' : match.players[seat].name));
  note(match, winners.length > 1 ? `Split · ${names.join(', ')}` : `${names[0] || 'Nobody'} won the pot`);
}

function beginBet(match) {
  match.phase = 'bet';
  match.betRounds = 0;
  const first = nextActive(match, match.dealer);
  match.roundAnchor = first;
  match.turn = first;
  match.turnDeadline = first === 0 ? Date.now() + TURN_MS : null;
  note(match, 'Betting open');
}

function openShopTurn(match) {
  const player = match.players[match.turn];
  player.seen = true;
  if (match.shop === 'easy' && player.hand.length === match.dealCount) {
    if (!match.deck.length) throw new Error('Deck is empty');
    player.hand.push(match.deck.pop());
  }
  match.turnDeadline = match.turn === 0 ? Date.now() + TURN_MS : null;
}

function advanceShop(match, seat) {
  match.players[seat].shopDone = true;
  const count = match.players.length;
  let next = null;
  for (let step = 1; step <= count; step += 1) {
    const candidate = (seat + step) % count;
    const player = match.players[candidate];
    if (!player.packed && !player.shopDone) {
      next = candidate;
      break;
    }
  }
  if (next == null) {
    beginBet(match);
    return;
  }
  match.turn = next;
  openShopTurn(match);
}

function afterBet(match, seat) {
  const live = activePlayers(match);
  if (live.length <= 1) {
    finish(match);
    return;
  }
  if (match.potLimit && match.pot >= match.potLimit) {
    finish(match);
    return;
  }
  const next = nextActive(match, seat);
  if (match.players[match.roundAnchor]?.packed) match.roundAnchor = next;
  if (next === match.roundAnchor) {
    match.betRounds += 1;
    if (match.betRounds >= 4) {
      finish(match);
      return;
    }
    if (match.boot > 0) match.chaal = round2(match.chaal * 2);
  }
  match.turn = next;
  match.turnDeadline = next === 0 ? Date.now() + TURN_MS : null;
}

function stakeFor(match, player) {
  if (!match.chaal) return 0;
  return player.seen ? match.chaal : round2(match.chaal / 2);
}

function previousLive(match, from) {
  const count = match.players.length;
  for (let step = 1; step < count; step += 1) {
    const seat = (from - step + count) % count;
    if (!match.players[seat].packed) return match.players[seat];
  }
  return null;
}

function muflisBetter(match, cardsA, cardsB) {
  const diff = cmpKey(scoreHand(match.variant, cardsA), scoreHand(match.variant, cardsB));
  if (!diff) return 0;
  const low = lowerWins(match.variant);
  return (low ? diff < 0 : diff > 0) ? 1 : -1;
}

function shopAct(match, player, action, cardId) {
  if (match.turn !== player.seat) throw new Error('Not your turn');
  if (match.shop === 'easy') {
    if (action !== 'discard') throw new Error('Discard one card');
    if (player.hand.length !== match.dealCount + 1) throw new Error('Draw is not ready');
    const index = player.hand.findIndex((card) => card.id === cardId);
    if (index < 0) throw new Error('Pick a card to throw');
    match.discard.push(player.hand.splice(index, 1)[0]);
    note(match, `${player.seat === 0 ? 'You' : player.name} threw a card`);
    advanceShop(match, player.seat);
    return;
  }
  if (action === 'skip') {
    note(match, `${player.seat === 0 ? 'You' : player.name} skipped shopping`);
    advanceShop(match, player.seat);
    return;
  }
  if (action !== 'shop') throw new Error('Change a card or skip');
  const index = player.hand.findIndex((card) => card.id === cardId);
  if (index < 0) throw new Error('Pick a card to change');
  if (!match.deck.length) throw new Error('Deck is empty');
  pay(match, player, match.boot);
  match.discard.push(player.hand.splice(index, 1)[0]);
  player.hand.push(match.deck.pop());
  note(match, `${player.seat === 0 ? 'You' : player.name} changed a card`);
  advanceShop(match, player.seat);
}

function betAct(match, player, action) {
  if (match.turn !== player.seat) throw new Error('Not your turn');
  const who = player.seat === 0 ? 'You' : player.name;
  if (match.sideshow) {
    if (match.sideshow.target !== player.seat) throw new Error('Waiting for the side show');
    if (action === 'pack') {
      const asker = match.sideshow.asker;
      player.packed = true;
      match.sideshow = null;
      note(match, `${who} packed`);
      afterBet(match, asker);
      return;
    }
    if (action !== 'accept' && action !== 'deny') throw new Error('Accept or deny the side show');
    const ask = match.sideshow;
    const asker = match.players[ask.asker];
    match.sideshow = null;
    if (action === 'deny') {
      note(match, `${who} denied the side show`);
      afterBet(match, ask.asker);
      return;
    }
    const cmp = muflisBetter(match, asker.hand, player.hand);
    if (cmp > 0) {
      player.packed = true;
      note(match, `${who} lost the side show`);
    } else if (cmp < 0) {
      asker.packed = true;
      note(match, `${asker.seat === 0 ? 'You' : asker.name} lost the side show`);
    } else {
      note(match, 'Side show was a tie');
    }
    afterBet(match, ask.asker);
    return;
  }
  if (action === 'see') {
    if (player.seen) throw new Error('Cards already seen');
    player.seen = true;
    match.turnDeadline = player.seat === 0 ? Date.now() + TURN_MS : null;
    note(match, `${who} saw the cards`);
    return;
  }
  if (action === 'pack') {
    player.packed = true;
    note(match, `${who} packed`);
    afterBet(match, player.seat);
    return;
  }
  if (action === 'show') {
    if (!player.seen) throw new Error('See the cards first');
    if (activePlayers(match).length !== 2) throw new Error('Show is only when two players remain');
    pay(match, player, stakeFor(match, player));
    note(match, `${who} asked for show`);
    finish(match);
    return;
  }
  if (action === 'sideshow') {
    if (!player.seen) throw new Error('See the cards first');
    if (activePlayers(match).length < 3) throw new Error('Show when two players remain');
    const prev = previousLive(match, player.seat);
    if (!prev?.seen) throw new Error('The player before you is still blind');
    pay(match, player, stakeFor(match, player));
    match.sideshow = { asker: player.seat, target: prev.seat };
    match.turn = prev.seat;
    match.turnDeadline = prev.seat === 0 ? Date.now() + TURN_MS : null;
    note(match, `${who} asked ${prev.seat === 0 ? 'you' : prev.name} for a side show`);
    return;
  }
  if (action === 'blind') {
    if (player.seen) throw new Error('Play chaal after seeing');
    const amount = stakeFor(match, player);
    pay(match, player, amount);
    note(match, amount ? `${who} blind ₹${amount}` : `${who} played blind`);
    afterBet(match, player.seat);
    return;
  }
  if (action === 'chaal') {
    if (!player.seen) throw new Error('See the cards first');
    const amount = stakeFor(match, player);
    pay(match, player, amount);
    note(match, amount ? `${who} chaal ₹${amount}` : `${who} played chaal`);
    afterBet(match, player.seat);
    return;
  }
  throw new Error('That move is not open');
}

function perform(match, seat, action, cardId) {
  if (match.phase === 'finished') throw new Error('Hand is over');
  const player = match.players[seat];
  if (!player || player.packed) throw new Error('You are out');
  if (match.phase === 'shop') return shopAct(match, player, action, cardId);
  if (match.phase === 'bet') return betAct(match, player, action);
  throw new Error('Wait for the deal');
}

function bestDiscard(hand) {
  let best = null;
  let drop = hand[0];
  hand.forEach((card) => {
    const rest = hand.filter((item) => item.id !== card.id);
    const key = countKey(rest);
    if (!best || cmpKey(key, best) < 0) {
      best = key;
      drop = card;
    }
  });
  return drop;
}

function wantsToStay(match, cards) {
  if (match.variant === 'classic') {
    const key = classicKey(cards);
    return key[0] === 1 && key[1] <= 13;
  }
  if (match.variant === 'lowest-card') return cards[0].value <= 10;
  if (match.variant === 'lowest-count' || match.variant === 'shop-easy' || match.variant === 'shop-normal') {
    return cards.reduce((total, card) => total + card.points, 0) <= 20;
  }
  return scoreHand(match.variant, cards)[0] >= 2;
}

function botPlay(match, seat) {
  const player = match.players[seat];
  if (match.phase === 'shop') {
    if (match.shop === 'easy') {
      perform(match, seat, 'discard', bestDiscard(player.hand).id);
      return;
    }
    const worst = [...player.hand].sort((a, b) => b.points - a.points || b.value - a.value)[0];
    if (worst.points >= 8) perform(match, seat, 'shop', worst.id);
    else perform(match, seat, 'skip');
    return;
  }
  if (match.sideshow && match.sideshow.target === seat) {
    const asker = match.players[match.sideshow.asker];
    const ahead = muflisBetter(match, player.hand, asker.hand) > 0;
    perform(match, seat, ahead || Math.random() < 0.3 ? 'accept' : 'deny');
    return;
  }
  const live = activePlayers(match).length;
  if (!player.seen) {
    const roll = Math.random();
    if (roll < 0.74) {
      perform(match, seat, 'see');
      return;
    }
    if (roll < 0.84) {
      perform(match, seat, 'pack');
      return;
    }
    perform(match, seat, 'blind');
    return;
  }
  if (!wantsToStay(match, player.hand)) {
    perform(match, seat, 'pack');
    return;
  }
  const prev = previousLive(match, seat);
  if (live === 2 && Math.random() < 0.5) {
    perform(match, seat, 'show');
    return;
  }
  if (live > 2 && prev?.seen && Math.random() < 0.3) {
    perform(match, seat, 'sideshow');
    return;
  }
  perform(match, seat, 'chaal');
}

export function createMatch({ id, variant, boot, players, youName, youAvatar, opponentNames, opponentAvatars }) {
  const info = variantInfo(variant);
  if (!info) throw new Error('Choose a Mufliss variation');
  const count = Number(players);
  if (!PLAYER_OPTIONS.includes(count)) throw new Error('Choose 2 to 6 players');
  const stake = round2(boot);
  if (!BOOT_OPTIONS.includes(stake)) throw new Error('Choose a boot');
  const playBoot = stake > 0 ? stake : 10;
  const deck = makeDeck();
  const seats = [];
  for (let seat = 0; seat < count; seat += 1) {
    const hand = [];
    for (let i = 0; i < info.cards; i += 1) hand.push(deck.pop());
    seats.push({
      seat,
      name: seat === 0 ? (youName || 'You') : opponentNames[seat - 1],
      avatarUrl: seat === 0 ? (youAvatar || null) : (opponentAvatars[seat - 1] || null),
      hand,
      seen: false,
      packed: false,
      shopDone: false,
      paid: stake,
    });
  }
  return {
    id,
    variant,
    variantName: info.name,
    shop: info.shop,
    dealCount: info.cards,
    boot: stake,
    playBoot,
    pot: round2(playBoot * count),
    potLimit: round2(playBoot * 48),
    chaal: round2(playBoot * 2),
    sideshow: null,
    dealer: crypto.randomInt(count),
    players: seats,
    deck,
    discard: [],
    turn: null,
    phase: 'shuffle',
    betRounds: 0,
    roundAnchor: null,
    charge: 0,
    bank: 0,
    settled: false,
    result: null,
    turnDeadline: null,
    log: ['Shuffling the deck'],
  };
}

export function ready(match) {
  if (match.phase !== 'shuffle') return;
  if (match.shop) {
    match.phase = 'shop';
    match.turn = nextActive(match, match.dealer);
    openShopTurn(match);
    note(match, match.shop === 'easy' ? 'Draw one, throw one' : 'Change a card, or skip');
    return;
  }
  beginBet(match);
}

export function playerAct(match, action, cardId) {
  perform(match, 0, action, cardId ? String(cardId) : '');
}

export function stepBot(match) {
  if (match.phase !== 'shop' && match.phase !== 'bet') return false;
  if (match.turn == null || match.turn === 0) return false;
  botPlay(match, match.turn);
  return true;
}

export function timeoutSeat(match) {
  if (match.turn !== 0) throw new Error('Not your turn');
  if (match.sideshow && match.sideshow.target === 0) {
    perform(match, 0, 'deny');
    return;
  }
  if (match.phase === 'shop' && match.shop === 'easy') {
    perform(match, 0, 'discard', bestDiscard(match.players[0].hand).id);
    return;
  }
  if (match.phase === 'shop') {
    perform(match, 0, 'skip');
    return;
  }
  perform(match, 0, 'pack');
}

export function leave(match) {
  if (match.phase === 'finished') return;
  match.players[0].packed = true;
  const live = activePlayers(match);
  match.turn = null;
  if (!live.length) {
    match.phase = 'finished';
    match.turnDeadline = null;
    match.result = {
      winnerSeats: [],
      youWon: false,
      split: false,
      payout: 0,
      staked: match.players[0].paid,
      reason: 'left',
      rows: match.players.map((player) => ({
        seat: player.seat,
        name: player.name,
        isYou: player.seat === 0,
        packed: true,
        winner: false,
        label: 'Left',
        hand: player.seat === 0 ? player.hand.map(face) : [],
      })),
    };
    note(match, 'You left the table');
    return;
  }
  finish(match);
}

function promptFor(match, you) {
  if (match.phase === 'shuffle') return 'Dealing…';
  if (match.phase === 'finished') {
    if (match.result?.split && match.result.youWon) return 'Pot split';
    if (match.result?.youWon) return 'You won the pot';
    return 'Hand over';
  }
  if (match.sideshow && match.yourTurn && match.sideshow.target === 0) {
    const asker = match.players[match.sideshow.asker];
    return `${asker?.name || 'Player'} asked for a side show`;
  }
  if (match.sideshow) {
    const target = match.players[match.sideshow.target];
    return `${target?.seat === 0 ? 'You are' : `${target?.name || 'Player'} is`} answering the side show`;
  }
  if (!match.yourTurn) {
    const actor = match.players[match.turn];
    return actor ? `${actor.name} is playing` : 'Wait';
  }
  if (match.phase === 'shop' && match.shop === 'easy') return 'Throw 1 card to keep the lowest total';
  if (match.phase === 'shop') return match.boot > 0 ? `Swap one card (₹${match.boot}) or skip` : 'Swap one card or skip';
  if (!you?.seen) return 'Play blind, see your cards, or pack';
  if (activePlayers(match).length === 2) return 'Chaal, show, or pack';
  return 'Chaal, side show, or pack';
}

export function publicState(match) {
  const you = match.players[0];
  const showdown = match.phase === 'finished' && match.result?.reason === 'show';
  const yourCardsOpen = Boolean(you?.seen) || match.phase === 'shop' || match.phase === 'finished';
  const live = activePlayers(match).length;
  const yourTurn = match.turn === 0 && match.phase !== 'finished' && match.phase !== 'shuffle';
  const answering = Boolean(match.sideshow && yourTurn && match.sideshow.target === 0);
  const acting = yourTurn && !answering && !you?.packed;
  const prev = acting ? previousLive(match, 0) : null;
  return {
    id: match.id,
    variant: match.variant,
    variantName: match.variantName,
    shop: match.shop,
    phase: match.phase,
    boot: match.boot,
    pot: match.pot,
    chaal: match.chaal,
    blind: round2((match.chaal || 0) / 2),
    potLimit: match.potLimit,
    yourTurn,
    turn: match.turn,
    turnLeftMs: match.turn === 0 && match.turnDeadline ? Math.max(0, match.turnDeadline - Date.now()) : null,
    seen: Boolean(you?.seen),
    canSee: acting && match.phase === 'bet' && !you?.seen,
    canBlind: acting && match.phase === 'bet' && !you?.seen,
    canChaal: acting && match.phase === 'bet' && Boolean(you?.seen),
    canPack: match.phase === 'bet' && yourTurn && !you?.packed && !answering,
    canShow: acting && match.phase === 'bet' && Boolean(you?.seen) && live === 2,
    canSideshow: acting && match.phase === 'bet' && Boolean(you?.seen) && live > 2 && Boolean(prev?.seen),
    canAccept: answering,
    canDeny: answering,
    canDiscard: match.phase === 'shop' && match.shop === 'easy' && match.turn === 0,
    canShop: match.phase === 'shop' && match.shop === 'normal' && match.turn === 0,
    canSkip: match.phase === 'shop' && match.shop === 'normal' && match.turn === 0,
    yourLabel: yourCardsOpen && you?.hand?.length ? handLabel(match.variant, you.hand) : '',
    lowWins: lowerWins(match.variant),
    prompt: promptFor({ ...match, yourTurn: match.turn === 0 && match.phase !== 'finished' && match.phase !== 'shuffle' }, you),
    log: match.log.slice(-8),
    result: match.result,
    players: match.players.map((player) => {
      const reveal = player.seat === 0
        ? yourCardsOpen
        : (showdown && !player.packed) || (match.phase === 'finished' && player.seat === 0);
      const opponentReveal = player.seat !== 0 && showdown && !player.packed;
      const open = player.seat === 0 ? reveal : opponentReveal;
      return {
        seat: player.seat,
        name: player.name,
        avatarUrl: player.avatarUrl,
        isYou: player.seat === 0,
        isDealer: match.dealer === player.seat,
        seen: player.seen,
        packed: player.packed,
        isTurn: match.turn === player.seat,
        cards: player.hand.length,
        hand: open ? player.hand.map(face) : hiddenCards(player.hand),
        label: match.phase === 'finished'
          ? (match.result?.rows?.find((row) => row.seat === player.seat)?.label || '')
          : '',
      };
    }),
  };
}
