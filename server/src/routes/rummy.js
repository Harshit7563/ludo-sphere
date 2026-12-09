import { Router } from 'express';
import crypto from 'crypto';
import pool from '../db/pool.js';
import { authMiddleware } from '../middleware/auth.js';
import { pickRandomIndianName, pickUniqueAiAvatars } from '../game/indianNames.js';
import {
  PLAYER_OPTIONS,
  POINT_OPTIONS,
  TURN_MS,
  SHOW_MS,
  COMMISSION_RATE,
  createMatch,
  ready,
  pickCard,
  discardCard,
  declareHand,
  dropHand,
  submitShow,
  setGroups,
  arrange,
  timeoutSeat,
  stepBot,
  leave,
  publicState,
  minBalance,
} from '../rummy/engine.js';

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
    `SELECT id, state FROM rummy_matches
     WHERE user_id = $1 AND status = 'active'
     LIMIT 1
     ${lock ? 'FOR UPDATE' : ''}`,
    [userId]
  );
  return result.rows[0] || null;
}

async function settle(client, userId, match) {
  const pointValue = Number(match.pointValue) || 0;
  if (pointValue <= 0 || match.settled || match.phase !== 'finished') {
    match.settled = match.phase === 'finished' ? true : match.settled;
    return { payout: match.result?.payout || 0 };
  }
  const wallet = await client.query(
    'SELECT balance, bonus_balance FROM wallets WHERE user_id = $1 FOR UPDATE',
    [userId]
  );
  let balance = parseFloat(wallet.rows[0]?.balance ?? 0);
  let bonus = parseFloat(wallet.rows[0]?.bonus_balance ?? 0);

  if (match.result?.youWon) {
    const payout = Number(match.result.payout) || 0;
    balance = Math.round((balance + payout) * 100) / 100;
    await client.query(
      'UPDATE wallets SET balance = $1, total_won = total_won + $2, updated_at = NOW() WHERE user_id = $3',
      [balance, payout, userId]
    );
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
       VALUES ($1, 'win', $2, $3, $4, $5)`,
      [userId, payout, balance, 'Rummy win', { game: 'rummy', matchId: match.id, points: match.result.yourPoints }]
    );
    match.settled = true;
    return { payout };
  }

  const loss = Number(match.result?.loss) || 0;
  if (loss > 0) {
    const fromBalance = Math.min(balance, loss);
    const fromBonus = Math.min(bonus, Math.round((loss - fromBalance) * 100) / 100);
    balance = Math.round((balance - fromBalance) * 100) / 100;
    bonus = Math.round((bonus - fromBonus) * 100) / 100;
    const taken = Math.round((fromBalance + fromBonus) * 100) / 100;
    await client.query(
      'UPDATE wallets SET balance = $1, bonus_balance = $2, total_lost = total_lost + $3, updated_at = NOW() WHERE user_id = $4',
      [balance, bonus, taken, userId]
    );
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, balance_after, description, metadata)
       VALUES ($1, 'loss', $2, $3, $4, $5)`,
      [userId, taken, balance, 'Rummy loss', { game: 'rummy', matchId: match.id, points: match.result?.yourPoints }]
    );
    match.result.loss = taken;
  }
  match.settled = true;
  return { payout: 0 };
}

async function saveMatch(client, userId, match) {
  const payout = match.phase === 'finished' ? (await settle(client, userId, match)).payout : (match.result?.payout || 0);
  await client.query(
    `UPDATE rummy_matches
     SET state = $1::jsonb, status = $2, payout = $3, won = $4, updated_at = NOW()
     WHERE id = $5 AND user_id = $6`,
    [
      JSON.stringify(match),
      match.phase === 'finished' ? 'finished' : 'active',
      payout,
      match.result ? Boolean(match.result.youWon) : null,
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
      playerOptions: PLAYER_OPTIONS,
      pointOptions: POINT_OPTIONS,
      commissionRate: COMMISSION_RATE,
      turnMs: TURN_MS,
      showMs: SHOW_MS,
      pointCap: 80,
      ...wallet,
      match: row ? publicState(row.state) : null,
    });
  } catch (err) {
    if (err.code === '42P01') return res.status(503).json({ error: 'Rummy is not set up yet' });
    console.error('Rummy config:', err);
    res.status(500).json({ error: 'Could not load Rummy' });
  }
});

router.post('/start', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    const pointValue = Number(req.body?.pointValue);
    const players = Number(req.body?.players);
    if (!POINT_OPTIONS.includes(pointValue)) return res.status(400).json({ error: 'Choose a point value' });
    if (!PLAYER_OPTIONS.includes(players)) return res.status(400).json({ error: 'Choose 2 to 6 players' });

    await client.query('BEGIN');
    const existing = await activeMatch(client, req.user.id, true);
    if (existing) {
      await client.query('COMMIT');
      const wallet = await walletView(pool, req.user.id);
      return res.json({ match: publicState(existing.state), resumed: true, ...wallet });
    }

    const need = minBalance(pointValue);
    const userRow = await client.query(
      'SELECT display_name, username, avatar_url FROM users WHERE id = $1',
      [req.user.id]
    );
    if (need > 0) {
      const wallet = await client.query(
        'SELECT balance, bonus_balance FROM wallets WHERE user_id = $1 FOR UPDATE',
        [req.user.id]
      );
      const balance = parseFloat(wallet.rows[0]?.balance ?? 0);
      const bonus = parseFloat(wallet.rows[0]?.bonus_balance ?? 0);
      if (balance + bonus < need) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `You need at least ₹${need} to sit at this table` });
      }
    }

    const opponents = players - 1;
    const match = createMatch({
      id: crypto.randomUUID(),
      pointValue,
      players,
      youName: shortName(userRow.rows[0]?.display_name || userRow.rows[0]?.username || 'You'),
      youAvatar: userRow.rows[0]?.avatar_url || null,
      opponentNames: names(opponents),
      opponentAvatars: pickUniqueAiAvatars(opponents),
    });

    await client.query(
      `INSERT INTO rummy_matches (id, user_id, status, bet_amount, payout, state)
       VALUES ($1, $2, 'active', $3, 0, $4::jsonb)`,
      [match.id, req.user.id, need, JSON.stringify(match)]
    );
    await client.query('COMMIT');
    const wallet = await walletView(pool, req.user.id);
    res.json({ match: publicState(match), resumed: false, ...wallet });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.code === '42P01') return res.status(503).json({ error: 'Rummy is not set up yet' });
    if (err.code === '23505') {
      const existing = await activeMatch(pool, req.user.id, false);
      if (existing) {
        const wallet = await walletView(pool, req.user.id);
        return res.json({ match: publicState(existing.state), resumed: true, ...wallet });
      }
    }
    console.error('Rummy start:', err);
    res.status(500).json({ error: 'Could not start Rummy' });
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
    mutate(row.state);
    await saveMatch(client, req.user.id, row.state);
    await client.query('COMMIT');
    const wallet = await walletView(pool, req.user.id);
    res.json({ match: publicState(row.state), ...wallet });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.message && !err.code) return res.status(400).json({ error: err.message });
    if (err.code === '42P01') return res.status(503).json({ error: 'Rummy is not set up yet' });
    console.error('Rummy action:', err);
    res.status(500).json({ error: 'Could not play that move' });
  } finally {
    client.release();
  }
}

router.post('/ready', authMiddleware, (req, res) => act(req, res, (match) => ready(match)));
router.post('/pick', authMiddleware, (req, res) => act(req, res, (match) => {
  pickCard(match, 0, req.body?.source === 'open' ? 'open' : 'closed');
}));
router.post('/discard', authMiddleware, (req, res) => act(req, res, (match) => {
  discardCard(match, 0, String(req.body?.cardId || ''), req.body?.groups);
}));
router.post('/declare', authMiddleware, (req, res) => act(req, res, (match) => {
  declareHand(match, 0, String(req.body?.cardId || ''), req.body?.groups);
}));
router.post('/drop', authMiddleware, (req, res) => act(req, res, (match) => dropHand(match, 0)));
router.post('/show', authMiddleware, (req, res) => act(req, res, (match) => submitShow(match, 0, req.body?.groups)));
router.post('/groups', authMiddleware, (req, res) => act(req, res, (match) => setGroups(match, 0, req.body?.groups)));
router.post('/arrange', authMiddleware, (req, res) => act(req, res, (match) => arrange(match, 0)));
router.post('/step', authMiddleware, (req, res) => act(req, res, (match) => {
  if (!stepBot(match)) throw new Error('Your turn');
}));
router.post('/timeout', authMiddleware, (req, res) => act(req, res, (match) => {
  if (match.phase === 'show') {
    if (!match.showDeadline || Date.now() + 2000 < match.showDeadline) throw new Error('Time is left');
    timeoutSeat(match, 0);
    return;
  }
  if (match.turn !== 0) throw new Error('Not your turn');
  if (!match.turnDeadline || Date.now() + 2000 < match.turnDeadline) throw new Error('Time is left');
  timeoutSeat(match, 0);
}));
router.post('/leave', authMiddleware, (req, res) => act(req, res, (match) => leave(match)));

export default router;
