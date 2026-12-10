import { Router } from 'express';
import crypto from 'crypto';
import pool from '../db/pool.js';
import { authMiddleware } from '../middleware/auth.js';
import { pickRandomIndianName, pickUniqueAiAvatars } from '../game/indianNames.js';
import {
  BOOT_OPTIONS,
  PLAYER_OPTIONS,
  VARIANTS,
  COMMISSION_RATE,
  TURN_MS,
  createMatch,
  ready,
  playerAct,
  stepBot,
  timeoutSeat,
  leave,
  publicState,
} from '../muflis/engine.js';

const router = Router();

function names(count) {
  const picked = [];
  while (picked.length < count) {
    const name = pickRandomIndianName();
    if (!picked.includes(name)) picked.push(name);
  }
  return picked;
}

function shortName(name) {
  const trimmed = String(name || 'You').trim() || 'You';
  return trimmed.length > 16 ? trimmed.slice(0, 16) : trimmed;
}

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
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
    playableBalance: round2(balance + bonusBalance),
  };
}

async function activeMatch(db, userId, lock) {
  const result = await db.query(
    `SELECT id, state FROM muflis_matches
     WHERE user_id = $1 AND status = 'active'
     LIMIT 1
     ${lock ? 'FOR UPDATE' : ''}`,
    [userId]
  );
  return result.rows[0] || null;
}

async function debit(client, userId, amount, description, metadata) {
  const stake = round2(amount);
  if (stake <= 0) return;
  const wallet = await client.query(
    'SELECT balance, bonus_balance FROM wallets WHERE user_id = $1 FOR UPDATE',
    [userId]
  );
  if (!wallet.rows[0]) throw new Error('Wallet not found');
  let balance = parseFloat(wallet.rows[0].balance);
  let bonus = parseFloat(wallet.rows[0].bonus_balance);
  if (balance + bonus + 0.001 < stake) throw new Error('Insufficient balance');
  const fromBalance = Math.min(balance, stake);
  const fromBonus = round2(stake - fromBalance);
  balance = round2(balance - fromBalance);
  bonus = round2(bonus - fromBonus);
  await client.query(
    'UPDATE wallets SET balance = $1, bonus_balance = $2, total_lost = total_lost + $3, updated_at = NOW() WHERE user_id = $4',
    [balance, bonus, stake, userId]
  );
  await client.query(
    `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
     VALUES ($1, 'loss', $2, $3, $4, $5)`,
    [userId, stake, balance, description, metadata]
  );
}

async function settle(client, userId, match) {
  if (match.settled || match.phase !== 'finished') return;
  const payout = round2(match.result?.payout);
  if (payout > 0) {
    const wallet = await client.query(
      'SELECT balance FROM wallets WHERE user_id = $1 FOR UPDATE',
      [userId]
    );
    const balance = round2(parseFloat(wallet.rows[0]?.balance ?? 0) + payout);
    await client.query(
      'UPDATE wallets SET balance = $1, total_won = total_won + $2, updated_at = NOW() WHERE user_id = $3',
      [balance, payout, userId]
    );
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
       VALUES ($1, 'win', $2, $3, $4, $5)`,
      [userId, payout, balance, 'Mufliss win', { game: 'muflis', matchId: match.id, variant: match.variant }]
    );
  }
  match.settled = true;
}

async function saveMatch(client, userId, match) {
  await settle(client, userId, match);
  await client.query(
    `UPDATE muflis_matches
     SET state = $1::jsonb, status = $2, payout = $3, won = $4, updated_at = NOW()
     WHERE id = $5 AND user_id = $6`,
    [
      JSON.stringify(match),
      match.phase === 'finished' ? 'finished' : 'active',
      round2(match.result?.payout),
      match.result ? Boolean(match.result.youWon) : null,
      match.id,
      userId,
    ]
  );
}

function catalog() {
  return {
    variants: VARIANTS.map(({ id, name, blurb, cards, shop }) => ({ id, name, blurb, cards, shop })),
    bootOptions: BOOT_OPTIONS,
    playerOptions: PLAYER_OPTIONS,
    commissionRate: COMMISSION_RATE,
    turnMs: TURN_MS,
    rules: 'Ace is high in Teen Patti hands. A-2-3 is the lowest sequence. In Lowest Count, Ace = 1 and J, Q, K = 10. An exact tie splits the pot.',
  };
}

router.get('/config', authMiddleware, async (req, res) => {
  try {
    const row = await activeMatch(pool, req.user.id, false);
    const wallet = await walletView(pool, req.user.id);
    res.json({
      ...catalog(),
      ...wallet,
      match: row ? publicState(row.state) : null,
    });
  } catch (err) {
    if (err.code === '42P01') return res.status(503).json({ error: 'Mufliss is not set up yet' });
    console.error('Mufliss config:', err);
    res.status(500).json({ error: 'Could not load Mufliss' });
  }
});

router.post('/start', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    const variant = String(req.body?.variant || '');
    const boot = Number(req.body?.boot);
    const players = Number(req.body?.players);
    if (!VARIANTS.some((item) => item.id === variant)) return res.status(400).json({ error: 'Choose a variation' });
    if (!BOOT_OPTIONS.includes(boot)) return res.status(400).json({ error: 'Choose a boot' });
    if (!PLAYER_OPTIONS.includes(players)) return res.status(400).json({ error: 'Choose 2 to 6 players' });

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
    if (boot > 0) await debit(client, req.user.id, boot, 'Mufliss boot', { game: 'muflis', boot, variant });

    const opponents = players - 1;
    const match = createMatch({
      id: crypto.randomUUID(),
      variant,
      boot,
      players,
      youName: shortName(userRow.rows[0]?.display_name || userRow.rows[0]?.username || 'You'),
      youAvatar: userRow.rows[0]?.avatar_url || null,
      opponentNames: names(opponents),
      opponentAvatars: pickUniqueAiAvatars(opponents),
    });

    await client.query(
      `INSERT INTO muflis_matches (id, user_id, status, bet_amount, payout, state)
       VALUES ($1, $2, 'active', $3, 0, $4::jsonb)`,
      [match.id, req.user.id, boot, JSON.stringify(match)]
    );
    await client.query('COMMIT');
    const wallet = await walletView(pool, req.user.id);
    res.json({ match: publicState(match), resumed: false, ...wallet });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.code === '42P01') return res.status(503).json({ error: 'Mufliss is not set up yet' });
    if (err.code === '23505') {
      const existing = await activeMatch(pool, req.user.id, false);
      if (existing) {
        const wallet = await walletView(pool, req.user.id);
        return res.json({ match: publicState(existing.state), resumed: true, ...wallet });
      }
    }
    if (err.message && !err.code) return res.status(400).json({ error: err.message });
    console.error('Mufliss start:', err);
    res.status(500).json({ error: 'Could not start Mufliss' });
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
      return res.status(404).json({ error: 'No table in progress' });
    }
    const wallet = await client.query(
      'SELECT balance, bonus_balance FROM wallets WHERE user_id = $1 FOR UPDATE',
      [req.user.id]
    );
    const balance = parseFloat(wallet.rows[0]?.balance ?? 0);
    const bonus = parseFloat(wallet.rows[0]?.bonus_balance ?? 0);
    row.state.bank = round2(balance + bonus);
    row.state.charge = 0;
    mutate(row.state);
    const due = round2(row.state.charge);
    row.state.charge = 0;
    if (due > 0) {
      await debit(client, req.user.id, due, 'Mufliss bet', {
        game: 'muflis',
        matchId: row.state.id,
        variant: row.state.variant,
      });
    }
    await saveMatch(client, req.user.id, row.state);
    await client.query('COMMIT');
    const view = await walletView(pool, req.user.id);
    res.json({ match: publicState(row.state), ...view });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.message && !err.code) return res.status(400).json({ error: err.message });
    if (err.code === '42P01') return res.status(503).json({ error: 'Mufliss is not set up yet' });
    console.error('Mufliss action:', err);
    res.status(500).json({ error: 'Could not play that move' });
  } finally {
    client.release();
  }
}

router.post('/ready', authMiddleware, (req, res) => act(req, res, (match) => ready(match)));
router.post('/act', authMiddleware, (req, res) => act(req, res, (match) => {
  playerAct(match, String(req.body?.action || ''), req.body?.cardId);
}));
router.post('/step', authMiddleware, (req, res) => act(req, res, (match) => {
  if (!stepBot(match)) throw new Error('Your turn');
}));
router.post('/timeout', authMiddleware, (req, res) => act(req, res, (match) => {
  if (match.turn !== 0) throw new Error('Not your turn');
  if (!match.turnDeadline || Date.now() + 2000 < match.turnDeadline) throw new Error('Time is left');
  timeoutSeat(match);
}));
router.post('/leave', authMiddleware, (req, res) => act(req, res, (match) => leave(match)));

export default router;
