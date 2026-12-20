import { Router } from 'express';
import {
  listEntities,
  filterEntities,
  getEntity,
  createEntity,
  updateEntity,
  deleteEntity,
} from '../services/entity.service.js';
import { asyncHandler } from '../utils/apiError.js';
import { optionalAuth, requireAuth } from '../middlewares/auth.js';

const router = Router();

router.use(optionalAuth);

router.get(
  '/:entityName/list',
  asyncHandler(async (req, res) => {
    const { sort, limit } = req.query;
    const data = await listEntities(req.params.entityName, sort, parseInt(limit || '50', 10), req.user);
    res.json(data);
  })
);

router.post(
  '/:entityName/filter',
  asyncHandler(async (req, res) => {
    const { criteria, sort, limit } = req.body;
    const data = await filterEntities(
      req.params.entityName,
      criteria || req.body,
      sort || req.query.sort,
      parseInt(limit || req.query.limit || '50', 10),
      req.user
    );
    res.json(data);
  })
);

router.get(
  '/:entityName/:id',
  asyncHandler(async (req, res) => {
    const data = await getEntity(req.params.entityName, req.params.id, req.user);
    res.json(data);
  })
);

router.post(
  '/:entityName',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = await createEntity(req.params.entityName, req.body, req.user);
    res.status(201).json(data);
  })
);

router.patch(
  '/:entityName/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = await updateEntity(req.params.entityName, req.params.id, req.body, req.user);
    res.json(data);
  })
);

router.delete(
  '/:entityName/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = await deleteEntity(req.params.entityName, req.params.id, req.user);
    res.json(data);
  })
);

export default router;
