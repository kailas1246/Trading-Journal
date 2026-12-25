import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  handleMtWebhook,
  importMtReport,
  syncMetaApiAccount,
  getSyncStatus,
} from '../controllers/syncController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { requireSyncApiKey } from '../middleware/syncKeyMiddleware.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max report file
});

const webhookTradeSchema = z.object({
  mtTicketId: z.string().min(1),
  symbol: z.string().min(3),
  direction: z.enum(['BUY', 'SELL']),
  lotSize: z.number().positive(),
  entryDate: z.string().or(z.number()),
  exitDate: z.string().or(z.number()).nullable().optional(),
  entryPrice: z.number().positive(),
  exitPrice: z.number().positive().nullable().optional(),
  stopLoss: z.number().nullable().optional(),
  takeProfit: z.number().nullable().optional(),
  commission: z.number().optional(),
  swap: z.number().optional(),
  grossPnL: z.number().optional(),
  status: z.enum(['OPEN', 'CLOSED']).optional(),
});

const mtWebhookSchema = z.object({
  accountId: z.string().optional(),
  mtAccountLogin: z.union([z.string(), z.number()]).optional(),
  accountName: z.string().optional(),
  broker: z.string().optional(),
  platform: z.enum(['MT4', 'MT5']).optional(),
  currency: z.string().optional(),
  accountSnapshot: z
    .object({
      balance: z.number(),
      equity: z.number(),
      floatingPnL: z.number().optional(),
    })
    .optional(),
  trades: z.array(webhookTradeSchema).optional(),
});

// EA Webhook (authenticated by x-sync-api-key header)
router.post('/mt-webhook', requireSyncApiKey, validate(mtWebhookSchema), handleMtWebhook);

// User-authenticated Sync Endpoints
router.get('/status', requireAuth, getSyncStatus);
router.post('/import-report', requireAuth, upload.single('file'), importMtReport);
router.post('/metaapi/:accountId', requireAuth, syncMetaApiAccount);

export default router;
