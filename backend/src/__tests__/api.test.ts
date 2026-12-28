import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { InMemoryMatchRepository } from '../repositories/matchRepository.js';

describe('Era da Inovação Companion API', () => {
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    const repo = new InMemoryMatchRepository(true);
    await repo.init();
    app = createApp(repo);
  });

  it('GET /api/health returns ok status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /api/catalog returns complete game catalog', async () => {
    const res = await request(app).get('/api/catalog');
    expect(res.status).toBe(200);
    expect(res.body.terrains).toHaveLength(7);
    expect(res.body.factions).toHaveLength(12);
    expect(res.body.palaces).toHaveLength(17);
    expect(res.body.innovations).toHaveLength(18);
    expect(res.body.sciences).toHaveLength(4);
    expect(res.body.bookActions).toHaveLength(6);
    expect(res.body.roundScorings).toHaveLength(12);
    expect(res.body.roundScorings[0].phaseThreeBonusPt).toBeTruthy();
    expect(res.body.bonusCards).toHaveLength(10);
    expect(res.body.bonusCards[0].incomeSummary).toBeTruthy();
  });

  it('supports full CRUD for /api/matches and computes /api/matches/stats', async () => {
    const initialList = await request(app).get('/api/matches');
    expect(initialList.status).toBe(200);
    expect(initialList.body.length).toBe(3);

    const createRes = await request(app).post('/api/matches').send({
      title: 'Nova Partida Teste BGA',
      bgaTableId: '600001234',
      mode: 'realtime',
      status: 'active',
      playerCount: 4,
      currentRound: 1,
      factionId: 'blessed',
      terrainId: 'plains',
      palaceId: 'palace-1',
      roundScoringIds: ['rs-workshop', 'rs-school'],
      targetInnovationIds: ['deus-ex-machina'],
    });
    expect(createRes.status).toBe(201);
    const id = createRes.body.id as string;

    const patchRes = await request(app).patch(`/api/matches/${id}`).send({
      status: 'completed',
      finalVp: 185,
      placement: 1,
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.status).toBe('completed');
    expect(patchRes.body.finalVp).toBe(185);

    const statsRes = await request(app).get('/api/matches/stats');
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.completedCount).toBe(3);
    expect(statsRes.body.winsCount).toBe(2);
    expect(statsRes.body.bestVp).toBe(185);

    const delRes = await request(app).delete(`/api/matches/${id}`);
    expect(delRes.status).toBe(204);

    const notFoundRes = await request(app).get(`/api/matches/${id}`);
    expect(notFoundRes.status).toBe(404);
  });

  it('executes /api/tools/* endpoints cleanly', async () => {
    const powerRes = await request(app).post('/api/tools/power-cycle').send({
      bowl1: 2,
      bowl2: 4,
      bowl3: 1,
      passiveGain: 3,
      burnCount: 1,
    });
    expect(powerRes.status).toBe(200);
    expect(powerRes.body.vpCost).toBe(2);

    const draftRes = await request(app).post('/api/tools/draft-analyze').send({
      candidates: [{ factionId: 'felines', terrainId: 'desert', palaceId: 'palace-5' }],
      roundScoringIds: ['rs-city'],
      availableInnovationIds: ['league-of-cities'],
      opponentTerrainIds: ['plains'],
      playerCount: 4,
    });
    expect(draftRes.status).toBe(200);
    expect(draftRes.body.rankedCandidates).toHaveLength(1);

    const poolDraftRes = await request(app).post('/api/tools/draft-analyze').send({
      autoGenerateFromPool: true,
      availableFactionIds: ['blessed', 'philosophers'],
      availableTerrainIds: ['plains', 'forest'],
      availablePalaceIds: ['palace-6', 'palace-16'],
      opponentFactionIds: [],
      opponentTerrainIds: ['lake'],
      opponentPalaceIds: [],
      roundScoringIds: ['rs-school', 'rs-innovation'],
      roundScienceIds: ['banking', 'law', 'engineering', 'medicine'],
      availableInnovationIds: ['libraries'],
      availableBookActionIds: ['ba-science'],
      availableBonusCardIds: ['rb-spade-book'],
      playerCount: 4,
      draftPosition: 1,
    });
    expect(poolDraftRes.status).toBe(200);
    expect(poolDraftRes.body.totalCombinationsEvaluated).toBe(8);
    expect(poolDraftRes.body.rankedCandidates[0].recommendedBonusCard?.id).toBe('rb-spade-book');
    expect(poolDraftRes.body.draftOrder).toHaveLength(16);
    expect(poolDraftRes.body.draftOrder.map((s: { seat: number }) => s.seat)).toEqual([4, 3, 2, 1, 1, 2, 3, 4, 4, 3, 2, 1, 1, 2, 3, 4]);
    expect(poolDraftRes.body.nextPickRecommendation).toBeDefined();

    const endRes = await request(app).post('/api/tools/endgame-projection').send({
      players: [
        {
          id: 'p1',
          name: 'Eu',
          isMe: true,
          currentVp: 120,
          sciences: { banking: 4, law: 2, engineering: 5, medicine: 1 },
          largestNetworkSize: 8,
          leftoverCoins: 5,
          leftoverTools: 0,
          leftoverScholars: 0,
          leftoverBooks: 0,
          leftoverPowerBowl3: 0,
          bonusEndGameVp: 2,
        },
      ],
    });
    expect(endRes.status).toBe(200);
    expect(endRes.body.standings[0].areaVp).toBe(18);

    const recRes = await request(app).post('/api/tools/recommend-moves').send({
      currentRound: 2,
      roundScoringId: 'rs-school',
      factionId: 'philosophers',
      palaceId: 'palace-6',
      homeTerrainId: 'forest',
      resources: {
        coins: 10,
        tools: 5,
        scholars: 1,
        books: 3,
        bowl1: 2,
        bowl2: 4,
        bowl3: 4,
        spadeCostTools: 3,
        innovationsOwnedCount: 0,
        homeTerrainId: 'forest',
      },
      boardState: {
        hasPalaceBuilt: false,
        workshopsOnBoard: 2,
        guildsOnBoard: 1,
        schoolsOnBoard: 0,
        hasAdjacentOpponent: true,
        cheapestOpenHexSpades: 1,
        canFoundCityWithBuild: false,
        contestedPowerAction: true,
        powerActionsAvailable: { spades2: true, spades1: true, tools2: true, coins7: true, bridge: true },
        passBonusVpEstimate: 2,
        scienceMajorityGap1: false,
        networkMajorityContested: false,
      },
    });
    expect(recRes.status).toBe(200);
    expect(recRes.body.bestMove).toBeDefined();
    expect(recRes.body.bestMove.whyBestSummary).toBeTruthy();
    expect(recRes.body.bestMove.blockability).toBeTruthy();
    expect(typeof recRes.body.bestMove.priorityScore).toBe('number');
    expect(Array.isArray(recRes.body.roundSequencePlan)).toBe(true);

    const badRecRes = await request(app).post('/api/tools/recommend-moves').send({ currentRound: 99 });
    expect(badRecRes.status).toBe(400);

    const incomeRes = await request(app).post('/api/tools/phase-income').send({
      palaceId: 'palace-6',
      currentRound: 2,
      selectedBonusCardId: 'bc-tools',
      resources: {
        coins: 5,
        tools: 1,
        scholars: 0,
        books: 0,
        bowl1: 4,
        bowl2: 4,
        bowl3: 0,
        spadeCostTools: 3,
        innovationsOwnedCount: 0,
        homeTerrainId: 'forest',
      },
      boardState: {
        hasPalaceBuilt: true,
        workshopsOnBoard: 2,
        guildsOnBoard: 1,
        schoolsOnBoard: 1,
        hasAdjacentOpponent: true,
        cheapestOpenHexSpades: 1,
        canFoundCityWithBuild: false,
        contestedPowerAction: false,
        powerActionsAvailable: { spades2: false, spades1: true, tools2: true, coins7: true, bridge: true },
        passBonusVpEstimate: 2,
        scienceMajorityGap1: false,
        networkMajorityContested: false,
      },
      extraIncome: { coins: 0, tools: 0, scholars: 0, books: 0, power: 0 },
    });
    expect(incomeRes.status).toBe(200);
    expect(incomeRes.body.nextRound).toBe(3);
    expect(incomeRes.body.addedTools).toBe(5);

    const parseRes = await request(app).post('/api/tools/parse-bga-log').send({
      text: 'Rodada 3 - Marina_BR pegou 7 moedas\n1º Luís 168 PV',
      myPlayerName: 'Luís',
    });
    expect(parseRes.status).toBe(200);
    expect(parseRes.body.detectedRound).toBe(3);
    expect(parseRes.body.blockedPowerActions).toContain('coins7');
    expect(parseRes.body.detectedFinalVp).toBe(168);
  });
});
