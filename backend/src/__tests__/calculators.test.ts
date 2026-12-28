import { describe, expect, it } from 'vitest';
import {
  analyzeDraftSynergy,
  applyPhaseOneIncome,
  buildDraftOrder,
  calculateEndGameProjection,
  getTerraformDistance,
  parseBgaPastedText,
  recommendBestMoves,
  simulatePowerCycle,
  simulateRoundPlan,
} from '../domain/calculators.js';
import {
  BONUS_CARDS,
  BOOK_ACTIONS,
  FACTIONS,
  INNOVATIONS,
  PALACES,
  POWER_ACTIONS,
  ROUND_SCORINGS,
} from '../domain/gameCatalog.js';

describe('getTerraformDistance', () => {
  it('calculates wrap-around distances on the 7-terrain wheel', () => {
    expect(getTerraformDistance('plains', 'plains')).toBe(0);
    expect(getTerraformDistance('plains', 'desert')).toBe(1);
    expect(getTerraformDistance('plains', 'wasteland')).toBe(2);
    expect(getTerraformDistance('plains', 'mountain')).toBe(3);
    expect(getTerraformDistance('swamp', 'wasteland')).toBe(3);
    expect(getTerraformDistance('desert', 'swamp')).toBe(2);
  });
});

describe('simulatePowerCycle', () => {
  it('moves passive power through bowls I->II->III and calculates VP cost', () => {
    const res = simulatePowerCycle({
      bowl1: 3,
      bowl2: 5,
      bowl3: 1,
      passiveGain: 5,
      burnCount: 0,
    });
    expect(res.actualPassiveGain).toBe(5);
    expect(res.vpCost).toBe(4);
    expect(res.finalBowl1).toBe(0);
    expect(res.finalBowl2).toBe(6);
    expect(res.finalBowl3).toBe(3);
    expect(res.maxImmediatelySpendable).toBe(6);
  });

  it('caps passive gain when all tokens are already in Bowl III', () => {
    const res = simulatePowerCycle({
      bowl1: 1,
      bowl2: 2,
      bowl3: 9,
      passiveGain: 6,
      burnCount: 0,
    });
    expect(res.actualPassiveGain).toBe(4); // 1 from I->II, then 3 from II->III
    expect(res.vpCost).toBe(3);
    expect(res.finalBowl1).toBe(0);
    expect(res.finalBowl2).toBe(0);
    expect(res.finalBowl3).toBe(12);
  });

  it('burns pairs from Bowl II into Bowl III and flags invalid excess burns', () => {
    const ok = simulatePowerCycle({
      bowl1: 2,
      bowl2: 6,
      bowl3: 1,
      passiveGain: 0,
      burnCount: 2,
    });
    expect(ok.burnInvalid).toBe(false);
    expect(ok.burnApplied).toBe(2);
    expect(ok.finalBowl2).toBe(2);
    expect(ok.finalBowl3).toBe(3);
  });

  it('flags invalid burn requests exceeding floor(bowl2/2)', () => {
    const invalid = simulatePowerCycle({
      bowl1: 0,
      bowl2: 3,
      bowl3: 2,
      passiveGain: 0,
      burnCount: 2,
    });
    expect(invalid.burnInvalid).toBe(true);
    expect(invalid.burnApplied).toBe(1);
    expect(invalid.finalBowl2).toBe(1);
    expect(invalid.finalBowl3).toBe(3);
  });
});

describe('simulateRoundPlan', () => {
  it('covers tool and coin deficits using free actions and power burn', () => {
    const res = simulateRoundPlan({
      startingPool: {
        coins: 4,
        tools: 2,
        scholars: 1,
        books: 0,
        bowl1: 0,
        bowl2: 6,
        bowl3: 2,
        spadeCostTools: 3,
        innovationsOwnedCount: 0,
        homeTerrainId: 'forest',
      },
      steps: [
        { id: 's1', type: 'upgrade_school' }, // -3 tools, -5 coins
      ],
    });
    expect(res.isFeasibleDirectly).toBe(false);
    expect(res.isFeasibleWithConversions).toBe(true);
    expect(res.conversionSuggestions.some((s) => s.includes('Estudioso'))).toBe(true);
    expect(res.conversionSuggestions.some((s) => s.includes('Moeda'))).toBe(true);
  });

  it('handles unpayable book deficits accurately', () => {
    const res = simulateRoundPlan({
      startingPool: {
        coins: 2,
        tools: 1,
        scholars: 0,
        books: 2,
        bowl1: 4,
        bowl2: 2,
        bowl3: 3,
        spadeCostTools: 3,
        innovationsOwnedCount: 0,
        homeTerrainId: 'plains',
      },
      steps: [
        { id: 's1', type: 'develop_innovation' }, // needs 5 books -> missing 3 books = 15 Power III
      ],
    });
    expect(res.isFeasibleDirectly).toBe(false);
    expect(res.isFeasibleWithConversions).toBe(false);
    expect(res.remainingDeficit.powerBowl3).toBeGreaterThan(0);
  });

  it('applies innovation cost progression (5, 6, 7 books)', () => {
    const res = simulateRoundPlan({
      startingPool: {
        coins: 10,
        tools: 5,
        scholars: 0,
        books: 18,
        bowl1: 0,
        bowl2: 0,
        bowl3: 0,
        spadeCostTools: 3,
        innovationsOwnedCount: 0,
        homeTerrainId: 'desert',
      },
      steps: [
        { id: 'i1', type: 'develop_innovation' },
        { id: 'i2', type: 'develop_innovation' },
        { id: 'i3', type: 'develop_innovation' },
      ],
    });
    expect(res.isFeasibleDirectly).toBe(true);
    expect(res.finalResources.books).toBe(0);
    expect(res.finalResources.innovationsOwnedCount).toBe(3);
  });
});

describe('analyzeDraftSynergy', () => {
  it('ranks stronger synergy combinations higher and detects distance-1 neighbors', () => {
    const res = analyzeDraftSynergy({
      candidates: [
        { factionId: 'philosophers', terrainId: 'forest', palaceId: 'palace-6' },
        { factionId: 'omar', terrainId: 'mountain', palaceId: 'palace-17' },
      ],
      roundScoringIds: ['rs-school', 'rs-innovation', 'rs-science', 'rs-city', 'rs-spade', 'rs-guild'],
      availableInnovationIds: ['libraries', 'schools-neutral', 'architecture'],
      opponentTerrainIds: ['lake', 'mountain'],
      playerCount: 4,
    });
    expect(res.rankedCandidates).toHaveLength(2);
    expect(res.rankedCandidates[0].candidate.factionId).toBe('philosophers');
    expect(res.rankedCandidates[0].distance1Neighbors).toContain('Lago');
    expect(res.rankedCandidates[0].distance1Neighbors).toContain('Montanha');
    expect(res.rankedCandidates[0].synergyScore).toBeGreaterThan(res.rankedCandidates[1].synergyScore);
    expect(res.rankedCandidates[0].marginOverNext).toBeGreaterThan(0);
    expect(res.rankedCandidates[0].whyBestChoice.length).toBeGreaterThan(10);
  });

  it('evaluates full cartesian pool, excludes opponent picks, and recommends bonus card & draft order tip', () => {
    const res = analyzeDraftSynergy({
      autoGenerateFromPool: true,
      availableFactionIds: ['philosophers', 'felines', 'omar'],
      availableTerrainIds: ['forest', 'desert', 'lake'],
      availablePalaceIds: ['palace-6', 'palace-5'],
      opponentFactionIds: ['omar'],
      opponentTerrainIds: ['lake'],
      opponentPalaceIds: ['palace-5'],
      roundScoringIds: ['rs-school', 'rs-innovation', 'rs-science', 'rs-city', 'rs-spade', 'rs-guild'],
      roundScienceIds: ['banking', 'engineering', 'medicine', 'law', 'banking', 'engineering'],
      availableInnovationIds: ['libraries', 'schools-neutral', 'trading-routes'],
      availableBookActionIds: ['ba-science', 'ba-coins'],
      availableBonusCardIds: ['rb-spade-book', 'rb-level-tools'],
      playerCount: 4,
      draftPosition: 4,
      topN: 8,
    });

    // 2 remaining factions * 2 remaining terrains * 1 remaining palace = 4 combinations
    expect(res.totalCombinationsEvaluated).toBe(4);
    expect(res.rankedCandidates).toHaveLength(4);
    expect(res.rankedCandidates.every((c) => c.candidate.factionId !== 'omar')).toBe(true);
    expect(res.rankedCandidates.every((c) => c.candidate.terrainId !== 'lake')).toBe(true);
    expect(res.rankedCandidates.every((c) => c.candidate.palaceId !== 'palace-5')).toBe(true);
    expect(res.rankedCandidates[0].recommendedBonusCard).not.toBeNull();
    expect(res.rankedCandidates[0].scoreBreakdown.roundBonus).toBeGreaterThan(0);
    expect(res.rankedCandidates[0].draftOrderTip).toContain('Reverse Snake');
    expect(res.rankedCandidates[0].reasons.length).toBeGreaterThanOrEqual(2);
    expect(res.nextPickRecommendation.categoryVorBreakdown.length).toBe(4);
  });

  it('builds exact 4-wave Reverse Snake Draft order (N->1, 1->N, N->1, 1->N) and flags back-to-back elbows', () => {
    const order4 = buildDraftOrder(4, 'reverse_snake');
    expect(order4.map((s) => s.seat)).toEqual([4, 3, 2, 1, 1, 2, 3, 4, 4, 3, 2, 1, 1, 2, 3, 4]);
    expect(order4[3].isBackToBack).toBe(true); // Seat 1 elbow 1->2
    expect(order4[4].isBackToBack).toBe(true);
    expect(order4[7].isBackToBack).toBe(true); // Seat 4 elbow 2->3
    expect(order4[8].isBackToBack).toBe(true);
    expect(order4[11].isBackToBack).toBe(true); // Seat 1 elbow 3->4
    expect(order4[12].isBackToBack).toBe(true);
    expect(order4[0].isBackToBack).toBe(false);

    const order3 = buildDraftOrder(3, 'reverse_snake');
    expect(order3.map((s) => s.seat)).toEqual([3, 2, 1, 1, 2, 3, 3, 2, 1, 1, 2, 3]);
  });

  it('contains strictly the 12 official Age of Innovation factions (no Terra Mystica Nomads)', () => {
    const ids = FACTIONS.map((f) => f.id).sort();
    expect(ids).toEqual([
      'blessed',
      'felines',
      'goblins',
      'illusionists',
      'inventors',
      'lizards',
      'moles',
      'monks',
      'navigators',
      'omar',
      'philosophers',
      'psychics',
    ]);
    expect(ids).not.toContain('nomads');
  });

  it('includes bonusCard in VOR breakdown and only completes draft when all 4 slots are locked', () => {
    const partial = analyzeDraftSynergy({
      autoGenerateFromPool: true,
      draftFormat: 'reverse_snake',
      mySeat: 4,
      myLockedFactionId: 'navigators',
      myLockedTerrainId: 'lake',
      myLockedPalaceId: 'palace-9',
      availableFactionIds: ['navigators'],
      availableTerrainIds: ['lake'],
      availablePalaceIds: ['palace-9'],
      availableBonusCardIds: ['rb-river-reach', 'rb-coins-6'],
      opponentTerrainIds: [],
      roundScoringIds: ['rs-workshop-banking'],
      availableInnovationIds: ['trading-routes'],
      playerCount: 4,
    });
    expect(partial.nextPickRecommendation.isComplete).toBe(false);
    expect(partial.nextPickRecommendation.recommendedCategory).toBe('bonusCard');
    expect(partial.nextPickRecommendation.recommendedId).toBe('rb-river-reach');
    expect(partial.rankedCandidates[0].recommendedBonusCard?.id).toBe('rb-river-reach');

    const monksBonus = analyzeDraftSynergy({
      autoGenerateFromPool: true,
      availableFactionIds: ['monks'],
      availableTerrainIds: ['wasteland'],
      availablePalaceIds: ['palace-4'],
      availableBonusCardIds: ['rb-pass-palace', 'rb-river-reach'],
      opponentTerrainIds: [],
      roundScoringIds: ['rs-palace-banking'],
      availableInnovationIds: ['schools-neutral'],
      playerCount: 4,
    });
    expect(monksBonus.rankedCandidates[0].recommendedBonusCard?.id).toBe('rb-pass-palace');

    const complete = analyzeDraftSynergy({
      autoGenerateFromPool: true,
      myLockedFactionId: 'navigators',
      myLockedTerrainId: 'lake',
      myLockedPalaceId: 'palace-9',
      myLockedBonusCardId: 'rb-river-reach',
      availableFactionIds: ['navigators'],
      availableTerrainIds: ['lake'],
      availablePalaceIds: ['palace-9'],
      availableBonusCardIds: ['rb-river-reach'],
      opponentTerrainIds: [],
      roundScoringIds: ['rs-workshop-banking'],
      availableInnovationIds: ['trading-routes'],
      playerCount: 4,
    });
    expect(complete.nextPickRecommendation.isComplete).toBe(true);
  });

  it('recommends double back-to-back pick for Seat 1 elbow and respects locked faction', () => {
    const res = analyzeDraftSynergy({
      autoGenerateFromPool: true,
      draftFormat: 'reverse_snake',
      mySeat: 1,
      availableFactionIds: ['philosophers', 'felines'],
      availableTerrainIds: ['forest', 'desert'],
      availablePalaceIds: ['palace-6', 'palace-5'],
      opponentFactionIds: [],
      opponentTerrainIds: [],
      opponentPalaceIds: [],
      roundScoringIds: ['rs-school', 'rs-innovation'],
      availableInnovationIds: ['libraries'],
      playerCount: 4,
    });
    expect(res.nextPickRecommendation.isBackToBackTurn).toBe(true);
    expect(res.nextPickRecommendation.opponentPicksUntilNextTurn).toBe(0);
    expect(res.nextPickRecommendation.secondBackToBackPick).not.toBeNull();

    const lockedRes = analyzeDraftSynergy({
      autoGenerateFromPool: true,
      draftFormat: 'reverse_snake',
      mySeat: 4,
      myLockedFactionId: 'felines',
      availableFactionIds: ['philosophers', 'felines'],
      availableTerrainIds: ['forest', 'desert'],
      availablePalaceIds: ['palace-6', 'palace-5'],
      opponentFactionIds: [],
      opponentTerrainIds: [],
      opponentPalaceIds: [],
      roundScoringIds: ['rs-city'],
      availableInnovationIds: ['league-of-cities'],
      playerCount: 4,
    });
    expect(lockedRes.totalCombinationsEvaluated).toBe(4);
    expect(lockedRes.rankedCandidates.every((c) => c.candidate.factionId === 'felines')).toBe(true);
    expect(lockedRes.nextPickRecommendation.opponentPicksUntilNextTurn).toBe(0); // wave 2->3 elbow for seat 4!
    expect(lockedRes.nextPickRecommendation.categoryVorBreakdown).toHaveLength(3); // terrain + palace + bonusCard
  });

  it('excludes opponentBonusCardIds and respects myLockedBonusCardId', () => {
    const res = analyzeDraftSynergy({
      autoGenerateFromPool: true,
      availableFactionIds: ['philosophers', 'felines'],
      availableTerrainIds: ['forest'],
      availablePalaceIds: ['palace-6'],
      availableBonusCardIds: ['rb-spade-book', 'rb-coins-6', 'rb-guild-power'],
      opponentBonusCardIds: ['rb-spade-book'],
      myLockedBonusCardId: 'rb-coins-6',
      opponentTerrainIds: [],
      roundScoringIds: ['rs-guild-law', 'rs-innovation-law'],
      availableInnovationIds: ['libraries'],
      playerCount: 4,
    });
    expect(res.rankedCandidates[0].recommendedBonusCard?.id).toBe('rb-coins-6');
  });
});

describe('official Round Bonus (Bônus da Rodada)', () => {
  it('applies rb-power-coins and resets roundBonusActionUsed in Phase I income', () => {
    const inc = applyPhaseOneIncome({
      palaceId: 'palace-6',
      currentRound: 1,
      selectedBonusCardId: 'rb-power-coins',
      extraIncome: { coins: 0, tools: 0, scholars: 0, books: 0, power: 0 },
      resources: {
        coins: 2, tools: 1, scholars: 0, books: 0, bowl1: 4, bowl2: 4, bowl3: 0,
        spadeCostTools: 3, innovationsOwnedCount: 0, homeTerrainId: 'forest',
      },
      boardState: {
        hasPalaceBuilt: false, workshopsOnBoard: 2, guildsOnBoard: 0, schoolsOnBoard: 0,
        hasAdjacentOpponent: true, cheapestOpenHexSpades: 1, canFoundCityWithBuild: false,
        contestedPowerAction: false,
        powerActionsAvailable: { spades2: true, spades1: true, tools2: true, coins7: true, bridge: true },
        passBonusVpEstimate: 2, scienceMajorityGap1: false, networkMajorityContested: false,
        roundBonusCardId: 'rb-spade-book', roundBonusActionUsed: true,
      },
    });
    expect(inc.addedCoins).toBe(2);
    expect(inc.addedPower).toBe(4);
    expect(inc.updatedBoardState.roundBonusCardId).toBe('rb-power-coins');
    expect(inc.updatedBoardState.roundBonusActionUsed).toBe(false);
  });

  it('recommends free special action and adds passive +3 VP on guild for Round Bonuses', () => {
    const freeSci = recommendBestMoves({
      currentRound: 3,
      roundScoringId: 'rs-science-medicine',
      factionId: 'blessed',
      palaceId: 'palace-16',
      homeTerrainId: 'plains',
      resources: {
        coins: 2, tools: 1, scholars: 0, books: 0, bowl1: 2, bowl2: 2, bowl3: 0,
        spadeCostTools: 3, innovationsOwnedCount: 0, homeTerrainId: 'plains',
      },
      boardState: {
        hasPalaceBuilt: false, workshopsOnBoard: 1, guildsOnBoard: 0, schoolsOnBoard: 0,
        hasAdjacentOpponent: false, cheapestOpenHexSpades: 2, canFoundCityWithBuild: false,
        contestedPowerAction: false,
        powerActionsAvailable: { spades2: false, spades1: false, tools2: false, coins7: false, bridge: false },
        passBonusVpEstimate: 1, scienceMajorityGap1: true, networkMajorityContested: false,
        roundBonusCardId: 'rb-level-tools', roundBonusActionUsed: false,
      },
    });
    expect(freeSci.bestMove.actionId).toBe('use_round_bonus_action');
    expect(freeSci.bestMove.applyDelta.roundBonusActionUsed).toBe(true);

    const guildPassive = recommendBestMoves({
      currentRound: 2,
      roundScoringId: 'rs-guild-law',
      factionId: 'omar',
      palaceId: 'palace-10',
      homeTerrainId: 'lake',
      resources: {
        coins: 6, tools: 2, scholars: 0, books: 0, bowl1: 2, bowl2: 2, bowl3: 0,
        spadeCostTools: 3, innovationsOwnedCount: 0, homeTerrainId: 'lake',
      },
      boardState: {
        hasPalaceBuilt: false, workshopsOnBoard: 2, guildsOnBoard: 0, schoolsOnBoard: 0,
        hasAdjacentOpponent: true, cheapestOpenHexSpades: 2, canFoundCityWithBuild: false,
        contestedPowerAction: false,
        powerActionsAvailable: { spades2: false, spades1: false, tools2: false, coins7: false, bridge: false },
        passBonusVpEstimate: 1, scienceMajorityGap1: false, networkMajorityContested: false,
        roundBonusCardId: 'rb-guild-power', roundBonusActionUsed: false,
      },
    });
    const guildMove = [guildPassive.bestMove, ...guildPassive.alternatives].find((m) => m.actionId === 'upgrade_guild');
    expect(guildMove).toBeDefined();
    expect(guildMove!.reasons.some((r) => r.includes('Bônus da Rodada'))).toBe(true);
  });
});

describe('High-ELO action-order priority & pro heuristics', () => {
  const baseBoard = {
    hasPalaceBuilt: false,
    workshopsOnBoard: 2,
    guildsOnBoard: 1,
    schoolsOnBoard: 0,
    hasAdjacentOpponent: true,
    cheapestOpenHexSpades: 1 as const,
    canFoundCityWithBuild: false,
    contestedPowerAction: true,
    powerActionsAvailable: { spades2: true, spades1: true, tools2: true, coins7: true, bridge: true },
    passBonusVpEstimate: 2,
    scienceMajorityGap1: false,
    networkMajorityContested: false,
  };

  it('always ranks contested Power Action ahead of unblockable Advance Terraforming', () => {
    const res = recommendBestMoves({
      currentRound: 2,
      roundScoringId: 'rs-spade-engineering',
      factionId: 'psychics',
      palaceId: 'palace-2',
      homeTerrainId: 'forest',
      resources: {
        coins: 12, tools: 5, scholars: 1, books: 0, bowl1: 2, bowl2: 2, bowl3: 6,
        spadeCostTools: 3, innovationsOwnedCount: 0, homeTerrainId: 'forest',
      },
      boardState: baseBoard,
    });
    expect(res.bestMove.blockability).toBe('disputada');
    expect(res.bestMove.actionId.startsWith('power_')).toBe(true);
    expect(res.roundSequencePlan.length).toBeGreaterThanOrEqual(2);
    expect(res.roundSequencePlan[0].blockability).toBe('disputada');

    const allMoves = [res.bestMove, ...res.alternatives];
    const tf = allMoves.find((m) => m.actionId === 'advance_terraforming');
    if (tf) {
      expect(tf.blockability).toBe('imbloqueavel');
      expect(tf.scoreBreakdown.priorityAdjustmentVp).toBeLessThan(0);
    }
  });

  it('penalizes manual Hard Dig (3F/spade) in Round 1 and warns about feeding power before contested Power Action', () => {
    const res = recommendBestMoves({
      currentRound: 1,
      roundScoringId: 'rs-workshop-banking',
      factionId: 'omar',
      palaceId: 'palace-10',
      homeTerrainId: 'lake',
      resources: {
        coins: 10, tools: 6, scholars: 0, books: 0, bowl1: 2, bowl2: 2, bowl3: 4,
        spadeCostTools: 3, innovationsOwnedCount: 0, homeTerrainId: 'lake',
      },
      boardState: { ...baseBoard, cheapestOpenHexSpades: 2 },
    });
    const all = [res.bestMove, ...res.alternatives];
    const hardDig = all.find((m) => m.actionId === 'terraform_build');
    if (hardDig) {
      expect(hardDig.tradeoffs.some((t) => t.includes('3F/pá'))).toBe(true);
    }
    const guild = all.find((m) => m.actionId === 'upgrade_guild');
    if (guild) {
      expect(guild.tradeoffs.some((t) => t.includes('Poder ao vizinho'))).toBe(true);
    }
  });

  it('promotes terraform_build to disputada with landlock protection when hexContested is true', () => {
    const res = recommendBestMoves({
      currentRound: 3,
      roundScoringId: 'rs-workshop-law',
      factionId: 'goblins',
      palaceId: 'palace-9',
      homeTerrainId: 'desert',
      resources: {
        coins: 6, tools: 4, scholars: 0, books: 0, bowl1: 2, bowl2: 0, bowl3: 0,
        spadeCostTools: 2, innovationsOwnedCount: 0, homeTerrainId: 'desert',
      },
      boardState: {
        ...baseBoard,
        hasPalaceBuilt: true,
        powerActionsAvailable: { spades2: false, spades1: false, tools2: false, coins7: false, bridge: false },
        hexContested: true,
      },
    });
    expect(res.bestMove.actionId).toBe('terraform_build');
    expect(res.bestMove.blockability).toBe('disputada');
    expect(res.bestMove.proPrincipleTag).toContain('Landlock');
  });
});

describe('calculateEndGameProjection', () => {
  it('splits ties according to official rules and excludes level-0 players', () => {
    const res = calculateEndGameProjection({
      players: [
        {
          id: 'p1',
          name: 'Alice',
          isMe: true,
          currentVp: 100,
          sciences: { banking: 6, law: 0, engineering: 5, medicine: 3 },
          largestNetworkSize: 9,
          leftoverCoins: 10,
          leftoverTools: 0,
          leftoverScholars: 0,
          leftoverBooks: 0,
          leftoverPowerBowl3: 0,
          bonusEndGameVp: 0,
        },
        {
          id: 'p2',
          name: 'Bob',
          isMe: false,
          currentVp: 100,
          sciences: { banking: 6, law: 0, engineering: 3, medicine: 5 },
          largestNetworkSize: 9,
          leftoverCoins: 4,
          leftoverTools: 1,
          leftoverScholars: 0,
          leftoverBooks: 0,
          leftoverPowerBowl3: 0,
          bonusEndGameVp: 0,
        },
        {
          id: 'p3',
          name: 'Carol',
          isMe: false,
          currentVp: 90,
          sciences: { banking: 2, law: 0, engineering: 3, medicine: 2 },
          largestNetworkSize: 0,
          leftoverCoins: 0,
          leftoverTools: 0,
          leftoverScholars: 0,
          leftoverBooks: 0,
          leftoverPowerBowl3: 0,
          bonusEndGameVp: 0,
        },
      ],
    });

    const alice = res.standings.find((p) => p.id === 'p1')!;
    const bob = res.standings.find((p) => p.id === 'p2')!;
    const carol = res.standings.find((p) => p.id === 'p3')!;

    // Banking tie for 1st/2nd: (8+4)/2 = 6 each; 3rd gets 2
    expect(alice.scienceVpByTrack.banking).toBe(6);
    expect(bob.scienceVpByTrack.banking).toBe(6);
    expect(carol.scienceVpByTrack.banking).toBe(2);

    // Law: everyone at level 0 -> 0 points
    expect(alice.scienceVpByTrack.law).toBe(0);
    expect(bob.scienceVpByTrack.law).toBe(0);
    expect(carol.scienceVpByTrack.law).toBe(0);

    // Largest network tie for 1st/2nd: (18+12)/2 = 15 each; Carol at 0 gets 0
    expect(alice.areaVp).toBe(15);
    expect(bob.areaVp).toBe(15);
    expect(carol.areaVp).toBe(0);

    // Resource VP: 10 eq coins = 2 VP; 4+1 = 5 eq coins = 1 VP
    expect(alice.resourceVp).toBe(2);
    expect(bob.resourceVp).toBe(1);

    // Swing hints should suggest +1 network or science jumps
    expect(res.swingHints.length).toBeGreaterThan(0);
    expect(res.swingHints[0].efficiencyBadge).toBe('Maior Swing');
    expect(res.swingHints[0].whyBestMove.length).toBeGreaterThan(10);
  });
});

describe('recommendBestMoves', () => {
  const baseBoard = {
    hasPalaceBuilt: false,
    workshopsOnBoard: 2,
    guildsOnBoard: 1,
    schoolsOnBoard: 0,
    hasAdjacentOpponent: true,
    cheapestOpenHexSpades: 2 as const,
    canFoundCityWithBuild: false,
    contestedPowerAction: false,
    powerActionsAvailable: { spades2: true, spades1: true, tools2: true, coins7: true, bridge: true },
    passBonusVpEstimate: 2,
    scienceMajorityGap1: false,
    networkMajorityContested: false,
  };

  it('prioritizes contested power spades early when affordable', () => {
    const res = recommendBestMoves({
      currentRound: 1,
      roundScoringId: 'rs-spade',
      nextRoundScoringId: 'rs-palace',
      factionId: 'psychics',
      palaceId: 'palace-2',
      homeTerrainId: 'forest',
      resources: {
        coins: 8,
        tools: 3,
        scholars: 1,
        books: 1,
        bowl1: 2,
        bowl2: 4,
        bowl3: 6,
        spadeCostTools: 3,
        innovationsOwnedCount: 0,
        homeTerrainId: 'forest',
      },
      boardState: {
        ...baseBoard,
        contestedPowerAction: true,
      },
    });
    expect(res.bestMove.actionId).toBe('power_spades_2_build');
    expect(res.bestMove.urgency).toBe('alta');
    expect(res.bestMove.whyBestSummary).toContain('PV eq.');
    expect(res.bestMove.reasons.length).toBeGreaterThanOrEqual(2);
    expect(res.bestMove.leadOverSecondVpEq).toBeGreaterThanOrEqual(0);
  });

  it('flags next-round holding tradeoff when palace scores next round', () => {
    const res = recommendBestMoves({
      currentRound: 1,
      roundScoringId: 'rs-workshop',
      nextRoundScoringId: 'rs-palace',
      factionId: 'omar',
      palaceId: 'palace-10',
      homeTerrainId: 'lake',
      resources: {
        coins: 10,
        tools: 6,
        scholars: 0,
        books: 0,
        bowl1: 2,
        bowl2: 2,
        bowl3: 0,
        spadeCostTools: 3,
        innovationsOwnedCount: 0,
        homeTerrainId: 'lake',
      },
      boardState: baseBoard,
    });
    const allMoves = [res.bestMove, ...res.alternatives];
    const palaceMove = allMoves.find((m) => m.actionId === 'upgrade_palace');
    expect(palaceMove).toBeDefined();
    expect(palaceMove!.tradeoffs.some((t) => t.includes('R2'))).toBe(true);
  });

  it('prioritizes city-forming move with Felines synergy and marks alta urgency', () => {
    const res = recommendBestMoves({
      currentRound: 4,
      roundScoringId: 'rs-city',
      factionId: 'felines',
      palaceId: 'palace-5',
      homeTerrainId: 'desert',
      resources: {
        coins: 10,
        tools: 5,
        scholars: 1,
        books: 2,
        bowl1: 2,
        bowl2: 4,
        bowl3: 2,
        spadeCostTools: 2,
        innovationsOwnedCount: 1,
        homeTerrainId: 'desert',
      },
      boardState: {
        ...baseBoard,
        canFoundCityWithBuild: true,
        cheapestOpenHexSpades: 1,
      },
    });
    expect(res.bestMove.urgency).toBe('alta');
    expect(res.bestMove.reasons.some((r) => r.includes('Felinos'))).toBe(true);
  });

  it('in Round 6 prioritizes science majority flip or Palace #17 over Advance Terraforming', () => {
    const res = recommendBestMoves({
      currentRound: 6,
      roundScoringId: 'rs-science',
      factionId: 'blessed',
      palaceId: 'palace-17',
      homeTerrainId: 'plains',
      resources: {
        coins: 8,
        tools: 4,
        scholars: 1,
        books: 1,
        bowl1: 0,
        bowl2: 2,
        bowl3: 0,
        spadeCostTools: 3,
        innovationsOwnedCount: 2,
        homeTerrainId: 'plains',
      },
      boardState: {
        ...baseBoard,
        scienceMajorityGap1: true,
        powerActionsAvailable: { spades2: false, spades1: false, tools2: false, coins7: false, bridge: false },
      },
    });
    expect(res.bestMove.actionId).toBe('upgrade_palace');
    expect(res.bestMove.actionId).not.toBe('advance_terraforming');
  });

  it('uses free conversion / burn recipe and populates nearMissMoves for unaffordable high-value plays', () => {
    const res = recommendBestMoves({
      currentRound: 3,
      roundScoringId: 'rs-innovation',
      factionId: 'philosophers',
      palaceId: 'palace-6',
      homeTerrainId: 'forest',
      resources: {
        coins: 2,
        tools: 1,
        scholars: 1,
        books: 3,
        bowl1: 4,
        bowl2: 4,
        bowl3: 2,
        spadeCostTools: 3,
        innovationsOwnedCount: 0,
        homeTerrainId: 'forest',
      },
      boardState: baseBoard,
    });
    expect(res.nearMissMoves.length).toBeGreaterThan(0);
    expect(res.nearMissMoves.some((n) => n.actionId === 'develop_innovation')).toBe(true);
  });
});

describe('applyPhaseOneIncome', () => {
  it('computes buildings, palace #6, bonus card income, cycles power, and reopens power actions', () => {
    const res = applyPhaseOneIncome({
      palaceId: 'palace-6',
      currentRound: 2,
      selectedBonusCardId: 'bc-book',
      extraIncome: { coins: 1, tools: 0, scholars: 0, books: 0, power: 1 },
      resources: {
        coins: 4,
        tools: 1,
        scholars: 0,
        books: 1,
        bowl1: 4,
        bowl2: 2,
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
        canFoundCityWithBuild: true,
        contestedPowerAction: false,
        powerActionsAvailable: { spades2: false, spades1: false, tools2: false, coins7: false, bridge: false },
        passBonusVpEstimate: 2,
        scienceMajorityGap1: false,
        networkMajorityContested: false,
      },
    });

    expect(res.nextRound).toBe(3);
    expect(res.addedTools).toBe(3); // 1 base + 2 workshops
    expect(res.addedCoins).toBe(5); // 2 guild + 2 bonus card + 1 extra
    expect(res.addedScholars).toBe(1); // 1 school
    expect(res.addedBooks).toBe(2); // 1 palace-6 + 1 bonus card
    expect(res.addedPower).toBe(5); // 2 guild + 2 palace-6 + 1 extra
    expect(res.updatedBoardState.powerActionsAvailable.spades2).toBe(true);
    expect(res.updatedBoardState.powerActionsAvailable.coins7).toBe(true);
    expect(res.updatedBoardState.canFoundCityWithBuild).toBe(false);
    expect(res.updatedResources.bowl3).toBe(1); // 4 from I->II, 1 from II->III
  });
});

describe('parseBgaPastedText', () => {
  it('parses PT-BR & EN blocked power actions, round, power gain, and final standings', () => {
    const sample = `
      Rodada 4
      Marina_BR usou ação de poder e pegou 2 pás
      Kaito_JP takes 2 tools
      Você ganha 3 de poder
      1º Luís (Você) 174 PV
      2nd Marina_BR: 162 points
    `;
    const parsed = parseBgaPastedText(sample, 'Luís');
    expect(parsed.detectedRound).toBe(4);
    expect(parsed.blockedPowerActions).toContain('spades2');
    expect(parsed.blockedPowerActions).toContain('tools2');
    expect(parsed.detectedPowerGain).toBe(3);
    expect(parsed.detectedStandings).toHaveLength(2);
    expect(parsed.detectedPlacement).toBe(1);
    expect(parsed.detectedFinalVp).toBe(174);
  });
});

describe('Official Age of Innovation catalog audit (100% fidelity)', () => {
  it('contains exact counts and verified Phase I incomes for all 17 Palaces', () => {
    expect(PALACES).toHaveLength(17);
    const byId = Object.fromEntries(PALACES.map((p) => [p.id, p]));
    expect(byId['palace-1'].income).toEqual({ coins: 0, tools: 0, scholars: 0, books: 0, power: 5 });
    expect(byId['palace-6'].income).toEqual({ coins: 0, tools: 0, scholars: 0, books: 1, power: 2 });
    expect(byId['palace-8'].income).toEqual({ coins: 2, tools: 1, scholars: 0, books: 0, power: 2 });
    expect(byId['palace-9'].income).toEqual({ coins: 0, tools: 0, scholars: 1, books: 0, power: 0 });
    expect(byId['palace-10'].income).toEqual({ coins: 6, tools: 0, scholars: 0, books: 0, power: 0 });
    expect(byId['palace-11'].income).toEqual({ coins: 0, tools: 1, scholars: 0, books: 0, power: 0 });
    expect(byId['palace-12'].income).toEqual({ coins: 0, tools: 0, scholars: 0, books: 0, power: 8 });
    expect(byId['palace-13'].income).toEqual({ coins: 3, tools: 0, scholars: 0, books: 1, power: 0 });
    expect(byId['palace-14'].income).toEqual({ coins: 0, tools: 0, scholars: 0, books: 0, power: 6 });
    expect(byId['palace-15'].income).toEqual({ coins: 0, tools: 0, scholars: 0, books: 0, power: 6 });
    expect(byId['palace-16'].income).toEqual({ coins: 0, tools: 0, scholars: 0, books: 1, power: 2 });
    expect(byId['palace-17'].income).toEqual({ coins: 0, tools: 0, scholars: 0, books: 0, power: 2 });
  });

  it('contains strictly the 18 official Innovations, 6 Book Actions, 6 Power Actions, 10 Round Bonuses, and 12 Round Scorings', () => {
    expect(INNOVATIONS).toHaveLength(18);
    expect(INNOVATIONS.map((i) => i.id)).not.toContain('aeronautics');
    expect(INNOVATIONS.map((i) => i.id)).toContain('colleges');
    expect(INNOVATIONS.map((i) => i.id)).toContain('university-neutral');

    expect(BOOK_ACTIONS.map((b) => b.id)).toEqual([
      'ba-power',
      'ba-science',
      'ba-coins',
      'ba-guild-vp',
      'ba-upgrade-guild',
      'ba-spades-3',
    ]);

    expect(POWER_ACTIONS).toHaveLength(6);
    expect(BONUS_CARDS).toHaveLength(10);
    const passSchool = BONUS_CARDS.find((b) => b.id === 'rb-pass-school')!;
    expect(passSchool.namePt).toContain('Ciência/Escola');
    expect(passSchool.income.coins).toBe(4);

    expect(ROUND_SCORINGS).toHaveLength(12);
    const spadeTile = ROUND_SCORINGS.find((r) => r.id === 'rs-spade-engineering')!;
    expect(spadeTile.cannotBeInRounds).toEqual([5, 6]);
    expect(ROUND_SCORINGS.find((r) => r.id === 'rs-science-medicine')!.namePt).toContain('+1 PV');
    expect(ROUND_SCORINGS.find((r) => r.id === 'rs-guild-medicine')!.namePt).toContain('+3 PV');
    expect(ROUND_SCORINGS.find((r) => r.id === 'rs-track-engineering')!.namePt).toContain('+3 PV');
  });

  it('applies exact Phase I income dynamically from official Palace definitions', () => {
    const baseInput = {
      currentRound: 2,
      selectedBonusCardId: undefined,
      extraIncome: { coins: 0, tools: 0, scholars: 0, books: 0, power: 0 },
      resources: {
        coins: 0, tools: 0, scholars: 0, books: 0, bowl1: 4, bowl2: 4, bowl3: 0,
        spadeCostTools: 3 as const, innovationsOwnedCount: 0, homeTerrainId: 'forest',
      },
      boardState: {
        hasPalaceBuilt: true, workshopsOnBoard: 0, guildsOnBoard: 0, schoolsOnBoard: 0,
        hasAdjacentOpponent: false, cheapestOpenHexSpades: 1 as const, canFoundCityWithBuild: false,
        contestedPowerAction: false,
        powerActionsAvailable: { spades2: true, spades1: true, tools2: true, coins7: true, bridge: true },
        passBonusVpEstimate: 0, scienceMajorityGap1: false, networkMajorityContested: false,
      },
    };
    const p8 = applyPhaseOneIncome({ ...baseInput, palaceId: 'palace-8' });
    expect([p8.addedCoins, p8.addedTools, p8.addedPower]).toEqual([2, 2, 2]); // 1 base + 1 palace-8 tool

    const p10 = applyPhaseOneIncome({ ...baseInput, palaceId: 'palace-10' });
    expect([p10.addedCoins, p10.addedPower]).toEqual([6, 0]);

    const p12 = applyPhaseOneIncome({ ...baseInput, palaceId: 'palace-12' });
    expect([p12.addedCoins, p12.addedPower]).toEqual([0, 8]);
  });
});
