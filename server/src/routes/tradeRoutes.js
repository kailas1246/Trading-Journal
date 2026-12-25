import { Router } from 'express';
import { z } from 'zod';
import {
  createTrade,
  getTrades,
  getTradeById,
  updateTrade,
  deleteTrade,
  getAnalytics,
} from '../controllers/tradeController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const tradeSchema = z.object({
  accountId: z.string().min(1),
  playbookId: z.string().nullable().optional(),
  mtTicketId: z.string().optional(),
  symbol: z.string().min(3).max(20),
  direction: z.enum(['BUY', 'SELL']),
  lotSize: z.number().positive(),
  entryDate: z.string().or(z.date()),
  exitDate: z.string().or(z.date()).nullable().optional(),
  entryPrice: z.number().positive(),
  exitPrice: z.number().positive().nullable().optional(),
  stopLoss: z.number().positive().nullable().optional(),
  takeProfit: z.number().positive().nullable().optional(),
  pips: z.number().optional(),
  commission: z.number().optional(),
  swap: z.number().optional(),
  grossPnL: z.number().optional(),
  netPnL: z.number().optional(),
  rMultiple: z.number().nullable().optional(),
  session: z.enum(['ASIAN', 'LONDON', 'NEW_YORK', 'OVERLAP']).optional(),
  status: z.enum(['OPEN', 'CLOSED']).optional(),
  emotion: z.string().optional(),
  mistakes: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
  notes: z.string().optional(),
  screenshots: z.array(z.string()).optional(),
  rulesFollowed: z
    .array(z.object({ rule: z.string(), followed: z.boolean() }))
    .optional(),
});

router.use(requireAuth);

router.get('/analytics', getAnalytics);
router.get('/', getTrades);
router.post('/', validate(tradeSchema), createTrade);
router.get('/:id', getTradeById);
router.put('/:id', validate(tradeSchema.partial()), updateTrade);
router.delete('/:id', deleteTrade);

export default router;
