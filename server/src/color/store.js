import pool from '../db/pool.js';
import {
  BASE_STAKE,
  MULTIPLIERS,
  COMMISSION_RATE,
  GAME_CODE,
  colorsOf,
  getCurrentRoundState,
  grossMultiplier,
  outcomeForRound,
  payoutFor,
  periodLabel,
  publicRound,
} from './engine.js';

function roundMoney(n) {
  return Math.round(n * 100) / 100;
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
    type: row.bet_type,
    value: row.bet_type === 'number' ? Number(row.bet_value) : row.bet_value,
    amount: Number(row.amount),
    won: row.won,
    payout: Number(row.payout || 0),
    roundId: Number(row.round_id),
  };
}

export async function ensureRecentRounds(currentRoundId) {
  for (let i = 1; i <= 12; i += 1) {
    const roundId = currentRoundId - i;
    if (roundId < 0) continue;
    await pool.query(
      `INSERT INTO color_rounds (round_id, number) VALUES ($1, $2) ON CONFLICT (round_id) DO NOTHING`,
      [roundId, outcomeForRound(roundId)]
    );
  }
}

export async function listHistory(limit = 20) {
  const result = await pool.query(
    `SELECT round_id, number FROM color_rounds ORDER BY round_id DESC LIMIT $1`,
    [limit]
  );
  return result.rows.map((row) => publicRound(Number(row.round_id), Number(row.number)));
}

export async function getGameState(userId) {
  const round = getCurrentRoundState();
  await ensureRecentRounds(round.roundId);
  const [wallet, history, mine, last] = await Promise.all([
    pool.query('SELECT balance, bonus_balance FROM wallets WHERE user_id = $1', [userId]),
    listHistory(),
    pool.query(
      `SELECT bet_type, bet_value, amount, won, payout, round_id
       FROM color_bets WHERE user_id = $1 AND round_id = $2`,
      [userId, round.roundId]
    ),
    pool.query(
      `SELECT bet_type, bet_value, amount, won, payout, round_id
       FROM color_bets WHERE user_id = $1 AND won IS NOT NULL
       ORDER BY round_id DESC LIMIT 1`,
      [userId]
    ),
  ]);
  const balance = parseFloat(wallet.rows[0]?.balance ?? 0);
  const bonusBalance = parseFloat(wallet.rows[0]?.bonus_balance ?? 0);
  return {
    baseStake: BASE_STAKE,
    multipliers: MULTIPLIERS,
    gameCode: GAME_CODE,
    commissionRate: COMMISSION_RATE,
    balance,
    bonusBalance,
    playableBalance: roundMoney(balance + bonusBalance),
    round,
    history,
    myBet: presentBet(mine.rows[0]),
    lastBet: presentBet(last.rows[0]),
  };
}

export function assertPick(type, value, amount) {
  const stake = roundMoney(Number(amount));
  if (!MULTIPLIERS.map((m) => BASE_STAKE * m).includes(stake)) {
    return 'Choose a stake from the multiplier row';
  }
  if (type === 'color' && !['green', 'violet', 'red'].includes(value)) return 'Choose green, violet, or red';
  if (type === 'number' && (!Number.isInteger(Number(value)) || Number(value) < 0 || Number(value) > 9)) {
    return 'Choose a number from 0 to 9';
  }
  if (type === 'size' && !['Big', 'Small'].includes(value)) return 'Choose Big or Small';
  if (!['color', 'number', 'size'].includes(type)) return 'Invalid pick';
  return null;
}

export async function placeBet(userId, { type, value, amount, roundId }) {
  const round = getCurrentRoundState();
  if (!round.betsOpen) {
    const err = new Error('Bets are closed for this round');
    err.status = 400;
    throw err;
  }
  if (roundId != null && Number(roundId) !== round.roundId) {
    const err = new Error('This round has ended');
    err.status = 400;
    throw err;
  }
  const pickError = assertPick(type, type === 'number' ? Number(value) : value, amount);
  if (pickError) {
    const err = new Error(pickError);
    err.status = 400;
    throw err;
  }

  const stake = roundMoney(Number(amount));
  const betValue = type === 'number' ? String(Number(value)) : String(value);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const walletRow = await client.query(
      'SELECT balance, bonus_balance FROM wallets WHERE user_id = $1 FOR UPDATE',
      [userId]
    );
    if (!walletRow.rows[0]) {
      const err = new Error('Wallet not found');
      err.status = 400;
      throw err;
    }

    let balance = parseFloat(walletRow.rows[0].balance);
    let bonus = parseFloat(walletRow.rows[0].bonus_balance);

    const existing = await client.query(
      'SELECT * FROM color_bets WHERE user_id = $1 AND round_id = $2 FOR UPDATE',
      [userId, round.roundId]
    );
    const prev = existing.rows[0];
    if (prev?.won != null) {
      const err = new Error('This round is already settled');
      err.status = 400;
      throw err;
    }
    if (prev && prev.bet_type === type && prev.bet_value === betValue && Number(prev.amount) === stake) {
      await client.query('COMMIT');
      return { myBet: presentBet(prev), balance, bonusBalance: bonus, playableBalance: roundMoney(balance + bonus), round };
    }

    if (prev) {
      balance = roundMoney(balance + Number(prev.amount));
      await client.query(
        'UPDATE wallets SET balance = $1, total_lost = GREATEST(total_lost - $2, 0) WHERE user_id = $3',
        [balance, prev.amount, userId]
      );
      await client.query(
        `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
         VALUES ($1, 'refund', $2, $3, $4, $5)`,
        [userId, prev.amount, balance, 'Color bet changed', { game: 'color', roundId: round.roundId }]
      );
    }

    if (balance + bonus < stake) {
      const err = new Error('Insufficient balance');
      err.status = 400;
      throw err;
    }

    const next = deductStake(balance, bonus, stake);
    balance = next.newBalance;
    bonus = next.newBonus;
    await client.query(
      'UPDATE wallets SET balance = $1, bonus_balance = $2, total_lost = total_lost + $3 WHERE user_id = $4',
      [balance, bonus, stake, userId]
    );
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
       VALUES ($1, 'loss', $2, $3, $4, $5)`,
      [userId, stake, balance, 'Color bet', { game: 'color', type, value: betValue, roundId: round.roundId }]
    );

    let betRow;
    if (prev) {
      betRow = await client.query(
        `UPDATE color_bets
         SET bet_type = $1, bet_value = $2, amount = $3, payout = 0, balance_after = $4, created_at = NOW()
         WHERE id = $5
         RETURNING bet_type, bet_value, amount, won, payout, round_id`,
        [type, betValue, stake, balance, prev.id]
      );
    } else {
      betRow = await client.query(
        `INSERT INTO color_bets (user_id, round_id, bet_type, bet_value, amount, balance_after)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING bet_type, bet_value, amount, won, payout, round_id`,
        [userId, round.roundId, type, betValue, stake, balance]
      );
    }

    await client.query('COMMIT');
    return {
      myBet: presentBet(betRow.rows[0]),
      balance,
      bonusBalance: bonus,
      playableBalance: roundMoney(balance + bonus),
      round,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function settleRound(roundId) {
  const number = outcomeForRound(roundId);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO color_rounds (round_id, number) VALUES ($1, $2) ON CONFLICT (round_id) DO NOTHING`,
      [roundId, number]
    );
    const bets = await client.query(
      'SELECT * FROM color_bets WHERE round_id = $1 AND won IS NULL FOR UPDATE',
      [roundId]
    );
    for (const bet of bets.rows) {
      const multiplier = grossMultiplier(bet.bet_type, bet.bet_type === 'number' ? Number(bet.bet_value) : bet.bet_value, number);
      const won = multiplier > 0;
      const payout = payoutFor(Number(bet.amount), multiplier);
      let balanceAfter = null;
      if (won) {
        const profit = roundMoney(payout - Number(bet.amount));
        const wallet = await client.query(
          'UPDATE wallets SET balance = balance + $1, total_won = total_won + $2 WHERE user_id = $3 RETURNING balance',
          [payout, profit, bet.user_id]
        );
        balanceAfter = wallet.rows[0].balance;
        await client.query(
          `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
           VALUES ($1, 'win', $2, $3, $4, $5)`,
          [bet.user_id, payout, balanceAfter, 'Color win', { game: 'color', roundId, number, bet: bet.bet_value }]
        );
      }
      await client.query(
        'UPDATE color_bets SET won = $1, payout = $2, balance_after = COALESCE($3, balance_after) WHERE id = $4',
        [won, payout, balanceAfter, bet.id]
      );
    }
    await client.query('COMMIT');
    return publicRound(roundId, number);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export { colorsOf, periodLabel };
