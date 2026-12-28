import { Router } from 'express';
import { GAME_CATALOG } from '../domain/gameCatalog.js';

export function createCatalogRouter(): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(GAME_CATALOG);
  });

  return router;
}
