import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { getGameState, placeBet } from '../color/store.js';

const router = Router();

router.get('/state', authMiddleware, async (req, res) => {
  try {
    res.json(await getGameState(req.user.id));
  } catch (err) {
    if (err.code === '42P01') {
      return res.status(503).json({ error: 'Color is not set up. Run: npm run db:migrate' });
    }
    console.error('Color state:', err);
    res.status(500).json({ error: 'Could not load Color' });
  }
});

router.post('/bet', authMiddleware, async (req, res) => {
  try {
    const result = await placeBet(req.user.id, {
      type: req.body.type,
      value: req.body.value,
      amount: req.body.amount,
      roundId: req.body.roundId,
    });
    res.json(result);
  } catch (err) {
    if (err.code === '42P01') {
      return res.status(503).json({ error: 'Color is not set up. Run: npm run db:migrate' });
    }
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('Color bet:', err);
    res.status(500).json({ error: 'Could not place bet' });
  }
});

export default router;
