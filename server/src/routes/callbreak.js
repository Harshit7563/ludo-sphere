import { Router } from 'express';
import crypto from 'crypto';
import pool from '../db/pool.js';
import { authMiddleware } from '../middleware/auth.js';
import { pickRandomIndianName, pickUniqueAiAvatars } from '../game/indianNames.js';
import {
  ROUND_OPTIONS,
  DEFAULT_ROUNDS,
  MIN_CALL,
  MAX_CALL,
  TURN_MS,
  PLAY_MS,
  createMatch,
  placeBid,
  playCard,
  stepBot,
  autoMove,
  continueMatch,
  forfeit,
  finishDealing,
  publicState,
} from '../callbreak/engine.js';

const router = Router();

const BET_OPTIONS = [0, 10, 25, 50, 100, 250, 500];
const WIN_MULTIPLIER = 2;
const COMMISSION_RATE = 5;

function calcPayout(bet) {
  if (!bet) return 0;
  const gross = bet * WIN_MULTIPLIER;
  return Math.round(gross * (1 - COMMISSION_RATE / 100) * 100) / 100;
}

function deductStake(balance, bonusBalance, amount) {
  const bal = parseFloat(balance) || 0;
  const bonus = parseFloat(bonusBalance) || 0;
  const fromBalance = Math.min(bal, amount);
  const fromBonus = amount - fromBalance;
  return {
    newBalance: Math.round((bal - fromBalance) * 100) / 100,
    newBonus: Math.round((bonus - fromBonus) * 100) / 100,
  };
}

function opponentNames() {
  const names = [];
  while (names.length < 3) {
    const name = pickRandomIndianName();
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

function shortName(name) {
  const trimmed = String(name || 'You').trim() || 'You';
  return trimmed.length > 16 ? trimmed.slice(0, 16) : trimmed;
}

async function walletView(db, userId) {
  const wallet = await db.query(
    'SELECT balance, bonus_balance FROM wallets WHERE user_id = $1',
    [userId]
  );
  const balance = parseFloat(wallet.rows[0]?.balance ?? 0);
  const bonusBalance = parseFloat(wallet.rows[0]?.bonus_balance ?? 0);
  return {
    balance,
    bonusBalance,
    playableBalance: Math.round((balance + bonusBalance) * 100) / 100,
  };
}

async function activeMatch(db, userId, lock) {
  const result = await db.query(
    `SELECT id, state FROM callbreak_matches
     WHERE user_id = $1 AND status = 'active'
     LIMIT 1
     ${lock ? 'FOR UPDATE' : ''}`,
    [userId]
  );
  return result.rows[0] || null;
}

async function settle(client, userId, match) {
  const bet = Number(match.betAmount) || 0;
  if (bet <= 0 || match.settled) {
    match.settled = true;
    return { payout: match.result?.payout || 0 };
  }

  const wallet = await client.query(
    'SELECT balance, bonus_balance FROM wallets WHERE user_id = $1 FOR UPDATE',
    [userId]
  );
  let balance = parseFloat(wallet.rows[0]?.balance ?? 0);

  if (match.result.youWon) {
    const payout = Number(match.winPayout) || 0;
    balance = Math.round((balance + payout) * 100) / 100;
    await client.query(
      'UPDATE wallets SET balance = $1, total_won = total_won + $2, updated_at = NOW() WHERE user_id = $3',
      [balance, Math.round((payout - bet) * 100) / 100, userId]
    );
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
       VALUES ($1, 'win', $2, $3, $4, $5)`,
      [userId, payout, balance, 'Call Break win', { game: 'callbreak', matchId: match.id, bet }]
    );
    match.result.payout = payout;
    match.settled = true;
    return { payout };
  }

  if (match.result.tiedForWin) {
    balance = Math.round((balance + bet) * 100) / 100;
    await client.query(
      'UPDATE wallets SET balance = $1, total_lost = GREATEST(total_lost - $2, 0), updated_at = NOW() WHERE user_id = $3',
      [balance, bet, userId]
    );
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
       VALUES ($1, 'refund', $2, $3, $4, $5)`,
      [userId, bet, balance, 'Call Break tie refund', { game: 'callbreak', matchId: match.id }]
    );
    match.result.payout = bet;
    match.settled = true;
    return { payout: bet };
  }

  match.result.payout = 0;
  match.settled = true;
  return { payout: 0 };
}

async function saveMatch(client, userId, match) {
  const payout = match.phase === 'finished' ? (await settle(client, userId, match)).payout : (match.result?.payout || 0);
  await client.query(
    `UPDATE callbreak_matches
     SET state = $1::jsonb,
         status = $2,
         payout = $3,
         won = $4,
         updated_at = NOW()
     WHERE id = $5 AND user_id = $6`,
    [
      JSON.stringify(match),
      match.phase === 'finished' ? 'finished' : 'active',
      payout,
      match.result ? match.result.youWon : null,
      match.id,
      userId,
    ]
  );
}

router.get('/config', authMiddleware, async (req, res) => {
  try {
    const row = await activeMatch(pool, req.user.id, false);
    const wallet = await walletView(pool, req.user.id);
    res.json({
      betOptions: BET_OPTIONS,
      winMultiplier: WIN_MULTIPLIER,
      commissionRate: COMMISSION_RATE,
      minCall: MIN_CALL,
      maxCall: MAX_CALL,
      roundsOptions: ROUND_OPTIONS,
      defaultRounds: DEFAULT_ROUNDS,
      turnMs: TURN_MS,
      playMs: PLAY_MS,
      ...wallet,
      match: row ? publicState(row.state) : null,
    });
  } catch (err) {
    if (err.code === '42P01') {
      return res.status(503).json({ error: 'Call Break is not set up. Run: npm run db:migrate' });
    }
    console.error('Call Break config:', err);
    res.status(500).json({ error: 'Could not load Call Break' });
  }
});

router.post('/start', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    const bet = Number(req.body?.betAmount);
    if (!BET_OPTIONS.includes(bet)) {
      return res.status(400).json({ error: 'Choose a table stake' });
    }

    await client.query('BEGIN');
    const existing = await activeMatch(client, req.user.id, true);
    if (existing) {
      await client.query('COMMIT');
      const wallet = await walletView(pool, req.user.id);
      return res.json({ match: publicState(existing.state), resumed: true, ...wallet });
    }

    const userRow = await client.query(
      'SELECT display_name, username, avatar_url FROM users WHERE id = $1',
      [req.user.id]
    );
    const youName = shortName(userRow.rows[0]?.display_name || userRow.rows[0]?.username || 'You');
    const youAvatar = userRow.rows[0]?.avatar_url || null;

    if (bet > 0) {
      const wallet = await client.query(
        'SELECT balance, bonus_balance FROM wallets WHERE user_id = $1 FOR UPDATE',
        [req.user.id]
      );
      if (!wallet.rows[0]) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Wallet not found' });
      }
      const balance = parseFloat(wallet.rows[0].balance);
      const bonus = parseFloat(wallet.rows[0].bonus_balance);
      if (balance + bonus < bet) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Insufficient balance' });
      }
      const next = deductStake(balance, bonus, bet);
      await client.query(
        'UPDATE wallets SET balance = $1, bonus_balance = $2, total_lost = total_lost + $3, updated_at = NOW() WHERE user_id = $4',
        [next.newBalance, next.newBonus, bet, req.user.id]
      );
      await client.query(
        `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
         VALUES ($1, 'loss', $2, $3, $4, $5)`,
        [req.user.id, bet, next.newBalance, 'Call Break entry', { game: 'callbreak', bet }]
      );
    }

    const rounds = Number(req.body?.rounds);
    const match = createMatch({
      id: crypto.randomUUID(),
      betAmount: bet,
      winPayout: calcPayout(bet),
      youName,
      youAvatar,
      opponentNames: opponentNames(),
      opponentAvatars: pickUniqueAiAvatars(3),
      rounds: ROUND_OPTIONS.includes(rounds) ? rounds : DEFAULT_ROUNDS,
    });

    await client.query(
      `INSERT INTO callbreak_matches (id, user_id, status, bet_amount, payout, state)
       VALUES ($1, $2, 'active', $3, 0, $4::jsonb)`,
      [match.id, req.user.id, bet, JSON.stringify(match)]
    );
    await client.query('COMMIT');

    const wallet = await walletView(pool, req.user.id);
    res.json({ match: publicState(match), resumed: false, ...wallet });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.code === '42P01') {
      return res.status(503).json({ error: 'Call Break is not set up. Run: npm run db:migrate' });
    }
    if (err.code === '23505') {
      const existing = await activeMatch(pool, req.user.id, false);
      if (existing) {
        const wallet = await walletView(pool, req.user.id);
        return res.json({ match: publicState(existing.state), resumed: true, ...wallet });
      }
    }
    console.error('Call Break start:', err);
    res.status(500).json({ error: 'Could not start Call Break' });
  } finally {
    client.release();
  }
});

async function act(req, res, mutate) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const row = await activeMatch(client, req.user.id, true);
    if (!row) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'No hand in progress' });
    }
    const before = row.state.log?.length || 0;
    mutate(row.state);
    await saveMatch(client, req.user.id, row.state);
    await client.query('COMMIT');
    const wallet = await walletView(pool, req.user.id);
    res.json({
      match: publicState(row.state),
      events: row.state.log.slice(before),
      ...wallet,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.message && !err.code) return res.status(400).json({ error: err.message });
    if (err.code === '42P01') {
      return res.status(503).json({ error: 'Call Break is not set up. Run: npm run db:migrate' });
    }
    console.error('Call Break action:', err);
    res.status(500).json({ error: 'Could not play that move' });
  } finally {
    client.release();
  }
}

router.post('/bid', authMiddleware, (req, res) => {
  const bid = Number(req.body?.bid);
  return act(req, res, (match) => placeBid(match, 0, bid));
});

router.post('/play', authMiddleware, (req, res) => {
  const cardId = String(req.body?.cardId || '');
  return act(req, res, (match) => playCard(match, 0, cardId));
});

router.post('/shuffle-done', authMiddleware, (req, res) => act(req, res, (match) => {
  finishDealing(match);
}));

router.post('/step', authMiddleware, (req, res) => act(req, res, (match) => {
  if (match.phase === 'dealing') finishDealing(match);
  if (!stepBot(match)) throw new Error('Your turn');
}));

router.post('/timeout', authMiddleware, (req, res) => act(req, res, (match) => {
  if (match.turn !== 0) throw new Error('Not your turn');
  if (match.phase !== 'bidding' && match.phase !== 'playing') throw new Error('Nothing to play');
  if (!match.turnDeadline || Date.now() + 2000 < match.turnDeadline) throw new Error('Time is left');
  if (match.phase === 'playing') forfeit(match, 'timeout');
  else autoMove(match, 0);
}));

router.post('/next', authMiddleware, (req, res) => act(req, res, (match) => continueMatch(match)));

router.post('/leave', authMiddleware, (req, res) => act(req, res, (match) => forfeit(match)));

export default router;
