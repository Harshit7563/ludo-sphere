import pool from '../db/pool.js';
import { MAX_STAKE, MIN_STAKE, QUICK_STAKES, multiplierAt, publicRound } from './engine.js';
import { getLive } from './live.js';

function roundMoney(n) {
  return Math.round(Number(n) * 100) / 100;
}

function deductStake(balance, bonusBalance, amount) {
  const bal = parseFloat(balance) || 0;
  const bonus = parseFloat(bonusBalance) || 0;
  const fromBalance = Math.min(bal, amount);
  const fromBonus = amount - fromBalance;
  return {
    newBalance: roundMoney(bal - fromBalance),
    newBonus: roundMoney(bonus - fromBonus),
  };
}

function presentBet(row) {
  if (!row) return null;
  return {
    id: row.id,
    slot: Number(row.slot),
    amount: Number(row.amount),
    autoCashout: row.auto_cashout == null ? null : Number(row.auto_cashout),
    cashedAt: row.cashed_at == null ? null : Number(row.cashed_at),
    payout: Number(row.payout || 0),
    won: row.won,
    roundId: Number(row.round_id),
    username: row.username || null,
    avatarUrl: row.avatar_url || null,
  };
}

const BET_SELECT = `
  SELECT b.id, b.user_id, b.round_id, b.slot, b.amount, b.auto_cashout, b.cashed_at,
         b.payout, b.won, u.username, u.avatar_url
  FROM aviator_bets b
  JOIN users u ON u.id = b.user_id
`;

export async function listHistory(limit = 25) {
  const result = await pool.query(
    `SELECT crash_point FROM aviator_rounds
     WHERE crashed_at IS NOT NULL
     ORDER BY round_id DESC
     LIMIT $1`,
    [limit]
  );
  return result.rows.map((row) => Number(row.crash_point));
}

export async function nextRoundId() {
  const result = await pool.query('SELECT COALESCE(MAX(round_id), 0) AS n FROM aviator_rounds');
  return Number(result.rows[0].n) + 1;
}

export async function ensureRound(roundId, crashPoint) {
  await pool.query(
    `INSERT INTO aviator_rounds (round_id, crash_point) VALUES ($1, $2)
     ON CONFLICT (round_id) DO NOTHING`,
    [roundId, crashPoint]
  );
}

export async function markCrashed(roundId) {
  await pool.query(
    'UPDATE aviator_rounds SET crashed_at = NOW() WHERE round_id = $1 AND crashed_at IS NULL',
    [roundId]
  );
}

export async function settleAbandoned() {
  const open = await pool.query(
    'SELECT round_id FROM aviator_rounds WHERE crashed_at IS NULL ORDER BY round_id'
  );
  for (const row of open.rows) {
    await pool.query(
      'UPDATE aviator_bets SET won = false, payout = 0 WHERE round_id = $1 AND won IS NULL',
      [row.round_id]
    );
    await markCrashed(row.round_id);
  }
}

async function walletOf(userId) {
  const wallet = await pool.query(
    'SELECT balance, bonus_balance FROM wallets WHERE user_id = $1',
    [userId]
  );
  const balance = parseFloat(wallet.rows[0]?.balance ?? 0);
  const bonusBalance = parseFloat(wallet.rows[0]?.bonus_balance ?? 0);
  return { balance, bonusBalance, playableBalance: roundMoney(balance + bonusBalance) };
}

async function betsForRound(roundId) {
  if (!roundId) return [];
  const result = await pool.query(
    `${BET_SELECT} WHERE b.round_id = $1 ORDER BY b.created_at ASC`,
    [roundId]
  );
  return result.rows.map(presentBet);
}

export async function getGameState(userId) {
  const live = getLive();
  const now = Date.now();
  const round = publicRound(live, now);
  const history = await listHistory();
  const wallet = await walletOf(userId);
  const roundBets = await betsForRound(live?.roundId);
  const previousId = live ? live.roundId - 1 : null;
  const previousBets = await betsForRound(previousId);
  const topResult = await pool.query(
    `${BET_SELECT} WHERE b.won = true ORDER BY b.payout DESC LIMIT 10`
  );
  const mine = await pool.query(
    `${BET_SELECT} WHERE b.user_id = $1 AND b.round_id = $2 ORDER BY b.slot`,
    [userId, live?.roundId || 0]
  );
  const cashed = roundBets.filter((bet) => bet.won);
  const totalWin = roundMoney(cashed.reduce((sum, bet) => sum + bet.payout, 0));
  return {
    minStake: MIN_STAKE,
    maxStake: MAX_STAKE,
    quick: QUICK_STAKES,
    balance: wallet.balance,
    bonusBalance: wallet.bonusBalance,
    playableBalance: wallet.playableBalance,
    round,
    history,
    myBets: mine.rows.map(presentBet),
    roundBets,
    previousBets,
    top: topResult.rows.map(presentBet),
    bettorCount: new Set(roundBets.map((bet) => bet.username)).size,
    betCount: roundBets.length,
    cashedCount: cashed.length,
    totalWin,
  };
}

function assertStake(amount) {
  const stake = roundMoney(amount);
  if (!Number.isFinite(stake) || stake < MIN_STAKE || stake > MAX_STAKE) {
    const err = new Error(`Bet from ₹${MIN_STAKE} to ₹${MAX_STAKE}`);
    err.status = 400;
    throw err;
  }
  return stake;
}

export async function placeBet(userId, { slot, amount, autoCashout }) {
  const live = getLive();
  if (!live || live.phase !== 'betting') {
    const err = new Error('Betting is closed');
    err.status = 400;
    throw err;
  }
  const betSlot = Number(slot);
  if (betSlot !== 0 && betSlot !== 1) {
    const err = new Error('Pick a bet panel');
    err.status = 400;
    throw err;
  }
  const stake = assertStake(amount);
  let auto = null;
  if (autoCashout != null && autoCashout !== '') {
    auto = roundMoney(autoCashout);
    if (auto < 1.1 || auto > 1000) {
      const err = new Error('Auto cash out must be between 1.10x and 1000x');
      err.status = 400;
      throw err;
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query(
      'SELECT id, won FROM aviator_bets WHERE user_id = $1 AND round_id = $2 AND slot = $3 FOR UPDATE',
      [userId, live.roundId, betSlot]
    );
    if (existing.rows[0]) {
      const err = new Error('Bet already placed on this panel');
      err.status = 400;
      throw err;
    }
    const walletRow = await client.query(
      'SELECT balance, bonus_balance FROM wallets WHERE user_id = $1 FOR UPDATE',
      [userId]
    );
    if (!walletRow.rows[0]) {
      const err = new Error('Wallet not found');
      err.status = 400;
      throw err;
    }
    const balance = parseFloat(walletRow.rows[0].balance);
    const bonus = parseFloat(walletRow.rows[0].bonus_balance);
    if (balance + bonus < stake) {
      const err = new Error('Insufficient balance');
      err.status = 400;
      throw err;
    }
    const next = deductStake(balance, bonus, stake);
    await client.query(
      'UPDATE wallets SET balance = $1, bonus_balance = $2, total_lost = total_lost + $3 WHERE user_id = $4',
      [next.newBalance, next.newBonus, stake, userId]
    );
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
       VALUES ($1, 'loss', $2, $3, 'Aviator bet', $4)`,
      [userId, stake, next.newBalance, { game: 'aviator', roundId: live.roundId, slot: betSlot }]
    );
    await client.query(
      `INSERT INTO aviator_bets (user_id, round_id, slot, amount, auto_cashout)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, live.roundId, betSlot, stake, auto]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  return getGameState(userId);
}

export async function cancelBet(userId, slot) {
  const live = getLive();
  if (!live || live.phase !== 'betting') {
    const err = new Error('Bet can only be cancelled before takeoff');
    err.status = 400;
    throw err;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query(
      'SELECT * FROM aviator_bets WHERE user_id = $1 AND round_id = $2 AND slot = $3 AND won IS NULL FOR UPDATE',
      [userId, live.roundId, Number(slot)]
    );
    const bet = existing.rows[0];
    if (!bet) {
      const err = new Error('No bet to cancel');
      err.status = 400;
      throw err;
    }
    const walletRow = await client.query(
      'SELECT balance FROM wallets WHERE user_id = $1 FOR UPDATE',
      [userId]
    );
    const balance = roundMoney(parseFloat(walletRow.rows[0].balance) + Number(bet.amount));
    await client.query(
      'UPDATE wallets SET balance = $1, total_lost = GREATEST(total_lost - $2, 0) WHERE user_id = $3',
      [balance, bet.amount, userId]
    );
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
       VALUES ($1, 'refund', $2, $3, 'Aviator bet cancelled', $4)`,
      [userId, bet.amount, balance, { game: 'aviator', roundId: live.roundId, slot: Number(slot) }]
    );
    await client.query('DELETE FROM aviator_bets WHERE id = $1', [bet.id]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  return getGameState(userId);
}

async function payCashout(client, bet, multiplier) {
  const payout = roundMoney(Number(bet.amount) * multiplier);
  const profit = roundMoney(payout - Number(bet.amount));
  const wallet = await client.query(
    'UPDATE wallets SET balance = balance + $1, total_won = total_won + $2 WHERE user_id = $3 RETURNING balance',
    [payout, profit, bet.user_id]
  );
  const balanceAfter = wallet.rows[0].balance;
  await client.query(
    `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
     VALUES ($1, 'win', $2, $3, 'Aviator cash out', $4)`,
    [bet.user_id, payout, balanceAfter, {
      game: 'aviator',
      roundId: Number(bet.round_id),
      slot: Number(bet.slot),
      multiplier,
    }]
  );
  await client.query(
    'UPDATE aviator_bets SET won = true, payout = $1, cashed_at = $2 WHERE id = $3',
    [payout, multiplier, bet.id]
  );
  return payout;
}

export async function cashoutBet(userId, slot) {
  const live = getLive();
  if (!live || live.phase !== 'flying' || !live.flightStartedAt) {
    const err = new Error('Cash out is only available while the plane is flying');
    err.status = 400;
    throw err;
  }
  const multiplier = multiplierAt(Date.now() - live.flightStartedAt);
  if (multiplier >= live.crashPoint) {
    const err = new Error('The plane flew away');
    err.status = 400;
    throw err;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query(
      'SELECT * FROM aviator_bets WHERE user_id = $1 AND round_id = $2 AND slot = $3 AND won IS NULL FOR UPDATE',
      [userId, live.roundId, Number(slot)]
    );
    const bet = existing.rows[0];
    if (!bet) {
      const err = new Error('No open bet on this panel');
      err.status = 400;
      throw err;
    }
    await payCashout(client, bet, multiplier);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  return getGameState(userId);
}

export async function cashoutAutos(roundId, multiplier, crashPoint) {
  const result = await pool.query(
    `SELECT * FROM aviator_bets
     WHERE round_id = $1 AND won IS NULL AND auto_cashout IS NOT NULL
       AND auto_cashout <= $2 AND auto_cashout < $3`,
    [roundId, multiplier, crashPoint]
  );
  if (!result.rows.length) return false;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const bet of result.rows) {
      const locked = await client.query(
        'SELECT * FROM aviator_bets WHERE id = $1 AND won IS NULL FOR UPDATE',
        [bet.id]
      );
      if (!locked.rows[0]) continue;
      await payCashout(client, locked.rows[0], Number(locked.rows[0].auto_cashout));
    }
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Aviator auto cash out failed:', err.message);
    return false;
  } finally {
    client.release();
  }
}

export async function settleLosses(roundId) {
  await pool.query(
    'UPDATE aviator_bets SET won = false, payout = 0 WHERE round_id = $1 AND won IS NULL',
    [roundId]
  );
  await markCrashed(roundId);
}
