import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { cancelBet, cashoutBet, getGameState, placeBet } from '../aviator/store.js';
import { emitAviatorBets } from '../aviator/roundClock.js';

const router = Router();

router.get('/state', authMiddleware, async (req, res) => {
  try {
    res.json(await getGameState(req.user.id));
  } catch (err) {
    if (err.code === '42P01') {
      return res.status(503).json({ error: 'Aviator is not set up. Run: npm run db:migrate' });
    }
    console.error('Aviator state:', err);
    res.status(500).json({ error: 'Could not load Aviator' });
  }
});

router.post('/bet', authMiddleware, async (req, res) => {
  try {
    const state = await placeBet(req.user.id, {
      slot: req.body.slot,
      amount: req.body.amount,
      autoCashout: req.body.autoCashout,
    });
    emitAviatorBets();
    res.json(state);
  } catch (err) {
    if (err.code === '42P01') {
      return res.status(503).json({ error: 'Aviator is not set up. Run: npm run db:migrate' });
    }
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('Aviator bet:', err);
    res.status(500).json({ error: 'Could not place bet' });
  }
});

router.post('/cancel', authMiddleware, async (req, res) => {
  try {
    const state = await cancelBet(req.user.id, req.body.slot);
    emitAviatorBets();
    res.json(state);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('Aviator cancel:', err);
    res.status(500).json({ error: 'Could not cancel bet' });
  }
});

router.post('/cashout', authMiddleware, async (req, res) => {
  try {
    const state = await cashoutBet(req.user.id, req.body.slot);
    emitAviatorBets();
    res.json(state);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('Aviator cash out:', err);
    res.status(500).json({ error: 'Could not cash out' });
  }
});

export default router;
