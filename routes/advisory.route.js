import express from 'express';
import { verifyToken, verifyAdmin, optionalUser } from '../utils/verifyUser.js';
import { validate } from '../middlewares/validate.middleware.js';
import { writeLimiter } from '../middlewares/rateLimiter.js';
import { asyncHandler as handle } from '../utils/asyncHandler.js';
import {
  listAdvisoriesService,
  createAdvisoryService,
  confirmAdvisoryService,
  disputeAdvisoryService,
  verifyAdvisoryService,
  deleteAdvisoryService,
} from '../services/advisory.service.js';
import { listAdvisoriesSchema, createAdvisorySchema, advisoryIdSchema } from '../validations/advisory.validation.js';

const router = express.Router();

router.get(
  '/',
  validate(listAdvisoriesSchema),
  optionalUser,
  handle(async (req, res) => res.json(await listAdvisoriesService(req.query.place, req.user)))
);

router.post(
  '/',
  verifyToken,
  writeLimiter,
  validate(createAdvisorySchema),
  handle(async (req, res) => res.status(201).json(await createAdvisoryService(req.user, req.body)))
);

router.post(
  '/:id/confirm',
  verifyToken,
  validate(advisoryIdSchema),
  handle(async (req, res) => res.json(await confirmAdvisoryService(req.params.id, req.user)))
);

router.post(
  '/:id/dispute',
  verifyToken,
  validate(advisoryIdSchema),
  handle(async (req, res) => res.json(await disputeAdvisoryService(req.params.id, req.user)))
);

router.put(
  '/:id/verify',
  verifyToken,
  verifyAdmin,
  validate(advisoryIdSchema),
  handle(async (req, res) => res.json(await verifyAdvisoryService(req.params.id)))
);

router.delete(
  '/:id',
  verifyToken,
  validate(advisoryIdSchema),
  handle(async (req, res) => {
    await deleteAdvisoryService(req.params.id, req.user);
    res.json({ success: true });
  })
);

export default router;
