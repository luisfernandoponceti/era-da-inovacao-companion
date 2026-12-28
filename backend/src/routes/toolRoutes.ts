import { Router } from 'express';
import {
  analyzeDraftSynergy,
  applyPhaseOneIncome,
  calculateEndGameProjection,
  parseBgaPastedText,
  recommendBestMoves,
  simulatePowerCycle,
  simulateRoundPlan,
} from '../domain/calculators.js';
import {
  bestMoveSchema,
  draftAnalysisSchema,
  endGameProjectionSchema,
  parseBgaLogSchema,
  phaseOneIncomeSchema,
  powerCycleSchema,
  roundPlanSchema,
} from '../validators/schemas.js';

export function createToolRouter(): Router {
  const router = Router();

  router.post('/power-cycle', (req, res) => {
    const parsed = powerCycleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Parâmetros de poder inválidos.', details: parsed.error.flatten() });
      return;
    }
    res.json(simulatePowerCycle(parsed.data));
  });

  router.post('/round-plan', (req, res) => {
    const parsed = roundPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Plano de rodada inválido.', details: parsed.error.flatten() });
      return;
    }
    res.json(simulateRoundPlan(parsed.data));
  });

  router.post('/draft-analyze', (req, res) => {
    const parsed = draftAnalysisSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dados de draft inválidos.', details: parsed.error.flatten() });
      return;
    }
    res.json(analyzeDraftSynergy(parsed.data));
  });

  router.post('/endgame-projection', (req, res) => {
    const parsed = endGameProjectionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dados de projeção final inválidos.', details: parsed.error.flatten() });
      return;
    }
    res.json(calculateEndGameProjection(parsed.data));
  });

  router.post('/recommend-moves', (req, res) => {
    const parsed = bestMoveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Estado de partida inválido.', details: parsed.error.flatten() });
      return;
    }
    res.json(recommendBestMoves(parsed.data));
  });

  router.post('/phase-income', (req, res) => {
    const parsed = phaseOneIncomeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dados de renda inválidos.', details: parsed.error.flatten() });
      return;
    }
    res.json(applyPhaseOneIncome(parsed.data));
  });

  router.post('/parse-bga-log', (req, res) => {
    const parsed = parseBgaLogSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Texto de log inválido.', details: parsed.error.flatten() });
      return;
    }
    res.json(parseBgaPastedText(parsed.data.text, parsed.data.myPlayerName));
  });

  return router;
}
