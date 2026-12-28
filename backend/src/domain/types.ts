export type MatchMode = 'async' | 'realtime';
export type MatchStatus = 'active' | 'completed';
export type ScienceId = 'banking' | 'law' | 'engineering' | 'medicine';
export type Timing = 'early' | 'mid' | 'late';
export type InnovationCategory = 'special_ability' | 'scoring_passive' | 'neutral_building';

export interface TerrainItem {
  id: string;
  namePt: string;
  nameEn: string;
  colorNamePt: string;
  hexColor: string;
  wheelIndex: number;
}

export interface FactionItem {
  id: string;
  namePt: string;
  nameEn: string;
  complexity: 'Baixa' | 'Média' | 'Alta';
  setupSummary: string;
  abilitySummary: string;
  bgaTips: string;
  synergyTags: string[];
}

export interface PalaceItem {
  id: string;
  number: number;
  namePt: string;
  nameEn: string;
  timing: Timing;
  incomeSummary: string;
  income: {
    coins: number;
    tools: number;
    scholars: number;
    books: number;
    power: number;
  };
  abilitySummary: string;
  synergyTags: string[];
}

export interface InnovationItem {
  id: string;
  namePt: string;
  nameEn: string;
  category: InnovationCategory;
  immediateBonus: string;
  ongoingEffect: string;
  synergyTags: string[];
}

export interface ScienceItem {
  id: ScienceId;
  namePt: string;
  nameEn: string;
  hexColor: string;
}

export interface RoundScoringItem {
  id: string;
  namePt: string;
  description: string;
  scienceId: ScienceId;
  phaseThreeBonusPt: string;
  idealRounds: number[];
  cannotBeInRounds?: number[];
  synergyTags: string[];
}

export interface BonusCardItem {
  id: string;
  namePt: string;
  description: string;
  actionSummary: string;
  passiveSummary: string;
  incomeSummary: string;
  hasSpecialAction: boolean;
  income: {
    coins: number;
    tools: number;
    scholars: number;
    books: number;
    power: number;
  };
  synergyTags: string[];
}

export interface PowerActionItem {
  id: string;
  namePt: string;
  powerCost: number;
  rewardSummary: string;
  rewardCoins: number;
  rewardTools: number;
  rewardFreeSpades: number;
  rewardScholars: number;
  rewardBooks: number;
}

export interface BookActionItem {
  id: string;
  namePt: string;
  bookCost: number;
  effectSummary: string;
  synergyTags: string[];
}

export interface GameCatalog {
  terrains: TerrainItem[];
  factions: FactionItem[];
  palaces: PalaceItem[];
  innovations: InnovationItem[];
  sciences: ScienceItem[];
  roundScorings: RoundScoringItem[];
  bonusCards: BonusCardItem[];
  powerActions: PowerActionItem[];
  bookActions: BookActionItem[];
}

export interface PowerCycleInput {
  bowl1: number;
  bowl2: number;
  bowl3: number;
  passiveGain: number;
  burnCount: number;
}

export interface PowerCycleResult {
  initialBowl1: number;
  initialBowl2: number;
  initialBowl3: number;
  actualPassiveGain: number;
  vpCost: number;
  afterPassiveBowl1: number;
  afterPassiveBowl2: number;
  afterPassiveBowl3: number;
  burnApplied: number;
  burnInvalid: boolean;
  finalBowl1: number;
  finalBowl2: number;
  finalBowl3: number;
  maxImmediatelySpendable: number;
  burnablePairsRemaining: number;
}

export interface ResourcePool {
  coins: number;
  tools: number;
  scholars: number;
  books: number;
  bowl1: number;
  bowl2: number;
  bowl3: number;
  spadeCostTools: 1 | 2 | 3;
  innovationsOwnedCount: number;
  homeTerrainId: string;
}

export type RoundActionStepType =
  | 'terraform_build'
  | 'upgrade_guild'
  | 'upgrade_school'
  | 'upgrade_palace'
  | 'upgrade_university'
  | 'develop_innovation'
  | 'power_action'
  | 'send_scholar'
  | 'advance_track'
  | 'passive_power'
  | 'burn_power'
  | 'custom_adjustment';

export interface RoundActionStep {
  id: string;
  type: RoundActionStepType;
  label?: string;
  targetTerrainId?: string;
  freeSpades?: number;
  workshopCoins?: number;
  workshopTools?: number;
  hasAdjacentOpponent?: boolean;
  powerCost?: number;
  rewardCoins?: number;
  rewardTools?: number;
  rewardFreeSpades?: number;
  rewardScholars?: number;
  rewardBooks?: number;
  track?: 'terraforming' | 'shipping';
  costCoins?: number;
  costTools?: number;
  costScholars?: number;
  gain?: number;
  count?: number;
  deltaCoins?: number;
  deltaTools?: number;
  deltaScholars?: number;
  deltaBooks?: number;
  deltaBowl3?: number;
}

export interface RoundPlanInput {
  startingPool: ResourcePool;
  steps: RoundActionStep[];
}

export interface RoundStepLedgerEntry {
  stepId: string;
  type: RoundActionStepType;
  label: string;
  summary: string;
  warnings: string[];
  snapshot: {
    coins: number;
    tools: number;
    scholars: number;
    books: number;
    bowl1: number;
    bowl2: number;
    bowl3: number;
    spadeCostTools: number;
    innovationsOwnedCount: number;
  };
}

export interface RoundPlanResult {
  isFeasibleDirectly: boolean;
  isFeasibleWithConversions: boolean;
  conversionSuggestions: string[];
  remainingDeficit: {
    coins: number;
    tools: number;
    scholars: number;
    books: number;
    powerBowl3: number;
  };
  extraBurnNeeded: number;
  totalVpLeechCost: number;
  stepLedger: RoundStepLedgerEntry[];
  finalResources: {
    coins: number;
    tools: number;
    scholars: number;
    books: number;
    bowl1: number;
    bowl2: number;
    bowl3: number;
    spadeCostTools: number;
    innovationsOwnedCount: number;
    maxImmediatelySpendablePower: number;
  };
}

export interface DraftCandidate {
  id?: string;
  factionId: string;
  terrainId: string;
  palaceId: string;
  bonusCardId?: string;
}

export type DraftFormat = 'reverse_snake' | 'standard_snake' | 'linear';
export type DraftCategory = 'faction' | 'terrain' | 'palace' | 'bonusCard';

export interface DraftPickSlot {
  pickNumber: number;
  wave: 1 | 2 | 3 | 4;
  seat: number;
  isBackToBack: boolean;
}

export interface CategoryVorOption {
  category: DraftCategory;
  categoryLabel: string;
  recommendedId: string;
  recommendedName: string;
  bestScoreWithPiece: number;
  bestScoreWithoutPiece: number;
  valueOverReplacement: number;
}

export interface NextPickRecommendation {
  isComplete: boolean;
  recommendedCategory: DraftCategory | null;
  recommendedId: string | null;
  recommendedName: string | null;
  secondBackToBackPick?: { category: DraftCategory; id: string; name: string } | null;
  opponentPicksUntilNextTurn: number;
  isBackToBackTurn: boolean;
  headline: string;
  explanation: string;
  categoryVorBreakdown: CategoryVorOption[];
}

export interface DraftAnalysisInput {
  candidates?: DraftCandidate[];
  autoGenerateFromPool?: boolean;
  availableFactionIds?: string[];
  availableTerrainIds?: string[];
  availablePalaceIds?: string[];
  opponentFactionIds?: string[];
  opponentTerrainIds: string[];
  opponentPalaceIds?: string[];
  roundScoringIds: string[];
  roundScienceIds?: Array<ScienceId | ''>;
  availableInnovationIds: string[];
  availableBookActionIds?: string[];
  availableBonusCardIds?: string[];
  opponentBonusCardIds?: string[];
  playerCount: number;
  draftPosition?: number;
  draftFormat?: DraftFormat;
  mySeat?: number;
  currentPickNumber?: number;
  myLockedFactionId?: string;
  myLockedTerrainId?: string;
  myLockedPalaceId?: string;
  myLockedBonusCardId?: string;
  topN?: number;
}

export interface DraftCandidateAnalysis {
  candidate: DraftCandidate;
  factionName: string;
  terrainName: string;
  palaceName: string;
  synergyScore: number;
  marginOverNext: number;
  whyBestChoice: string;
  reasons: string[];
  draftOrderTip: string;
  recommendedBonusCard: { id: string; namePt: string; reason: string } | null;
  scoreBreakdown: {
    factionPalace: number;
    roundTiming: number;
    innovations: number;
    roundBonus: number;
    tableExtras: number;
    mapSafety: number;
  };
  distance1Neighbors: string[];
  distance2Neighbors: string[];
  mapContentionAlert: string;
  sharedTags: string[];
  openingPlan: string;
  topInnovations: Array<{ id: string; namePt: string; reason: string }>;
}

export interface DraftAnalysisResult {
  rankedCandidates: DraftCandidateAnalysis[];
  totalCombinationsEvaluated: number;
  poolSummary: string;
  draftOrder: DraftPickSlot[];
  nextPickRecommendation: NextPickRecommendation;
}

export interface EndGamePlayerInput {
  id: string;
  name: string;
  isMe: boolean;
  currentVp: number;
  sciences: Record<ScienceId, number>;
  largestNetworkSize: number;
  leftoverCoins: number;
  leftoverTools: number;
  leftoverScholars: number;
  leftoverBooks: number;
  leftoverPowerBowl3: number;
  bonusEndGameVp: number;
}

export interface EndGameProjectionInput {
  players: EndGamePlayerInput[];
}

export interface EndGamePlayerBreakdown {
  id: string;
  name: string;
  isMe: boolean;
  currentVp: number;
  scienceVpByTrack: Record<ScienceId, number>;
  scienceVpTotal: number;
  areaVp: number;
  equivalentCoins: number;
  resourceVp: number;
  bonusEndGameVp: number;
  totalProjectedVp: number;
  rank: number;
  gapToLeader: number;
}

export interface SwingHint {
  id: string;
  actionLabel: string;
  vpGainForMe: number;
  vpLossForLeader: number;
  netSwing: number;
  detail: string;
  whyBestMove: string;
  efficiencyBadge: string;
}

export interface PowerActionsAvailability {
  spades2: boolean;
  spades1: boolean;
  tools2: boolean;
  coins7: boolean;
  bridge: boolean;
}

export interface BestMoveBoardState {
  hasPalaceBuilt: boolean;
  workshopsOnBoard: number;
  guildsOnBoard: number;
  schoolsOnBoard: number;
  hasAdjacentOpponent: boolean;
  cheapestOpenHexSpades: 0 | 1 | 2 | 3;
  canFoundCityWithBuild: boolean;
  contestedPowerAction: boolean;
  powerActionsAvailable: PowerActionsAvailability;
  passBonusVpEstimate: number;
  scienceMajorityGap1: boolean;
  networkMajorityContested: boolean;
  hexContested?: boolean;
  roundBonusCardId?: string;
  roundBonusActionUsed?: boolean;
}

export interface BestMoveInput {
  currentRound: number;
  roundScoringId: string;
  nextRoundScoringId?: string;
  factionId: string;
  palaceId: string;
  homeTerrainId: string;
  resources: ResourcePool;
  boardState: BestMoveBoardState;
}

export type MoveBlockability = 'disputada' | 'parcial' | 'imbloqueavel';

export interface MoveScoreBreakdown {
  immediateAndRoundVp: number;
  economicReturnVp: number;
  strategicAndTempoVp: number;
  resourceAndBurnPenaltyVp: number;
  priorityAdjustmentVp: number;
}

export interface MoveApplyDelta {
  coins: number;
  tools: number;
  scholars: number;
  books: number;
  bowl1: number;
  bowl2: number;
  bowl3: number;
  spadeCostTools: 1 | 2 | 3;
  innovationsOwnedCount: number;
  hasPalaceBuilt: boolean;
  workshopsOnBoard: number;
  guildsOnBoard: number;
  schoolsOnBoard: number;
  consumedPowerAction?: keyof PowerActionsAvailability;
  roundBonusActionUsed?: boolean;
}

export interface RecommendedMove {
  actionId: string;
  title: string;
  category: 'power' | 'build' | 'upgrade' | 'innovation' | 'science' | 'pass';
  urgency: 'alta' | 'media' | 'baixa';
  blockability: MoveBlockability;
  blockabilityLabel: string;
  rawValueVpEq: number;
  priorityScore: number;
  proPrincipleTag?: string;
  totalScoreVpEq: number;
  leadOverSecondVpEq: number;
  costSummary: string;
  conversionRecipe: string[];
  burnUsed: number;
  scoreBreakdown: MoveScoreBreakdown;
  whyBestSummary: string;
  reasons: string[];
  tradeoffs: string[];
  applyDelta: MoveApplyDelta;
}

export interface NearMissMove {
  actionId: string;
  title: string;
  potentialScoreVpEq: number;
  missingSummary: string;
}

export interface BestMoveResult {
  bestMove: RecommendedMove;
  alternatives: RecommendedMove[];
  nearMissMoves: NearMissMove[];
  contextSummary: string;
  roundSequencePlan: Array<{
    step: number;
    title: string;
    blockability: MoveBlockability;
    reason: string;
  }>;
}

export interface ExtraIncomeBonus {
  coins: number;
  tools: number;
  scholars: number;
  books: number;
  power: number;
}

export interface MatchLiveState {
  resources: ResourcePool;
  boardState: BestMoveBoardState;
  extraIncome: ExtraIncomeBonus;
  selectedBonusCardId: string;
  lastUpdatedAt: string;
}

export interface PhaseOneIncomeInput {
  palaceId: string;
  resources: ResourcePool;
  boardState: BestMoveBoardState;
  extraIncome: ExtraIncomeBonus;
  selectedBonusCardId?: string;
  currentRound: number;
}

export interface PhaseOneIncomeResult {
  nextRound: number;
  addedCoins: number;
  addedTools: number;
  addedScholars: number;
  addedBooks: number;
  addedPower: number;
  breakdown: string[];
  updatedResources: ResourcePool;
  updatedBoardState: BestMoveBoardState;
}

export interface ParsedBgaLogResult {
  blockedPowerActions: Array<keyof PowerActionsAvailability>;
  detectedRound: number | null;
  detectedPowerGain: number;
  detectedFinalVp: number | null;
  detectedPlacement: number | null;
  detectedStandings: Array<{ name: string; vp: number; placement: number }>;
  summaryLines: string[];
}

export interface EndGameProjectionResult {
  standings: EndGamePlayerBreakdown[];
  leaderName: string;
  leaderVp: number;
  swingHints: SwingHint[];
}

export interface RoundGoal {
  id: string;
  text: string;
  done: boolean;
}

export interface RoundPlanNote {
  round: number;
  goals: RoundGoal[];
  notes: string;
}

export interface MatchRecord {
  id: string;
  title: string;
  bgaTableId: string;
  mode: MatchMode;
  status: MatchStatus;
  playerCount: number;
  currentRound: number;
  factionId: string;
  terrainId: string;
  palaceId: string;
  roundScoringIds: string[];
  targetInnovationIds: string[];
  roundPlans: RoundPlanNote[];
  generalNotes: string;
  endgameSnapshot: EndGameProjectionInput | null;
  liveState: MatchLiveState | null;
  finalVp: number | null;
  placement: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface GroupStatEntry {
  id: string;
  name: string;
  matches: number;
  wins: number;
  winRate: number;
  avgVp: number;
  bestVp: number;
}

export interface ComboStatEntry {
  key: string;
  factionId: string;
  terrainId: string;
  palaceId: string;
  label: string;
  matches: number;
  wins: number;
  winRate: number;
  avgVp: number;
}

export interface MatchStats {
  totalMatches: number;
  activeCount: number;
  completedCount: number;
  winsCount: number;
  winRate: number;
  avgVp: number;
  bestVp: number;
  byMode: {
    async: { matches: number; wins: number; winRate: number; avgVp: number };
    realtime: { matches: number; wins: number; winRate: number; avgVp: number };
  };
  byFaction: GroupStatEntry[];
  byTerrain: GroupStatEntry[];
  byPalace: GroupStatEntry[];
  topCombos: ComboStatEntry[];
}
