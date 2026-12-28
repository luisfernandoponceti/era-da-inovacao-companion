import { Router } from 'express';
import type { MatchRepository } from '../repositories/matchRepository.js';
import { createMatchSchema, updateMatchSchema } from '../validators/schemas.js';

export function createMatchRouter(repository: MatchRepository): Router {
  const router = Router();

  router.get('/stats', async (_req, res, next) => {
    try {
      const stats = await repository.getStats();
      res.json(stats);
    } catch (err) {
      next(err);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const mode = typeof req.query.mode === 'string' ? req.query.mode : undefined;
      const matches = await repository.list({ status, mode });
      res.json(matches);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const match = await repository.getById(id);
      if (!match) {
        res.status(404).json({ error: 'Partida não encontrada.' });
        return;
      }
      res.json(match);
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const parsed = createMatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Dados inválidos.', details: parsed.error.flatten() });
        return;
      }
      const created = await repository.create(parsed.data);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const parsed = updateMatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Dados inválidos.', details: parsed.error.flatten() });
        return;
      }
      const updated = await repository.update(id, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Partida não encontrada.' });
        return;
      }
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const removed = await repository.delete(id);
      if (!removed) {
        res.status(404).json({ error: 'Partida não encontrada.' });
        return;
      }
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
