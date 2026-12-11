import crypto from 'crypto';

const SUITS = ['S', 'H', 'D', 'C'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const VALUE = { 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, J: 11, Q: 12, K: 13, A: 14 };
const SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };
const HANDS = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];

export const PLAYER_OPTIONS = [2, 3, 4, 5, 6];
export const BUY_OPTIONS = [0, 10, 25, 50, 100, 250, 500];
export const TURN_MS = 20000;
export const COMMISSION_RATE = 5;

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function shuffle(cards) {
  const deck = cards.slice();
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function freshDeck() {
  const cards = [];
  SUITS.forEach((suit) => {
    RANKS.forEach((rank) => {
      cards.push({
        id: `${suit}${rank}`,
        suit,
        rank,
        value: VALUE[rank],
        red: suit === 'H' || suit === 'D',
        symbol: SYMBOL[suit],
        label: rank,
      });
    });
  });
  return shuffle(cards);
}

function presentCard(card) {
  if (!card) return null;
  return {
    id: card.id,
    suit: card.suit,
    rank: card.rank,
    red: card.red,
    symbol: card.symbol,
    label: card.label,
  };
}

function rankFive(cards) {
  const values = cards.map((card) => card.value).sort((a, b) => b - a);
  const flush = cards.every((card) => card.suit === cards[0].suit);
  const unique = [...new Set(values)];
  let straight = 0;
  if (unique.length === 5 && unique[0] - unique[4] === 4) straight = unique[0];
  if (unique.join(',') === '14,5,4,3,2') straight = 5;
  const counts = new Map();
  values.forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
  const groups = [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || b.value - a.value);
  const kickers = groups.filter((group) => group.count === 1).map((group) => group.value);
  if (flush && straight) return [8, straight];
  if (groups[0].count === 4) return [7, groups[0].value, groups[1].value];
  if (groups[0].count === 3 && groups[1].count === 2) return [6, groups[0].value, groups[1].value];
  if (flush) return [5, ...values];
  if (straight) return [4, straight];
  if (groups[0].count === 3) return [3, groups[0].value, ...kickers];
  if (groups[0].count === 2 && groups[1]?.count === 2) return [2, groups[0].value, groups[1].value, kickers[0]];
  if (groups[0].count === 2) return [1, groups[0].value, ...kickers];
  return [0, ...values];
}

export function compareScores(left, right) {
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (left[index] || 0) - (right[index] || 0);
    if (diff) return diff;
  }
  return 0;
}

export function bestHand(cards) {
  if (!cards?.length) return [0];
  if (cards.length <= 5) return { score: rankFive(cards), name: HANDS[rankFive(cards)[0]] };
  let best = null;
  for (let a = 0; a < cards.length; a += 1) {
    for (let b = a + 1; b < cards.length; b += 1) {
      for (let c = b + 1; c < cards.length; c += 1) {
        for (let d = c + 1; d < cards.length; d += 1) {
          for (let e = d + 1; e < cards.length; e += 1) {
            const score = rankFive([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (!best || compareScores(score, best) > 0) best = score;
          }
        }
      }
    }
  }
  return { score: best, name: HANDS[best[0]] };
}

function streetMax(match) {
  return match.players.reduce((max, player) => Math.max(max, player.streetBet), 0);
}

function totalCommitted(match) {
  return round2(match.players.reduce((sum, player) => sum + player.committed, 0));
}

function livePlayers(match) {
  return match.players.filter((player) => !player.folded);
}

function actors(match) {
  return match.players.filter((player) => !player.folded && !player.allIn);
}

function bettingDone(match) {
  const pending = actors(match);
  if (!pending.length) return true;
  const maxBet = streetMax(match);
  return pending.every((player) => player.acted && player.streetBet === maxBet);
}

function nextActor(match, from) {
  const maxBet = streetMax(match);
  const count = match.players.length;
  for (let step = 1; step <= count; step += 1) {
    const seat = (from + step) % count;
    const player = match.players[seat];
    if (player.folded || player.allIn) continue;
    if (player.acted && player.streetBet === maxBet) continue;
    return seat;
  }
  return null;
}

function putChips(player, amount) {
  const pay = round2(Math.min(player.stack, amount));
  player.stack = round2(player.stack - pay);
  player.streetBet = round2(player.streetBet + pay);
  player.committed = round2(player.committed + pay);
  if (player.stack <= 0) player.allIn = true;
  return pay;
}

function pushLog(match, line) {
  match.log.push(line);
  if (match.log.length > 16) match.log.splice(0, match.log.length - 16);
}

function returnUncalled(match) {
  const ranked = match.players.map((player) => player.committed).sort((a, b) => b - a);
  const top = ranked[0] || 0;
  const next = ranked[1] || 0;
  if (top <= next) return;
  const player = match.players.find((item) => item.committed === top);
  const back = round2(top - next);
  player.committed = round2(player.committed - back);
  player.stack = round2(player.stack + back);
}

function finishMatch(match, winnerSeats) {
  const start = round2(match.players.reduce((sum, player) => sum + player.startStack, 0));
  const end = round2(match.players.reduce((sum, player) => sum + player.stack, 0));
  const drift = round2(start - end);
  if (drift && winnerSeats.length) {
    const winner = match.players[winnerSeats[0]];
    winner.stack = round2(winner.stack + drift);
  }
  match.players.forEach((player) => { player.committed = 0; });
  const you = match.players[0];
  const shown = match.players.filter((player) => !player.folded && match.board.length >= 5);
  match.phase = 'finished';
  match.turn = null;
  match.turnDeadline = null;
  match.result = {
    youWon: you.stack > you.startStack,
    split: you.stack === you.startStack && !you.folded,
    endStack: you.stack,
    startStack: you.startStack,
    profit: round2(Math.max(0, you.stack - you.startStack)),
    pot: round2(match.players.reduce((sum, player) => sum + Math.max(0, player.startStack - player.stack), 0)),
    winnerSeats,
    rows: match.players.map((player) => ({
      seat: player.seat,
      name: player.name,
      folded: player.folded,
      stack: player.stack,
      change: round2(player.stack - player.startStack),
      hand: shown.some((item) => item.seat === player.seat) ? bestHand(player.hole.concat(match.board)).name : '',
    })),
  };
  const names = winnerSeats.map((seat) => match.players[seat].name);
  pushLog(match, names.length ? `${names.join(' & ')} won the pot` : 'Hand closed');
}

function award(match) {
  returnUncalled(match);
  const live = livePlayers(match);
  if (live.length <= 1) {
    const winner = live[0];
    if (winner) {
      const total = totalCommitted(match);
      winner.stack = round2(winner.stack + total);
      match.players.forEach((player) => { player.committed = 0; });
      finishMatch(match, [winner.seat]);
    } else finishMatch(match, []);
    return;
  }
  const scored = live.map((player) => ({
    player,
    score: bestHand(player.hole.concat(match.board)).score,
  }));
  const levels = [...new Set(match.players.map((player) => player.committed))].filter((value) => value > 0).sort((a, b) => a - b);
  let previous = 0;
  const wonSeats = new Set();
  levels.forEach((level) => {
    const layer = round2(level - previous);
    const involved = match.players.filter((player) => player.committed + 0.001 >= level);
    const amount = round2(layer * involved.length);
    const paid = involved.filter((player) => !player.folded);
    const eligible = paid.length ? paid : live;
    if (amount > 0 && eligible.length) {
      let best = null;
      const winners = [];
      eligible.forEach((player) => {
        const score = scored.find((item) => item.player === player).score;
        const diff = best ? compareScores(score, best) : 1;
        if (diff > 0) {
          best = score;
          winners.splice(0, winners.length, player);
        } else if (diff === 0) winners.push(player);
      });
      let given = 0;
      winners.forEach((player, index) => {
        const share = index === winners.length - 1 ? round2(amount - given) : round2(amount / winners.length);
        given = round2(given + share);
        player.stack = round2(player.stack + share);
        wonSeats.add(player.seat);
      });
    }
    previous = level;
  });
  match.players.forEach((player) => { player.committed = 0; });
  finishMatch(match, [...wonSeats]);
}

function dealBoard(match, count) {
  for (let index = 0; index < count; index += 1) match.board.push(match.deck.pop());
}

function openTurn(match, seat) {
  match.phase = 'bet';
  match.turn = seat;
  match.turnDeadline = seat === 0 ? Date.now() + TURN_MS : null;
}

function runOut(match) {
  while (match.board.length < 5) dealBoard(match, 1);
  match.street = 'river';
  award(match);
}

function finishStreet(match) {
  match.players.forEach((player) => {
    player.streetBet = 0;
    player.acted = false;
  });
  match.minRaise = match.bb;
  if (match.board.length >= 5) {
    award(match);
    return;
  }
  dealBoard(match, match.board.length === 0 ? 3 : 1);
  match.street = { 3: 'flop', 4: 'turn', 5: 'river' }[match.board.length];
  pushLog(match, match.street === 'flop' ? 'Flop' : match.street === 'turn' ? 'Turn' : 'River');
  if (!actors(match).length) {
    runOut(match);
    return;
  }
  const seat = nextActor(match, match.button);
  if (seat == null) runOut(match);
  else openTurn(match, seat);
}

function advance(match) {
  if (livePlayers(match).length <= 1) {
    award(match);
    return;
  }
  if (!bettingDone(match)) {
    const seat = nextActor(match, match.turn);
    if (seat == null) finishStreet(match);
    else openTurn(match, seat);
    return;
  }
  finishStreet(match);
}

function blindsFor(buyIn) {
  const stack = buyIn > 0 ? buyIn : 100;
  const bb = buyIn > 0 ? Math.max(2, Math.round(stack / 20)) : 5;
  const sb = Math.max(1, Math.floor(bb / 2));
  return { stack, sb, bb };
}

export function createMatch({ id, buyIn, players, youName, youAvatar, opponentNames, opponentAvatars }) {
  const count = PLAYER_OPTIONS.includes(players) ? players : 2;
  const stake = BUY_OPTIONS.includes(buyIn) ? buyIn : 0;
  const { stack, sb, bb } = blindsFor(stake);
  const deck = freshDeck();
  const button = crypto.randomInt(0, count);
  const small = count === 2 ? button : (button + 1) % count;
  const big = count === 2 ? (button + 1) % count : (button + 2) % count;
  const seats = Array.from({ length: count }, (_, seat) => ({
    seat,
    name: seat === 0 ? (youName || 'You') : opponentNames[seat - 1],
    avatarUrl: seat === 0 ? (youAvatar || null) : (opponentAvatars?.[seat - 1] || null),
    hole: [deck.pop(), deck.pop()],
    stack,
    startStack: stack,
    streetBet: 0,
    committed: 0,
    folded: false,
    allIn: false,
    acted: false,
  }));
  const match = {
    id,
    buyIn: stake,
    sb,
    bb,
    button,
    small,
    big,
    players: seats,
    board: [],
    deck,
    street: 'preflop',
    phase: 'bet',
    turn: null,
    turnDeadline: null,
    minRaise: bb,
    pot: 0,
    log: [],
    result: null,
    settled: stake <= 0,
  };
  putChips(seats[small], sb);
  putChips(seats[big], bb);
  const first = count === 2 ? small : (big + 1) % count;
  const actor = seats[first].folded || seats[first].allIn ? nextActor(match, first) : first;
  pushLog(match, `Blinds ${sb} / ${bb}`);
  if (actor == null || livePlayers(match).length <= 1) award(match);
  else openTurn(match, actor);
  return match;
}

export function playerAct(match, seat, action, amount) {
  if (match.phase !== 'bet' || match.turn !== seat) throw new Error('Wait for your turn');
  const player = match.players[seat];
  if (!player || player.folded || player.allIn) throw new Error('You cannot act');
  const maxBet = streetMax(match);
  const toCall = round2(maxBet - player.streetBet);
  if (action === 'fold') {
    player.folded = true;
    player.acted = true;
    pushLog(match, `${player.name} folded`);
  } else if (action === 'check') {
    if (toCall > 0) throw new Error('You must call, raise, or fold');
    player.acted = true;
    pushLog(match, `${player.name} checked`);
  } else if (action === 'call') {
    if (toCall <= 0) throw new Error('Nothing to call');
    putChips(player, toCall);
    player.acted = true;
    pushLog(match, `${player.name} called`);
  } else if (action === 'raise' || action === 'allin') {
    const minTotal = round2(maxBet + match.minRaise);
    const stackTotal = round2(player.streetBet + player.stack);
    let target = action === 'allin' ? stackTotal : minTotal;
    if (action === 'raise' && amount != null && amount !== '') {
      const asked = round2(Number(amount));
      if (Number.isFinite(asked)) target = round2(Math.min(stackTotal, Math.max(minTotal, asked)));
    }
    const need = round2(target - player.streetBet);
    if (need <= toCall && action === 'raise') throw new Error('That raise is too small');
    if (player.stack <= 0) throw new Error('No chips left');
    const before = maxBet;
    putChips(player, action === 'allin' ? player.stack : need);
    const raiseSize = round2(streetMax(match) - before);
    if (raiseSize >= match.minRaise) {
      match.minRaise = raiseSize;
      match.players.forEach((other) => {
        if (other.seat !== seat && !other.folded && !other.allIn) other.acted = false;
      });
    }
    player.acted = true;
    pushLog(match, action === 'allin' || player.allIn ? `${player.name} all in` : `${player.name} raised`);
  } else throw new Error('Unknown action');
  advance(match);
  return match;
}

function holeStrength(hole, board) {
  if (board.length >= 3) return bestHand(hole.concat(board)).score[0];
  const [high, low] = hole.map((card) => card.value).sort((a, b) => b - a);
  const suited = hole[0].suit === hole[1].suit;
  if (high === low && high >= 10) return 5;
  if (high === low) return 3;
  if (high === 14 && low >= 10) return 3;
  if (suited && high - low === 1) return 2;
  if (high >= 12 && low >= 10) return 2;
  if (suited && high >= 11) return 1;
  return 0;
}

function chooseBot(match, seat) {
  const player = match.players[seat];
  const toCall = round2(streetMax(match) - player.streetBet);
  const strength = holeStrength(player.hole, match.board);
  const minTotal = round2(streetMax(match) + match.minRaise);
  const canRaise = player.stack > toCall && round2(player.streetBet + player.stack) >= minTotal;
  if (toCall <= 0) {
    if (strength >= 4 && canRaise && player.streetBet <= match.bb) return 'raise';
    return 'check';
  }
  if (strength === 0 && toCall > match.bb) return 'fold';
  if (strength <= 1 && toCall > match.bb * 4) return 'fold';
  if (strength >= 5 && canRaise) return 'raise';
  return player.stack <= toCall ? 'allin' : 'call';
}

export function stepBot(match) {
  if (match.phase !== 'bet' || match.turn == null || match.turn === 0) return false;
  const seat = match.turn;
  const choice = chooseBot(match, seat);
  try {
    playerAct(match, seat, choice);
  } catch {
    const toCall = round2(streetMax(match) - match.players[seat].streetBet);
    playerAct(match, seat, toCall > 0 ? (match.players[seat].stack <= toCall ? 'allin' : 'call') : 'check');
  }
  return true;
}

export function timeoutSeat(match) {
  if (match.phase !== 'bet' || match.turn !== 0) return match;
  const toCall = round2(streetMax(match) - match.players[0].streetBet);
  playerAct(match, 0, toCall > 0 ? 'fold' : 'check');
  return match;
}

export function leave(match) {
  if (match.phase === 'finished') return match;
  const you = match.players[0];
  if (!you.folded && !you.allIn) {
    you.folded = true;
    you.acted = true;
    pushLog(match, `${you.name} left the table`);
    if (match.phase === 'bet' && match.turn === 0) advance(match);
    else if (livePlayers(match).length <= 1) award(match);
  }
  let guard = 0;
  while (match.phase !== 'finished' && guard < 240) {
    guard += 1;
    if (match.phase !== 'bet') break;
    if (match.turn != null && match.turn !== 0) {
      if (!stepBot(match)) advance(match);
    } else advance(match);
  }
  return match;
}

export function publicState(match) {
  const you = match.players[0];
  const maxBet = streetMax(match);
  const callAmount = you ? round2(Math.max(0, maxBet - you.streetBet)) : 0;
  const minTotal = round2(maxBet + match.minRaise);
  const yourTurn = match.phase === 'bet' && match.turn === 0 && !you.folded && !you.allIn;
  const reveal = match.phase === 'finished';
  const yours = you && match.board.length >= 3 && !you.folded ? bestHand(you.hole.concat(match.board)) : null;
  return {
    id: match.id,
    phase: match.phase,
    street: match.street,
    buyIn: match.buyIn,
    sb: match.sb,
    bb: match.bb,
    pot: totalCommitted(match) || match.result?.pot || 0,
    board: match.board.map(presentCard),
    yourHole: you.hole.map(presentCard),
    yourStack: you.stack,
    yourBet: you.streetBet,
    callAmount,
    minRaiseTo: minTotal,
    canCheck: yourTurn && callAmount <= 0,
    canCall: yourTurn && callAmount > 0 && you.stack > 0,
    canRaise: yourTurn && you.stack > callAmount && round2(you.streetBet + you.stack) >= minTotal,
    canAllIn: yourTurn && you.stack > 0 && (you.stack <= callAmount || round2(you.streetBet + you.stack) > maxBet),
    yourTurn,
    turn: match.turn,
    turnLeftMs: match.turnDeadline ? Math.max(0, match.turnDeadline - Date.now()) : null,
    handLabel: yours?.name || '',
    button: match.button,
    players: match.players.map((player) => ({
      seat: player.seat,
      name: player.name,
      avatarUrl: player.avatarUrl || null,
      isYou: player.seat === 0,
      isTurn: match.turn === player.seat,
      isButton: match.button === player.seat,
      isSmall: match.small === player.seat,
      isBig: match.big === player.seat,
      stack: player.stack,
      bet: player.streetBet,
      folded: player.folded,
      allIn: player.allIn,
      hole: player.seat === 0 || (reveal && !player.folded) ? player.hole.map(presentCard) : null,
    })),
    result: match.result,
    log: match.log.slice(-8),
  };
}
