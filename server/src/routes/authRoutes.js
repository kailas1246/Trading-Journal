import { Router } from 'express';
import { z } from 'zod';
import {
  register,
  login,
  refresh,
  logout,
  getMe,
  regenerateSyncApiKey,
  updatePreferences,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const preferencesSchema = z.object({
  theme: z.enum(['dark', 'light']).optional(),
  timezone: z.string().min(1).optional(),
  defaultCurrency: z.string().min(3).max(5).optional(),
});

router.post('/register', validate(registerSchema), register);
router.post('/login', validate(loginSchema), login);
router.post('/refresh', refresh);
router.post('/logout', logout);

router.get('/me', requireAuth, getMe);
router.post('/sync-key/regenerate', requireAuth, regenerateSyncApiKey);
router.patch('/preferences', requireAuth, validate(preferencesSchema), updatePreferences);

export default router;
