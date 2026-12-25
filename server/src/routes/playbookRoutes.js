import { Router } from 'express';
import { z } from 'zod';
import {
  createPlaybook,
  getPlaybooks,
  updatePlaybook,
  deletePlaybook,
} from '../controllers/playbookController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const playbookSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().optional(),
  rules: z.array(z.string().min(1)).optional(),
});

router.use(requireAuth);

router.get('/', getPlaybooks);
router.post('/', validate(playbookSchema), createPlaybook);
router.put('/:id', validate(playbookSchema.partial()), updatePlaybook);
router.delete('/:id', deletePlaybook);

export default router;
