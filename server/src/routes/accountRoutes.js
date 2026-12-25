import { Router } from 'express';
import { z } from 'zod';
import {
  createAccount,
  getAccounts,
  getAccountById,
  updateAccount,
  deleteAccount,
} from '../controllers/accountController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const propRulesSchema = z
  .object({
    firmName: z.string().optional(),
    stage: z.enum(['PHASE_1', 'PHASE_2', 'FUNDED']).optional(),
    profitTargetPct: z.number().min(0).optional(),
    dailyLossLimitPct: z.number().min(0).optional(),
    maxDrawdownPct: z.number().min(0).optional(),
    drawdownType: z.enum(['STATIC', 'TRAILING_BALANCE', 'TRAILING_EQUITY']).optional(),
    minTradingDays: z.number().min(0).optional(),
    consistencyRulePct: z.number().min(0).max(100).optional(),
    dailyResetHourUTC: z.number().min(0).max(23).optional(),
    status: z.enum(['ACTIVE', 'PASSED', 'BREACHED']).optional(),
  })
  .optional();

const createAccountSchema = z.object({
  name: z.string().min(2).max(100),
  broker: z.string().optional(),
  platform: z.enum(['MT4', 'MT5', 'Manual']).optional(),
  mtAccountLogin: z.string().optional(),
  accountType: z.enum(['PERSONAL', 'PROP_FIRM']).optional(),
  initialBalance: z.number().positive(),
  currency: z.string().min(3).max(5).optional(),
  propRules: propRulesSchema,
});

const updateAccountSchema = createAccountSchema.partial();

router.use(requireAuth);

router.get('/', getAccounts);
router.post('/', validate(createAccountSchema), createAccount);
router.get('/:id', getAccountById);
router.put('/:id', validate(updateAccountSchema), updateAccount);
router.delete('/:id', deleteAccount);

export default router;
