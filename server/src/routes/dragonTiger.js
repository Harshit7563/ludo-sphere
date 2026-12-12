import { Router } from 'express';
import pool from '../db/pool.js';
import { authMiddleware } from '../middleware/auth.js';
import {
  cardCode,
  cardsForRound,
  getCurrentRoundState,
  parseCard,
  recentResults,
  revealForRound,
  ROUND_MS,
  ROUND_SECONDS,
} from '../dragonTiger/roundClock.js';

const router = Router();

const SIDE_MULTIPLIER = 2;
const TIE_MULTIPLIER = 9;

const DEFAULT_CONFIG = {
  minBet: 10,
  maxBet: 5000,
  betOptions: [10, 25, 50, 100, 250, 500],
  winMultiplier: SIDE_MULTIPLIER,
  tieMultiplier: TIE_MULTIPLIER,
  commissionRate: 5,
  betSeconds: ROUND_SECONDS,
  betCloseSeconds: 4,
};

function deductStake(balance, bonusBalance, amount) {
  const bal = parseFloat(balance) || 0;
  const bonus = parseFloat(bonusBalance) || 0;
  const fromBalance = Math.min(bal, amount);
  return {
    newBalance: Math.round((bal - fromBalance) * 100) / 100,
    newBonus: Math.round((bonus - (amount - fromBalance)) * 100) / 100,
  };
}

function normalizeConfig(raw) {
  const config = { ...DEFAULT_CONFIG, ...(raw || {}) };
  config.betSeconds = ROUND_SECONDS;
  config.betCloseSeconds = Math.min(ROUND_SECONDS - 1, Math.max(1, Number(config.betCloseSeconds) || 4));
  config.commissionRate = Number(config.commissionRate ?? 5);
  config.winMultiplier = SIDE_MULTIPLIER;
  config.tieMultiplier = TIE_MULTIPLIER;
  return config;
}

function presentBet(row) {
  if (!row) return null;
  return {
    roundId: Number(row.round_id),
    choice: row.player_choice,
    dragon: parseCard(row.dragon_card),
    tiger: parseCard(row.tiger_card),
    outcome: row.outcome,
    won: row.won,
    betAmount: Number(row.bet_amount),
    payout: Number(row.payout),
    balance: row.balance_after == null ? null : Number(row.balance_after),
  };
}

async function getConfig(client) {
  const row = await client.query("SELECT value FROM admin_settings WHERE key = 'dragon_tiger'");
  return normalizeConfig(row.rows[0]?.value);
}

router.get('/config', authMiddleware, async (req, res) => {
  try {
    const config = await getConfig(pool);
    const wallet = await pool.query(
      'SELECT balance, bonus_balance FROM wallets WHERE user_id = $1',
      [req.user.id],
    );
    const balance = parseFloat(wallet.rows[0]?.balance ?? 0);
    const bonusBalance = parseFloat(wallet.rows[0]?.bonus_balance ?? 0);
    const round = getCurrentRoundState(config);
    let mine = null;
    try {
      const bet = await pool.query(
        `SELECT round_id, player_choice, dragon_card, tiger_card, outcome, won, bet_amount, payout, balance_after
         FROM dragon_tiger_rounds WHERE user_id = $1 AND round_id = $2`,
        [req.user.id, round.roundId],
      );
      mine = presentBet(bet.rows[0]);
    } catch (err) {
      if (err.code !== '42P01') throw err;
    }
    res.json({
      ...config,
      balance,
      bonusBalance,
      playableBalance: Math.round((balance + bonusBalance) * 100) / 100,
      round,
      recent: recentResults(14),
      mine,
    });
  } catch (err) {
    console.error('Dragon Tiger config:', err);
    res.status(500).json({ error: 'Could not load game' });
  }
});

router.get('/reveal', authMiddleware, (req, res) => {
  const deal = revealForRound(Number(req.query.roundId));
  if (!deal) return res.json({ pending: true });
  res.json(deal);
});

router.get('/history', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT round_id, bet_amount, player_choice, dragon_card, tiger_card, outcome, won, payout, created_at
       FROM dragon_tiger_rounds
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 15`,
      [req.user.id],
    );
    res.json(result.rows.map(presentBet));
  } catch (err) {
    if (err.code === '42P01') return res.json([]);
    console.error('Dragon Tiger history:', err);
    res.status(500).json({ error: 'Could not load history' });
  }
});

router.post('/play', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    const choice = String(req.body.choice || '').toLowerCase();
    const betAmount = Number(req.body.betAmount);
    if (!['dragon', 'tiger', 'tie'].includes(choice)) {
      return res.status(400).json({ error: 'Choose Dragon, Tiger, or Tie' });
    }
    if (!Number.isFinite(betAmount) || betAmount <= 0) {
      return res.status(400).json({ error: 'Invalid bet amount' });
    }

    const config = await getConfig(client);
    const round = getCurrentRoundState(config);
    const requested = req.body.roundId != null ? Number(req.body.roundId) : round.roundId;
    const msIntoRound = Date.now() % ROUND_MS;
    const closingRound = requested === round.roundId - 1 && msIntoRound < 1600;
    if (!round.betsOpen && !closingRound) {
      return res.status(400).json({ error: 'Betting is closed. Wait for the next round.', round });
    }
    if (requested !== round.roundId && !closingRound) {
      return res.status(400).json({ error: 'This round has ended.', round });
    }

    const bet = Math.round(betAmount * 100) / 100;
    if (bet < config.minBet) return res.status(400).json({ error: `Minimum bet is ₹${config.minBet}` });
    if (bet > config.maxBet) return res.status(400).json({ error: `Maximum bet is ₹${config.maxBet}` });

    const settledRound = closingRound ? round.roundId - 1 : round.roundId;
    const deal = cardsForRound(settledRound);

    await client.query('BEGIN');
    const existing = await client.query(
      `SELECT round_id, player_choice, dragon_card, tiger_card, outcome, won, bet_amount, payout, balance_after
       FROM dragon_tiger_rounds WHERE user_id = $1 AND round_id = $2`,
      [req.user.id, settledRound],
    );
    if (existing.rows[0]) {
      await client.query('ROLLBACK');
      return res.json({ already: true, ...presentBet(existing.rows[0]), round });
    }

    const walletRow = await client.query(
      'SELECT balance, bonus_balance FROM wallets WHERE user_id = $1 FOR UPDATE',
      [req.user.id],
    );
    if (!walletRow.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Wallet not found' });
    }

    const balanceBefore = parseFloat(walletRow.rows[0].balance);
    const bonusBefore = parseFloat(walletRow.rows[0].bonus_balance);
    if (balanceBefore + bonusBefore < bet) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Insufficient balance' });
    }

    const { newBalance, newBonus } = deductStake(balanceBefore, bonusBefore, bet);
    let balanceAfter = newBalance;
    const won = deal.winner === choice;
    let payout = 0;

    await client.query(
      'UPDATE wallets SET balance = $1, bonus_balance = $2, total_lost = total_lost + $3 WHERE user_id = $4',
      [newBalance, newBonus, bet, req.user.id],
    );
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
       VALUES ($1, 'loss', $2, $3, $4, $5)`,
      [req.user.id, bet, balanceAfter, 'Dragon Tiger bet', { game: 'dragon_tiger', choice, outcome: deal.winner, won: false }],
    );

    if (won) {
      const multiple = choice === 'tie' ? TIE_MULTIPLIER : SIDE_MULTIPLIER;
      const gross = bet * multiple;
      const commission = gross * ((config.commissionRate || 0) / 100);
      payout = Math.round((gross - commission) * 100) / 100;
      balanceAfter = Math.round((balanceAfter + payout) * 100) / 100;
      await client.query(
        'UPDATE wallets SET balance = balance + $1, total_won = total_won + $2 WHERE user_id = $3',
        [payout, payout - bet, req.user.id],
      );
      await client.query(
        `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
         VALUES ($1, 'win', $2, $3, $4, $5)`,
        [req.user.id, payout, balanceAfter, 'Dragon Tiger win', { game: 'dragon_tiger', choice, outcome: deal.winner, won: true, bet }],
      );
    }

    await client.query(
      `INSERT INTO dragon_tiger_rounds
         (user_id, round_id, bet_amount, player_choice, dragon_card, tiger_card, outcome, won, payout, balance_after)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [req.user.id, settledRound, bet, choice, cardCode(deal.dragon), cardCode(deal.tiger), deal.winner, won, payout, balanceAfter],
    );
    await client.query('COMMIT');

    res.json({
      already: false,
      roundId: settledRound,
      choice,
      dragon: deal.dragon,
      tiger: deal.tiger,
      outcome: deal.winner,
      won,
      betAmount: bet,
      payout,
      profit: won ? Math.round((payout - bet) * 100) / 100 : -bet,
      balance: balanceAfter,
      bonusBalance: newBonus,
      round,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.code === '42P01') {
      return res.status(503).json({ error: 'Dragon Tiger is not set up yet.' });
    }
    console.error('Dragon Tiger play:', err);
    res.status(500).json({ error: 'Could not place bet' });
  } finally {
    client.release();
  }
});

export default router;
