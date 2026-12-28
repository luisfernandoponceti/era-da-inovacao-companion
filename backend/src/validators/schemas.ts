import { z } from 'zod';

const roundGoalSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1).max(300),
  done: z.boolean(),
});

const roundPlanNoteSchema = z.object({
  round: z.number().int().min(1).max(6),
  goals: z.array(roundGoalSchema),
  notes: z.string().max(4000),
});

export const endGamePlayerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  isMe: z.boolean(),
  currentVp: z.number().int().min(0).max(999),
  sciences: z.object({
    banking: z.number().int().min(0).max(12),
    law: z.number().int().min(0).max(12),
    engineering: z.number().int().min(0).max(12),
    medicine: z.number().int().min(0).max(12),
  }),
  largestNetworkSize: z.number().int().min(0).max(60),
  leftoverCoins: z.number().int().min(0).max(500),
  leftoverTools: z.number().int().min(0).max(100),
  leftoverScholars: z.number().int().min(0).max(50),
  leftoverBooks: z.number().int().min(0).max(50),
  leftoverPowerBowl3: z.number().int().min(0).max(50),
  bonusEndGameVp: z.number().int().min(0).max(200),
});

export const endGameProjectionSchema = z.object({
  players: z.array(endGamePlayerSchema).min(1).max(5),
});

export const createMatchSchema = z.object({
  title: z.string().min(2).max(140),
  bgaTableId: z.string().max(120).optional().default(''),
  mode: z.enum(['async', 'realtime']).default('async'),
  status: z.enum(['active', 'completed']).optional().default('active'),
  playerCount: z.number().int().min(2).max(5).default(4),
  currentRound: z.number().int().min(1).max(6).default(1),
  factionId: z.string().min(1),
  terrainId: z.string().min(1),
  palaceId: z.string().min(1),
  roundScoringIds: z.array(z.string()).max(6).optional().default([]),
  targetInnovationIds: z.array(z.string()).max(3).optional().default([]),
  roundPlans: z.array(roundPlanNoteSchema).optional(),
  generalNotes: z.string().max(4000).optional().default(''),
  endgameSnapshot: endGameProjectionSchema.nullable().optional().default(null),
  liveState: z
    .object({
      resources: z.object({
        coins: z.number().int().min(0).max(200),
        tools: z.number().int().min(0).max(100),
        scholars: z.number().int().min(0).max(50),
        books: z.number().int().min(0).max(50),
        bowl1: z.number().int().min(0).max(50),
        bowl2: z.number().int().min(0).max(50),
        bowl3: z.number().int().min(0).max(50),
        spadeCostTools: z.union([z.literal(1), z.literal(2), z.literal(3)]),
        innovationsOwnedCount: z.number().int().min(0).max(3),
        homeTerrainId: z.string().min(1),
      }),
      boardState: z.object({
        hasPalaceBuilt: z.boolean(),
        workshopsOnBoard: z.number().int().min(0).max(12),
        guildsOnBoard: z.number().int().min(0).max(8),
        schoolsOnBoard: z.number().int().min(0).max(6),
        hasAdjacentOpponent: z.boolean(),
        cheapestOpenHexSpades: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
        canFoundCityWithBuild: z.boolean(),
        contestedPowerAction: z.boolean(),
        powerActionsAvailable: z.object({
          spades2: z.boolean(),
          spades1: z.boolean(),
          tools2: z.boolean(),
          coins7: z.boolean(),
          bridge: z.boolean(),
        }),
        passBonusVpEstimate: z.number().min(0).max(30),
        scienceMajorityGap1: z.boolean(),
        networkMajorityContested: z.boolean(),
        hexContested: z.boolean().optional(),
        roundBonusCardId: z.string().max(60).optional(),
        roundBonusActionUsed: z.boolean().optional(),
      }),
      extraIncome: z.object({
        coins: z.number().int().min(0).max(50),
        tools: z.number().int().min(0).max(20),
        scholars: z.number().int().min(0).max(10),
        books: z.number().int().min(0).max(10),
        power: z.number().int().min(0).max(30),
      }),
      selectedBonusCardId: z.string().max(60),
      lastUpdatedAt: z.string(),
    })
    .nullable()
    .optional()
    .default(null),
  finalVp: z.number().int().min(0).max(999).nullable().optional().default(null),
  placement: z.number().int().min(1).max(5).nullable().optional().default(null),
});

export const updateMatchSchema = createMatchSchema.partial();

export const powerCycleSchema = z.object({
  bowl1: z.number().int().min(0).max(50),
  bowl2: z.number().int().min(0).max(50),
  bowl3: z.number().int().min(0).max(50),
  passiveGain: z.number().int().min(0).max(30),
  burnCount: z.number().int().min(0).max(25),
});

export const roundActionStepSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    'terraform_build',
    'upgrade_guild',
    'upgrade_school',
    'upgrade_palace',
    'upgrade_university',
    'develop_innovation',
    'power_action',
    'send_scholar',
    'advance_track',
    'passive_power',
    'burn_power',
    'custom_adjustment',
  ]),
  label: z.string().max(120).optional(),
  targetTerrainId: z.string().optional(),
  freeSpades: z.number().int().min(0).max(6).optional(),
  workshopCoins: z.number().int().min(0).max(20).optional(),
  workshopTools: z.number().int().min(0).max(20).optional(),
  hasAdjacentOpponent: z.boolean().optional(),
  powerCost: z.number().int().min(0).max(20).optional(),
  rewardCoins: z.number().int().min(0).max(40).optional(),
  rewardTools: z.number().int().min(0).max(20).optional(),
  rewardFreeSpades: z.number().int().min(0).max(6).optional(),
  rewardScholars: z.number().int().min(0).max(10).optional(),
  rewardBooks: z.number().int().min(0).max(10).optional(),
  track: z.enum(['terraforming', 'shipping']).optional(),
  costCoins: z.number().int().min(0).max(30).optional(),
  costTools: z.number().int().min(0).max(20).optional(),
  costScholars: z.number().int().min(0).max(10).optional(),
  gain: z.number().int().min(0).max(30).optional(),
  count: z.number().int().min(0).max(20).optional(),
  deltaCoins: z.number().int().min(-50).max(50).optional(),
  deltaTools: z.number().int().min(-20).max(20).optional(),
  deltaScholars: z.number().int().min(-10).max(10).optional(),
  deltaBooks: z.number().int().min(-10).max(10).optional(),
  deltaBowl3: z.number().int().min(-20).max(20).optional(),
});

export const roundPlanSchema = z.object({
  startingPool: z.object({
    coins: z.number().int().min(0).max(200),
    tools: z.number().int().min(0).max(100),
    scholars: z.number().int().min(0).max(50),
    books: z.number().int().min(0).max(50),
    bowl1: z.number().int().min(0).max(50),
    bowl2: z.number().int().min(0).max(50),
    bowl3: z.number().int().min(0).max(50),
    spadeCostTools: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    innovationsOwnedCount: z.number().int().min(0).max(3),
    homeTerrainId: z.string().min(1),
  }),
  steps: z.array(roundActionStepSchema).max(40),
});

export const draftAnalysisSchema = z
  .object({
    candidates: z
      .array(
        z.object({
          id: z.string().optional(),
          factionId: z.string().min(1),
          terrainId: z.string().min(1),
          palaceId: z.string().min(1),
          bonusCardId: z.string().optional(),
        })
      )
      .max(20)
      .optional(),
    autoGenerateFromPool: z.boolean().optional(),
    availableFactionIds: z.array(z.string()).max(12).optional(),
    availableTerrainIds: z.array(z.string()).max(7).optional(),
    availablePalaceIds: z.array(z.string()).max(17).optional(),
    opponentFactionIds: z.array(z.string()).max(5).optional(),
    opponentTerrainIds: z.array(z.string()).max(5).default([]),
    opponentPalaceIds: z.array(z.string()).max(5).optional(),
    roundScoringIds: z.array(z.string()).max(6).default([]),
    roundScienceIds: z
      .array(z.enum(['banking', 'law', 'engineering', 'medicine', '']))
      .max(6)
      .optional(),
    availableInnovationIds: z.array(z.string()).max(18).default([]),
    availableBookActionIds: z.array(z.string()).max(6).optional(),
    availableBonusCardIds: z.array(z.string()).max(10).optional(),
    opponentBonusCardIds: z.array(z.string()).max(10).optional(),
    playerCount: z.number().int().min(2).max(5).default(4),
    draftPosition: z.number().int().min(1).max(5).optional(),
    draftFormat: z.enum(['reverse_snake', 'standard_snake', 'linear']).optional(),
    mySeat: z.number().int().min(1).max(5).optional(),
    currentPickNumber: z.number().int().min(1).max(20).optional(),
    myLockedFactionId: z.string().optional(),
    myLockedTerrainId: z.string().optional(),
    myLockedPalaceId: z.string().optional(),
    myLockedBonusCardId: z.string().optional(),
    topN: z.number().int().min(1).max(30).optional(),
  })
  .refine(
    (data) => Boolean(data.autoGenerateFromPool) || (Array.isArray(data.candidates) && data.candidates.length > 0),
    { message: 'Informe candidatos ou ative autoGenerateFromPool.' }
  );

export const bestMoveSchema = z.object({
  currentRound: z.number().int().min(1).max(6),
  roundScoringId: z.string(),
  nextRoundScoringId: z.string().optional(),
  factionId: z.string().min(1),
  palaceId: z.string().min(1),
  homeTerrainId: z.string().min(1),
  resources: z.object({
    coins: z.number().int().min(0).max(200),
    tools: z.number().int().min(0).max(100),
    scholars: z.number().int().min(0).max(50),
    books: z.number().int().min(0).max(50),
    bowl1: z.number().int().min(0).max(50),
    bowl2: z.number().int().min(0).max(50),
    bowl3: z.number().int().min(0).max(50),
    spadeCostTools: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    innovationsOwnedCount: z.number().int().min(0).max(3),
    homeTerrainId: z.string().min(1),
  }),
  boardState: z.object({
    hasPalaceBuilt: z.boolean(),
    workshopsOnBoard: z.number().int().min(0).max(12),
    guildsOnBoard: z.number().int().min(0).max(8),
    schoolsOnBoard: z.number().int().min(0).max(6),
    hasAdjacentOpponent: z.boolean(),
    cheapestOpenHexSpades: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
    canFoundCityWithBuild: z.boolean(),
    contestedPowerAction: z.boolean(),
    powerActionsAvailable: z.object({
      spades2: z.boolean(),
      spades1: z.boolean(),
      tools2: z.boolean(),
      coins7: z.boolean(),
      bridge: z.boolean(),
    }),
    passBonusVpEstimate: z.number().min(0).max(30),
    scienceMajorityGap1: z.boolean(),
    networkMajorityContested: z.boolean(),
    hexContested: z.boolean().optional(),
    roundBonusCardId: z.string().max(60).optional(),
    roundBonusActionUsed: z.boolean().optional(),
  }),
});

export const phaseOneIncomeSchema = z.object({
  palaceId: z.string().min(1),
  currentRound: z.number().int().min(1).max(6),
  selectedBonusCardId: z.string().max(60).optional(),
  resources: z.object({
    coins: z.number().int().min(0).max(200),
    tools: z.number().int().min(0).max(100),
    scholars: z.number().int().min(0).max(50),
    books: z.number().int().min(0).max(50),
    bowl1: z.number().int().min(0).max(50),
    bowl2: z.number().int().min(0).max(50),
    bowl3: z.number().int().min(0).max(50),
    spadeCostTools: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    innovationsOwnedCount: z.number().int().min(0).max(3),
    homeTerrainId: z.string().min(1),
  }),
  boardState: z.object({
    hasPalaceBuilt: z.boolean(),
    workshopsOnBoard: z.number().int().min(0).max(12),
    guildsOnBoard: z.number().int().min(0).max(8),
    schoolsOnBoard: z.number().int().min(0).max(6),
    hasAdjacentOpponent: z.boolean(),
    cheapestOpenHexSpades: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
    canFoundCityWithBuild: z.boolean(),
    contestedPowerAction: z.boolean(),
    powerActionsAvailable: z.object({
      spades2: z.boolean(),
      spades1: z.boolean(),
      tools2: z.boolean(),
      coins7: z.boolean(),
      bridge: z.boolean(),
    }),
    passBonusVpEstimate: z.number().min(0).max(30),
    scienceMajorityGap1: z.boolean(),
    networkMajorityContested: z.boolean(),
    hexContested: z.boolean().optional(),
    roundBonusCardId: z.string().max(60).optional(),
    roundBonusActionUsed: z.boolean().optional(),
  }),
  extraIncome: z.object({
    coins: z.number().int().min(0).max(50),
    tools: z.number().int().min(0).max(20),
    scholars: z.number().int().min(0).max(10),
    books: z.number().int().min(0).max(10),
    power: z.number().int().min(0).max(30),
  }),
});

export const parseBgaLogSchema = z.object({
  text: z.string().min(1).max(20000),
  myPlayerName: z.string().max(80).optional(),
});
