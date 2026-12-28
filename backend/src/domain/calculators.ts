import {
  BONUS_CARDS,
  BOOK_ACTIONS,
  FACTIONS,
  INNOVATIONS,
  PALACES,
  ROUND_SCORINGS,
  SCIENCES,
  TERRAINS,
} from './gameCatalog.js';
import type {
  BestMoveInput,
  BestMoveResult,
  BonusCardItem,
  CategoryVorOption,
  DraftAnalysisInput,
  DraftAnalysisResult,
  DraftCandidate,
  DraftCandidateAnalysis,
  DraftCategory,
  DraftFormat,
  DraftPickSlot,
  EndGamePlayerBreakdown,
  EndGameProjectionInput,
  EndGameProjectionResult,
  MoveApplyDelta,
  MoveBlockability,
  NearMissMove,
  NextPickRecommendation,
  PalaceItem,
  ParsedBgaLogResult,
  PhaseOneIncomeInput,
  PhaseOneIncomeResult,
  PowerActionsAvailability,
  PowerCycleInput,
  PowerCycleResult,
  RecommendedMove,
  RoundPlanInput,
  RoundPlanResult,
  RoundScoringItem,
  RoundStepLedgerEntry,
  ScienceId,
  SwingHint,
} from './types.js';

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function getTerraformDistance(fromTerrainId: string, toTerrainId: string): number {
  const from = TERRAINS.find((t) => t.id === fromTerrainId);
  const to = TERRAINS.find((t) => t.id === toTerrainId);
  if (!from || !to) return 0;
  const a = from.wheelIndex;
  const b = to.wheelIndex;
  return Math.min((a - b + 7) % 7, (b - a + 7) % 7);
}

export function simulatePowerCycle(input: PowerCycleInput): PowerCycleResult {
  const bowl1 = Math.max(0, Math.floor(input.bowl1));
  const bowl2 = Math.max(0, Math.floor(input.bowl2));
  const bowl3 = Math.max(0, Math.floor(input.bowl3));
  const passiveGain = Math.max(0, Math.floor(input.passiveGain));
  const burnRequested = Math.max(0, Math.floor(input.burnCount));

  // Step 1: Passive power gain moves Bowl I -> II, then Bowl II -> III
  const move1to2 = Math.min(bowl1, passiveGain);
  const remAfter1 = passiveGain - move1to2;
  const afterPassiveBowl1 = bowl1 - move1to2;
  const bowl2Pool = bowl2 + move1to2;
  const move2to3 = Math.min(bowl2Pool, remAfter1);
  const afterPassiveBowl2 = bowl2Pool - move2to3;
  const afterPassiveBowl3 = bowl3 + move2to3;

  const actualPassiveGain = move1to2 + move2to3;
  const vpCost = actualPassiveGain > 0 ? actualPassiveGain - 1 : 0;

  // Step 2: Burn power permanently removes 1 from Bowl II and moves 1 from Bowl II to III
  const maxBurnable = Math.floor(afterPassiveBowl2 / 2);
  const burnInvalid = burnRequested > maxBurnable;
  const burnApplied = Math.min(burnRequested, maxBurnable);

  const finalBowl1 = afterPassiveBowl1;
  const finalBowl2 = afterPassiveBowl2 - burnApplied * 2;
  const finalBowl3 = afterPassiveBowl3 + burnApplied;

  const burnablePairsRemaining = Math.floor(finalBowl2 / 2);
  const maxImmediatelySpendable = finalBowl3 + burnablePairsRemaining;

  return {
    initialBowl1: bowl1,
    initialBowl2: bowl2,
    initialBowl3: bowl3,
    actualPassiveGain,
    vpCost,
    afterPassiveBowl1,
    afterPassiveBowl2,
    afterPassiveBowl3,
    burnApplied,
    burnInvalid,
    finalBowl1,
    finalBowl2,
    finalBowl3,
    maxImmediatelySpendable,
    burnablePairsRemaining,
  };
}

export function simulateRoundPlan(input: RoundPlanInput): RoundPlanResult {
  let coins = input.startingPool.coins;
  let tools = input.startingPool.tools;
  let scholars = input.startingPool.scholars;
  let books = input.startingPool.books;
  let bowl1 = input.startingPool.bowl1;
  let bowl2 = input.startingPool.bowl2;
  let bowl3 = input.startingPool.bowl3;
  let spadeCostTools: number = input.startingPool.spadeCostTools;
  let innovationsOwnedCount = input.startingPool.innovationsOwnedCount;
  let totalVpLeechCost = 0;

  const homeTerrainId = input.startingPool.homeTerrainId;
  const stepLedger: RoundStepLedgerEntry[] = [];

  for (const step of input.steps) {
    const warnings: string[] = [];
    let label = step.label ?? '';
    let summary = '';

    switch (step.type) {
      case 'terraform_build': {
        const target = step.targetTerrainId ?? homeTerrainId;
        const dist = getTerraformDistance(homeTerrainId, target);
        const freeSpades = Math.max(0, step.freeSpades ?? 0);
        const paidSpades = Math.max(0, dist - freeSpades);
        const spadeTools = paidSpades * spadeCostTools;
        const wsCoins = step.workshopCoins ?? 2;
        const wsTools = step.workshopTools ?? 1;
        tools -= spadeTools + wsTools;
        coins -= wsCoins;
        const targetName = TERRAINS.find((t) => t.id === target)?.namePt ?? target;
        label = label || `Terraformar (${targetName}) + Oficina`;
        summary = `${dist} pá(s) (${freeSpades} grátis), custo: -${spadeTools + wsTools} Ferr., -${wsCoins} Moedas`;
        break;
      }
      case 'upgrade_guild': {
        const costCoins = step.hasAdjacentOpponent ? 3 : 6;
        tools -= 2;
        coins -= costCoins;
        label = label || (step.hasAdjacentOpponent ? 'Guilda (c/ vizinho)' : 'Guilda (s/ vizinho)');
        summary = `Custo: -2 Ferr., -${costCoins} Moedas`;
        break;
      }
      case 'upgrade_school': {
        tools -= 3;
        coins -= 5;
        label = label || 'Construir Escola';
        summary = 'Custo: -3 Ferr., -5 Moedas (+1 Competência)';
        break;
      }
      case 'upgrade_palace': {
        tools -= 4;
        coins -= 6;
        label = label || 'Construir Palácio';
        summary = 'Custo: -4 Ferr., -6 Moedas (+Peça de Palácio)';
        break;
      }
      case 'upgrade_university': {
        tools -= 3;
        coins -= 8;
        label = label || 'Construir Universidade';
        summary = 'Custo: -3 Ferr., -8 Moedas (+1 Competência)';
        break;
      }
      case 'develop_innovation': {
        if (innovationsOwnedCount >= 3) {
          warnings.push('Limite máximo de 3 Inovações por partida já atingido.');
        }
        const bookCost = 5 + innovationsOwnedCount;
        books -= bookCost;
        innovationsOwnedCount += 1;
        label = label || `Desenvolver ${innovationsOwnedCount}ª Inovação`;
        summary = `Custo: -${bookCost} Livros`;
        break;
      }
      case 'power_action': {
        const powerCost = Math.max(0, step.powerCost ?? 4);
        const needBurn = Math.max(0, powerCost - bowl3);
        const canBurn = Math.floor(bowl2 / 2);
        if (needBurn > 0 && needBurn <= canBurn) {
          bowl2 -= needBurn * 2;
          bowl3 += needBurn;
          warnings.push(`Queima automática aplicada: ${needBurn} ficha(s) da Tigela II.`);
        } else if (needBurn > canBurn) {
          warnings.push(`Poder insuficiente na Tigela III mesmo queimando Tigela II (faltam ${needBurn - canBurn}P).`);
        }
        bowl3 -= powerCost;
        bowl1 += powerCost;
        const rc = step.rewardCoins ?? 0;
        const rt = step.rewardTools ?? 0;
        const rs = step.rewardScholars ?? 0;
        const rb = step.rewardBooks ?? 0;
        coins += rc;
        tools += rt;
        scholars += rs;
        books += rb;
        label = label || `Ação de Poder (${powerCost}P)`;
        const rewards: string[] = [];
        if (rc) rewards.push(`+${rc} Moedas`);
        if (rt) rewards.push(`+${rt} Ferr.`);
        if (rs) rewards.push(`+${rs} Estud.`);
        if (rb) rewards.push(`+${rb} Livros`);
        if (step.rewardFreeSpades) rewards.push(`${step.rewardFreeSpades} pá(s) grátis`);
        summary = `-${powerCost} Poder III→I${rewards.length ? ` | ${rewards.join(', ')}` : ''}`;
        break;
      }
      case 'send_scholar': {
        scholars -= 1;
        label = label || 'Enviar Estudioso para Ciência';
        summary = 'Custo: -1 Estudioso';
        break;
      }
      case 'advance_track': {
        const isTf = step.track === 'terraforming';
        const cCoins = step.costCoins ?? (isTf ? 5 : 4);
        const cTools = step.costTools ?? (isTf ? 2 : 0);
        const cScholars = step.costScholars ?? 1;
        coins -= cCoins;
        tools -= cTools;
        scholars -= cScholars;
        if (isTf && spadeCostTools > 1) {
          spadeCostTools -= 1;
        }
        label = label || (isTf ? 'Melhorar Terraformação' : 'Melhorar Navegação');
        summary = `Custo: -${cScholars} Estud., -${cTools} Ferr., -${cCoins} Moedas${isTf ? ` (Pá agora ${spadeCostTools} Ferr.)` : ''}`;
        break;
      }
      case 'passive_power': {
        const cycle = simulatePowerCycle({
          bowl1,
          bowl2,
          bowl3,
          passiveGain: step.gain ?? 0,
          burnCount: 0,
        });
        bowl1 = cycle.finalBowl1;
        bowl2 = cycle.finalBowl2;
        bowl3 = cycle.finalBowl3;
        totalVpLeechCost += cycle.vpCost;
        label = label || `Ganho Passivo (+${cycle.actualPassiveGain}P)`;
        summary = `+${cycle.actualPassiveGain} Poder (custo: -${cycle.vpCost} PV)`;
        break;
      }
      case 'burn_power': {
        const cycle = simulatePowerCycle({
          bowl1,
          bowl2,
          bowl3,
          passiveGain: 0,
          burnCount: step.count ?? 1,
        });
        bowl1 = cycle.finalBowl1;
        bowl2 = cycle.finalBowl2;
        bowl3 = cycle.finalBowl3;
        if (cycle.burnInvalid) {
          warnings.push('Tigela II não tinha fichas suficientes para toda a queima solicitada.');
        }
        label = label || `Queimar ${cycle.burnApplied} Poder`;
        summary = `Queima II→III (${cycle.burnApplied} destruída(s), +${cycle.burnApplied} em III)`;
        break;
      }
      case 'custom_adjustment': {
        const dc = step.deltaCoins ?? 0;
        const dt = step.deltaTools ?? 0;
        const ds = step.deltaScholars ?? 0;
        const db = step.deltaBooks ?? 0;
        const dp = step.deltaBowl3 ?? 0;
        coins += dc;
        tools += dt;
        scholars += ds;
        books += db;
        bowl3 += dp;
        label = label || 'Ajuste / Ação de Facção ou Palácio';
        const parts: string[] = [];
        if (dc) parts.push(`${dc > 0 ? '+' : ''}${dc} Moedas`);
        if (dt) parts.push(`${dt > 0 ? '+' : ''}${dt} Ferr.`);
        if (ds) parts.push(`${ds > 0 ? '+' : ''}${ds} Estud.`);
        if (db) parts.push(`${db > 0 ? '+' : ''}${db} Livros`);
        if (dp) parts.push(`${dp > 0 ? '+' : ''}${dp} Poder III`);
        summary = parts.join(', ') || 'Sem alteração';
        break;
      }
    }

    stepLedger.push({
      stepId: step.id,
      type: step.type,
      label,
      summary,
      warnings,
      snapshot: {
        coins,
        tools,
        scholars,
        books,
        bowl1,
        bowl2,
        bowl3,
        spadeCostTools,
        innovationsOwnedCount,
      },
    });
  }

  // Auto-deficit free conversion solver (official free actions)
  // Order: books (5P) -> scholars (5P) -> tools (1S->1T, then 3P->1T) -> coins (1T/1B/1S->1C, then 1P->1C)
  let cCoins = coins;
  let cTools = tools;
  let cScholars = scholars;
  let cBooks = books;
  let availPower3 = bowl3;
  const availBurnPairs = Math.floor(Math.max(0, bowl2) / 2);
  let totalPowerNeeded = 0;

  const isFeasibleDirectly = cCoins >= 0 && cTools >= 0 && cScholars >= 0 && cBooks >= 0 && availPower3 >= 0;
  const conversionSuggestions: string[] = [];

  // Track power already negative from power actions
  if (availPower3 < 0) {
    totalPowerNeeded += Math.abs(availPower3);
    availPower3 = 0;
  }

  // 1. Books deficit (only 5 Power III -> 1 Book)
  if (cBooks < 0) {
    const missBooks = Math.abs(cBooks);
    const powerCost = missBooks * 5;
    totalPowerNeeded += powerCost;
    conversionSuggestions.push(`Converter ${powerCost} Poder III → ${missBooks} Livro(s) (5:1)`);
    cBooks = 0;
  }

  // 2. Scholars deficit (only 5 Power III -> 1 Scholar)
  if (cScholars < 0) {
    const missScholars = Math.abs(cScholars);
    const powerCost = missScholars * 5;
    totalPowerNeeded += powerCost;
    conversionSuggestions.push(`Converter ${powerCost} Poder III → ${missScholars} Estudioso(s) (5:1)`);
    cScholars = 0;
  }

  // 3. Tools deficit (excess Scholars 1:1, then 3 Power III -> 1 Tool)
  if (cTools < 0) {
    let missTools = Math.abs(cTools);
    if (cScholars > 0) {
      const usedScholars = Math.min(cScholars, missTools);
      cScholars -= usedScholars;
      missTools -= usedScholars;
      conversionSuggestions.push(`Rebaixar ${usedScholars} Estudioso(s) → ${usedScholars} Ferramenta(s) (1:1)`);
    }
    if (missTools > 0) {
      const powerCost = missTools * 3;
      totalPowerNeeded += powerCost;
      conversionSuggestions.push(`Converter ${powerCost} Poder III → ${missTools} Ferramenta(s) (3:1)`);
    }
    cTools = 0;
  }

  // 4. Coins deficit (excess Tools 1:1, Books 1:1, Scholars 1:1, then 1 Power III -> 1 Coin)
  if (cCoins < 0) {
    let missCoins = Math.abs(cCoins);
    if (cTools > 0) {
      const usedTools = Math.min(cTools, missCoins);
      cTools -= usedTools;
      missCoins -= usedTools;
      conversionSuggestions.push(`Converter ${usedTools} Ferramenta(s) → ${usedTools} Moeda(s) (1:1)`);
    }
    if (missCoins > 0 && cBooks > 0) {
      const usedBooks = Math.min(cBooks, missCoins);
      cBooks -= usedBooks;
      missCoins -= usedBooks;
      conversionSuggestions.push(`Converter ${usedBooks} Livro(s) → ${usedBooks} Moeda(s) (1:1)`);
    }
    if (missCoins > 0 && cScholars > 0) {
      const usedScholars = Math.min(cScholars, missCoins);
      cScholars -= usedScholars;
      missCoins -= usedScholars;
      conversionSuggestions.push(`Rebaixar ${usedScholars} Estudioso(s) → ${usedScholars} Moeda(s) (via Ferr.)`);
    }
    if (missCoins > 0) {
      totalPowerNeeded += missCoins;
      conversionSuggestions.push(`Converter ${missCoins} Poder III → ${missCoins} Moeda(s) (1:1)`);
    }
    cCoins = 0;
  }

  let extraBurnNeeded = 0;
  let remainingPowerDeficit = 0;

  if (totalPowerNeeded > availPower3) {
    const gapPower = totalPowerNeeded - availPower3;
    if (gapPower <= availBurnPairs) {
      extraBurnNeeded = gapPower;
      conversionSuggestions.unshift(
        `Queimar ${extraBurnNeeded} ficha(s) da Tigela II (${extraBurnNeeded * 2} movidas/gastas) para gerar +${extraBurnNeeded} Poder III`
      );
    } else {
      extraBurnNeeded = availBurnPairs;
      remainingPowerDeficit = gapPower - availBurnPairs;
      if (availBurnPairs > 0) {
        conversionSuggestions.unshift(
          `Mesmo queimando ${availBurnPairs} par(es) da Tigela II, ainda faltam ${remainingPowerDeficit} Poder III.`
        );
      }
    }
  }

  const isFeasibleWithConversions = remainingPowerDeficit === 0;

  return {
    isFeasibleDirectly,
    isFeasibleWithConversions,
    conversionSuggestions,
    remainingDeficit: {
      coins: coins < 0 && !isFeasibleWithConversions ? Math.abs(coins) : 0,
      tools: tools < 0 && !isFeasibleWithConversions ? Math.abs(tools) : 0,
      scholars: scholars < 0 && !isFeasibleWithConversions ? Math.abs(scholars) : 0,
      books: books < 0 && !isFeasibleWithConversions ? Math.abs(books) : 0,
      powerBowl3: remainingPowerDeficit,
    },
    extraBurnNeeded,
    totalVpLeechCost,
    stepLedger,
    finalResources: {
      coins,
      tools,
      scholars,
      books,
      bowl1,
      bowl2,
      bowl3,
      spadeCostTools,
      innovationsOwnedCount,
      maxImmediatelySpendablePower: Math.max(0, bowl3) + Math.floor(Math.max(0, bowl2) / 2),
    },
  };
}

export function buildDraftOrder(
  playerCount: number,
  format: DraftFormat = 'reverse_snake'
): DraftPickSlot[] {
  const n = Math.min(5, Math.max(2, Math.floor(playerCount)));
  const waves: Array<{ wave: 1 | 2 | 3 | 4; seats: number[] }> = [];
  const asc = Array.from({ length: n }, (_, i) => i + 1);
  const desc = [...asc].reverse();

  if (format === 'reverse_snake') {
    waves.push({ wave: 1, seats: desc });
    waves.push({ wave: 2, seats: asc });
    waves.push({ wave: 3, seats: desc });
    waves.push({ wave: 4, seats: asc });
  } else if (format === 'standard_snake') {
    waves.push({ wave: 1, seats: asc });
    waves.push({ wave: 2, seats: desc });
    waves.push({ wave: 3, seats: asc });
    waves.push({ wave: 4, seats: desc });
  } else {
    waves.push({ wave: 1, seats: asc });
    waves.push({ wave: 2, seats: asc });
    waves.push({ wave: 3, seats: asc });
    waves.push({ wave: 4, seats: asc });
  }

  const raw: DraftPickSlot[] = [];
  let pickNumber = 1;
  for (const w of waves) {
    for (const seat of w.seats) {
      raw.push({ pickNumber, wave: w.wave, seat, isBackToBack: false });
      pickNumber += 1;
    }
  }

  for (let i = 0; i < raw.length; i++) {
    const prev = raw[i - 1];
    const next = raw[i + 1];
    raw[i].isBackToBack = Boolean(
      (prev && prev.seat === raw[i].seat) || (next && next.seat === raw[i].seat)
    );
  }

  return raw;
}

function scoreRoundBonusForSetup(
  bc: BonusCardItem,
  factionId: string,
  palace: PalaceItem | undefined,
  activeRounds: Array<{ round: number; tile: RoundScoringItem }>,
  combinedTags: Set<string>
): { score: number; reason: string } {
  const overlap = bc.synergyTags.filter((tag) => combinedTags.has(tag));
  let score = 3 + overlap.length * 1.5;
  const highlights: string[] = [];

  const r1Id = activeRounds.find((a) => a.round === 1)?.tile.id ?? '';
  const r2Id = activeRounds.find((a) => a.round === 2)?.tile.id ?? '';
  const r1Tags = new Set(activeRounds.find((a) => a.round === 1)?.tile.synergyTags ?? []);

  if (bc.id === 'rb-river-reach') {
    if (factionId === 'navigators') {
      score += 5.5;
      highlights.push('combo Navegadores (+4 PV por Oficina no rio!)');
    } else if (r1Tags.has('workshops')) {
      score += 2.5;
      highlights.push('alinha com Oficina na R1');
    }
  } else if (bc.id === 'rb-pass-palace') {
    if (factionId === 'monks') {
      score += 5.5;
      highlights.push('Universidade inicial dos Monges já garante +4 PV grátis!');
    } else if (palace?.timing === 'early') {
      score += 3;
      highlights.push('ótimo se erguer o Palácio já na R1');
    }
  } else if (bc.id === 'rb-spade-book') {
    if (factionId === 'goblins') {
      score += 4.5;
      highlights.push('Pá grátis ativa +2$ dos Goblins');
    } else if (factionId === 'philosophers' || factionId === 'inventors') {
      score += 3.5;
      highlights.push('1 Livro cedo acelera Inovação');
    }
    if (r1Id === 'rs-spade-engineering') {
      score += 2.5;
      highlights.push('pontua Terraformação na R1');
    }
  } else if (bc.id === 'rb-guild-power') {
    if (r1Id === 'rs-guild-law' || r1Id === 'rs-guild-medicine') {
      score += 3.5;
      highlights.push('empilha +3 PV com Guilda na R1');
    }
    if (factionId === 'illusionists' || factionId === 'psychics' || factionId === 'omar') {
      score += 2.5;
      highlights.push('alimenta economia/ações de Poder');
    }
  } else if (bc.id === 'rb-power-coins') {
    if (factionId === 'illusionists' || factionId === 'psychics') {
      score += 4.5;
      highlights.push('dispara Ações de Poder disputadas logo na R1');
    } else if (factionId === 'monks') {
      score += 2.5;
      highlights.push('alivia liquidez inicial dos Monges');
    }
  } else if (bc.id === 'rb-coins-6') {
    if (factionId === 'monks' || factionId === 'inventors') {
      score += 4;
      highlights.push('liquidez essencial na abertura');
    } else if (r1Tags.has('guilds') || r1Tags.has('schools')) {
      score += 2.5;
      highlights.push('banca upgrade na R1');
    }
  } else if (bc.id === 'rb-level-tools') {
    if (factionId === 'blessed' || factionId === 'felines' || factionId === 'navigators') {
      score += 3;
      highlights.push('acelera Ciência + Ferramentas na R1');
    } else if (factionId === 'goblins') {
      score += 2.5;
      highlights.push('+2 Ferramentas turbinam terraformação');
    }
    if (r1Id === 'rs-science-medicine') {
      score += 2.5;
      highlights.push('pontua Ciência na R1');
    }
  } else if (bc.id === 'rb-pass-school') {
    if (r1Id === 'rs-school-banking' || r2Id === 'rs-school-banking') {
      score += 3.5;
      highlights.push('sinergia direta com Escola cedo');
    }
    if (factionId === 'philosophers' || factionId === 'inventors') {
      score += 2.5;
      highlights.push('impulsiona corrida de Competências/Livros');
    }
  } else if (bc.id === 'rb-scholar') {
    if (factionId === 'blessed' || factionId === 'philosophers') {
      score += 3.5;
      highlights.push('acelera trilhas científicas');
    }
    if (r1Id === 'rs-science-medicine') {
      score += 2.5;
      highlights.push('pontua avanço de Ciência na R1');
    }
  } else if (bc.id === 'rb-bridge-book') {
    if (factionId === 'moles' || factionId === 'felines' || factionId === 'philosophers') {
      score += 3;
      highlights.push('conecta rede e gera 1 Livro cedo');
    }
  }

  const finalScore = Math.min(12, Math.max(0, Math.round(score)));
  const reason =
    highlights.length > 0
      ? highlights.join(' · ')
      : overlap.length > 0
        ? `Combina com ${overlap.slice(0, 3).join(', ')} no seu setup.`
        : bc.description;

  return { score: finalScore, reason };
}

export function analyzeDraftSynergy(input: DraftAnalysisInput): DraftAnalysisResult {
  const activeRounds = input.roundScoringIds
    .map((id, idx) => ({
      round: idx + 1,
      tile: ROUND_SCORINGS.find((r) => r.id === id),
    }))
    .filter((entry): entry is { round: number; tile: (typeof ROUND_SCORINGS)[number] } => Boolean(entry.tile));

  const explicitSciences = (input.roundScienceIds ?? []).filter((s): s is ScienceId => Boolean(s));
  const roundSciences: ScienceId[] =
    explicitSciences.length > 0
      ? explicitSciences
      : activeRounds.map((a) => a.tile.scienceId);
  const uniqueSciences = new Set(roundSciences);

  const poolInnovations =
    input.availableInnovationIds.length > 0
      ? INNOVATIONS.filter((inn) => input.availableInnovationIds.includes(inn.id))
      : INNOVATIONS;

  const poolBookActions =
    input.availableBookActionIds && input.availableBookActionIds.length > 0
      ? BOOK_ACTIONS.filter((ba) => input.availableBookActionIds!.includes(ba.id))
      : [];

  const oppBonusCards = new Set(input.opponentBonusCardIds ?? []);
  const poolBonusCards = input.myLockedBonusCardId
    ? BONUS_CARDS.filter((bc) => bc.id === input.myLockedBonusCardId)
    : input.availableBonusCardIds && input.availableBonusCardIds.length > 0
      ? BONUS_CARDS.filter((bc) => input.availableBonusCardIds!.includes(bc.id) && !oppBonusCards.has(bc.id))
      : BONUS_CARDS.filter((bc) => !oppBonusCards.has(bc.id));

  const oppFactions = new Set(input.opponentFactionIds ?? []);
  const oppTerrains = new Set(input.opponentTerrainIds ?? []);
  const oppPalaces = new Set(input.opponentPalaceIds ?? []);

  const usePoolMode =
    Boolean(input.autoGenerateFromPool) || !input.candidates || input.candidates.length === 0;

  let candidateList: DraftCandidate[] = [];
  let poolSummary = '';

  if (usePoolMode) {
    const factionsPool = input.myLockedFactionId
      ? [input.myLockedFactionId]
      : (input.availableFactionIds && input.availableFactionIds.length > 0
          ? input.availableFactionIds
          : FACTIONS.map((f) => f.id)
        ).filter((id) => !oppFactions.has(id));

    const terrainsPool = input.myLockedTerrainId
      ? [input.myLockedTerrainId]
      : (input.availableTerrainIds && input.availableTerrainIds.length > 0
          ? input.availableTerrainIds
          : TERRAINS.map((t) => t.id)
        ).filter((id) => !oppTerrains.has(id));

    const palacesPool = input.myLockedPalaceId
      ? [input.myLockedPalaceId]
      : (input.availablePalaceIds && input.availablePalaceIds.length > 0
          ? input.availablePalaceIds
          : PALACES.map((p) => p.id)
        ).filter((id) => !oppPalaces.has(id));

    for (const factionId of factionsPool) {
      for (const terrainId of terrainsPool) {
        for (const palaceId of palacesPool) {
          candidateList.push({
            id: `${factionId}|${terrainId}|${palaceId}`,
            factionId,
            terrainId,
            palaceId,
          });
        }
      }
    }
    poolSummary = `${factionsPool.length} raça(s) × ${terrainsPool.length} cor(es) × ${palacesPool.length} palácio(s) × ${poolBonusCards.length} bônus`;
  } else {
    candidateList = input.candidates ?? [];
    poolSummary = `${candidateList.length} combinação(ões) manual(is) avaliada(s)`;
  }

  const totalCombinationsEvaluated = candidateList.length;

  const allScored: DraftCandidateAnalysis[] = candidateList.map((candidate) => {
    const faction = FACTIONS.find((f) => f.id === candidate.factionId);
    const terrain = TERRAINS.find((t) => t.id === candidate.terrainId);
    const palace = PALACES.find((p) => p.id === candidate.palaceId);

    const factionTags = new Set(faction?.synergyTags ?? []);
    const palaceTags = new Set(palace?.synergyTags ?? []);
    const combinedTags = new Set([...factionTags, ...palaceTags]);

    // 1. Faction + Palace overlap (max 28)
    const sharedTags = [...factionTags].filter((tag) => palaceTags.has(tag));
    let timingSynergyBonus = 0;
    if (
      (candidate.factionId === 'philosophers' || candidate.factionId === 'inventors') &&
      (palace?.synergyTags.includes('books') || palace?.synergyTags.includes('schools'))
    ) {
      timingSynergyBonus = 3;
    } else if (candidate.factionId === 'felines' && palace?.synergyTags.includes('cities')) {
      timingSynergyBonus = 3;
    } else if (candidate.factionId === 'psychics' && palace?.synergyTags.includes('power')) {
      timingSynergyBonus = 3;
    } else if (candidate.factionId === 'illusionists' && palace?.synergyTags.includes('power')) {
      timingSynergyBonus = 3;
    } else if (candidate.factionId === 'moles' && palace?.synergyTags.includes('network')) {
      timingSynergyBonus = 3;
    } else if (candidate.factionId === 'navigators' && (palace?.synergyTags.includes('shipping') || palace?.synergyTags.includes('workshops'))) {
      timingSynergyBonus = 3;
    } else if (candidate.factionId === 'goblins' && palace?.synergyTags.includes('terraforming')) {
      timingSynergyBonus = 3;
    }
    const factionPalace = Math.min(28, Math.round(9 + sharedTags.length * 6.5 + timingSynergyBonus));

    // 2. Round Scoring + Round Science Bonus (max 24: 18 scoring + 6 science)
    let timingRaw = 0;
    for (const { round, tile } of activeRounds) {
      const tagMatches = tile.synergyTags.filter((tag) => combinedTags.has(tag)).length;
      if (tagMatches > 0) {
        const idealBoost = tile.idealRounds.includes(round) ? 1.3 : 0.9;
        timingRaw += tagMatches * 2.4 * idealBoost;
      }
    }
    const scoringPart = activeRounds.length > 0 ? Math.min(18, Math.round(timingRaw)) : 9;

    let sciencePart = 3;
    if (roundSciences.length > 0) {
      sciencePart = 1;
      if (candidate.factionId === 'blessed') {
        sciencePart = uniqueSciences.size >= 3 ? 6 : 4;
      } else if (candidate.factionId === 'felines') {
        const fmCount = roundSciences.filter((s) => s === 'banking' || s === 'medicine').length;
        sciencePart = fmCount >= 2 ? 6 : fmCount >= 1 ? 4 : 2;
      } else if (candidate.factionId === 'navigators') {
        const lawCount = roundSciences.filter((s) => s === 'law').length;
        sciencePart = lawCount >= 2 ? 6 : lawCount >= 1 ? 4 : 3;
      } else if (combinedTags.has('science') || combinedTags.has('scholars')) {
        sciencePart = Math.min(6, 2 + Math.round(roundSciences.length * 0.7));
      } else {
        sciencePart = 2;
      }
    }
    const roundTiming = Math.min(24, scoringPart + sciencePart);

    // 3. Available Innovations synergy (max 14)
    const scoredInnovations = poolInnovations
      .map((inn) => {
        const overlap = inn.synergyTags.filter((tag) => combinedTags.has(tag));
        return { inn, score: overlap.length, overlap };
      })
      .sort((a, b) => b.score - a.score);

    const topInnScore = scoredInnovations.slice(0, 3).reduce((acc, s) => acc + s.score, 0);
    const innovations = Math.min(14, Math.round(topInnScore * 1.7));

    // 4. Round Bonus R1 (max 12) — dedicated pillar!
    const manualBonus = candidate.bonusCardId
      ? BONUS_CARDS.find((bc) => bc.id === candidate.bonusCardId)
      : undefined;
    let roundBonus = 0;
    let recommendedBonusCard: DraftCandidateAnalysis['recommendedBonusCard'] = null;
    if (manualBonus) {
      const evaluated = scoreRoundBonusForSetup(manualBonus, candidate.factionId, palace, activeRounds, combinedTags);
      roundBonus = evaluated.score;
      recommendedBonusCard = { id: manualBonus.id, namePt: manualBonus.namePt, reason: evaluated.reason };
    } else if (poolBonusCards.length > 0) {
      const rankedBonus = poolBonusCards
        .map((bc) => ({
          bc,
          ...scoreRoundBonusForSetup(bc, candidate.factionId, palace, activeRounds, combinedTags),
        }))
        .sort((a, b) => b.score - a.score);
      const bestBc = rankedBonus[0];
      roundBonus = bestBc.score;
      recommendedBonusCard = {
        id: bestBc.bc.id,
        namePt: bestBc.bc.namePt,
        reason: bestBc.reason,
      };
    }

    // 5. Book Actions (max 8)
    let tableExtras = 4;
    if (poolBookActions.length > 0) {
      const baScore = poolBookActions
        .map((ba) => ba.synergyTags.filter((tag) => combinedTags.has(tag)).length)
        .sort((a, b) => b - a)
        .slice(0, 2)
        .reduce((acc, v) => acc + v, 0);
      tableExtras = Math.min(8, 2 + baScore * 2);
    }

    // 6. Terrain Wheel Contention vs opponents (max 14)
    const distance1Neighbors: string[] = [];
    const distance2Neighbors: string[] = [];
    for (const oppTerrainId of input.opponentTerrainIds) {
      const dist = getTerraformDistance(candidate.terrainId, oppTerrainId);
      const oppName = TERRAINS.find((t) => t.id === oppTerrainId)?.namePt ?? oppTerrainId;
      if (dist === 1) distance1Neighbors.push(oppName);
      if (dist === 2) distance2Neighbors.push(oppName);
    }

    let mapSafety = 11;
    let mapContentionAlert = 'Sem vizinhos imediatos informados na Roda de Terrenos.';
    if (distance1Neighbors.length >= 2) {
      const mobileFaction = candidate.factionId === 'moles' || candidate.factionId === 'navigators';
      mapSafety = mobileFaction ? 9 : 6;
      mapContentionAlert = mobileFaction
        ? `Disputa de 1 pá com ${distance1Neighbors.join(', ')}, mas ${faction?.namePt} contornam bloqueios bem!`
        : `Alta disputa de 1 pá com ${distance1Neighbors.join(', ')}: excelente leech de Poder, mas risco de bloqueio cedo!`;
    } else if (distance1Neighbors.length === 1) {
      mapSafety = 14;
      mapContentionAlert = `Vizinho ideal (1 pá): ${distance1Neighbors[0]}. Bom equilíbrio entre Poder passivo e Guildas de 3$.`;
    } else if (distance2Neighbors.length >= 1) {
      mapSafety = 11;
      mapContentionAlert = `Distância média (2 pás) de ${distance2Neighbors.join(', ')}: expansão confortável com menor atrito.`;
    }

    const synergyScore = Math.min(
      100,
      Math.max(0, factionPalace + roundTiming + innovations + roundBonus + tableExtras + mapSafety)
    );

    const r1 = activeRounds.find((a) => a.round === 1)?.tile.namePt;
    const r2 = activeRounds.find((a) => a.round === 2)?.tile.namePt;
    const palaceTimingHint =
      palace?.timing === 'early'
        ? `Priorize ${palace.namePt} já na R1–R2 para extrair renda/ação por mais rodadas.`
        : palace?.timing === 'late'
          ? `Segure ${palace.namePt} para R4–R6 e foque em Oficinas/Guildas/Escolas na abertura.`
          : `Planeje ${palace?.namePt} entre R2 e R4 conforme o fluxo de moedas e vizinhos.`;

    const openingPlan = [
      palaceTimingHint,
      r1 ? `Rodada 1 foca ${r1}.` : '',
      r2 ? `Prepare Rodada 2 para ${r2}.` : '',
      recommendedBonusCard ? `Bônus da Rodada R1 ideal: ${recommendedBonusCard.namePt}.` : '',
      faction ? `Dica da facção: ${faction.bgaTips}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const topInnovations = scoredInnovations.slice(0, 3).map(({ inn, overlap }) => ({
      id: inn.id,
      namePt: inn.namePt,
      reason: overlap.length > 0 ? `Sinergia direta: ${overlap.join(', ')}` : inn.ongoingEffect,
    }));

    const format = input.draftFormat ?? 'reverse_snake';
    const seat = Math.min(input.playerCount, Math.max(1, input.mySeat ?? input.draftPosition ?? input.playerCount));
    const palaceShort = palace?.namePt.split('—')[0].trim() ?? 'o palácio';
    const draftOrderTip =
      format === 'reverse_snake'
        ? seat === input.playerCount
          ? `Reverse Snake 4 ondas (Seat ${seat}º em R1): faz o 1º pick geral! Trave ${faction?.namePt ?? 'a raça'} ou ${palaceShort} mais forte; depois tem cotovelo duplo nas ondas 2→3.`
          : seat === 1
            ? `Reverse Snake 4 ondas (Seat 1º em R1): tem cotovelo duplo nas ondas 1→2 e 3→4! Planeje pares (ex.: Palácio + Bônus da Rodada).`
            : `Reverse Snake 4 ondas (Seat ${seat}º em R1): priorize a peça com maior queda se roubarem (VOR) entre Raça, Cor, Palácio e Bônus R1.`
        : seat >= input.playerCount
          ? `Último no snake: você escolhe 2 peças seguidas — trave o par exato ${faction?.namePt} + ${palaceShort}!`
          : `Posição ${seat}º: priorize a peça mais disputada e observe se o vizinho de 1 pá na Roda já foi pego.`;

    const reasons: string[] = [];
    if (sharedTags.length > 0) {
      reasons.push(`Sinergia direta entre ${faction?.namePt} e ${palace?.namePt.split('—')[0].trim()}: ${sharedTags.slice(0, 4).join(', ')}.`);
    }
    if (roundSciences.length > 0 && sciencePart >= 4) {
      reasons.push(`Forte aproveitamento das Ciências bônus das rodadas (${roundSciences.length} selecionadas).`);
    }
    if (topInnovations[0]) {
      reasons.push(`Inovação-chave na mesa: ${topInnovations[0].namePt}.`);
    }
    if (recommendedBonusCard) {
      reasons.push(`Bônus da Rodada R1 ideal: ${recommendedBonusCard.namePt} (${recommendedBonusCard.reason}).`);
    }

    return {
      candidate: recommendedBonusCard
        ? { ...candidate, bonusCardId: recommendedBonusCard.id }
        : candidate,
      factionName: faction?.namePt ?? candidate.factionId,
      terrainName: terrain?.namePt ?? candidate.terrainId,
      palaceName: palace?.namePt ?? candidate.palaceId,
      synergyScore,
      marginOverNext: 0,
      whyBestChoice: '',
      reasons,
      draftOrderTip,
      recommendedBonusCard,
      scoreBreakdown: {
        factionPalace,
        roundTiming,
        innovations,
        roundBonus,
        tableExtras,
        mapSafety,
      },
      distance1Neighbors,
      distance2Neighbors,
      mapContentionAlert,
      sharedTags,
      openingPlan,
      topInnovations,
    };
  });

  allScored.sort(
    (a, b) =>
      b.synergyScore - a.synergyScore ||
      b.scoreBreakdown.factionPalace + b.scoreBreakdown.roundTiming + b.scoreBreakdown.roundBonus -
        (a.scoreBreakdown.factionPalace + a.scoreBreakdown.roundTiming + a.scoreBreakdown.roundBonus)
  );

  const limit = usePoolMode ? Math.min(30, input.topN ?? 8) : allScored.length;
  const rankedCandidates = allScored.slice(0, limit);

  for (let i = 0; i < rankedCandidates.length; i++) {
    const cur = rankedCandidates[i];
    const next = rankedCandidates[i + 1];
    const best = rankedCandidates[0];
    cur.marginOverNext = i === 0 ? (next ? cur.synergyScore - next.synergyScore : 0) : cur.synergyScore - best.synergyScore;

    const topPillar = [
      { label: 'sinergia Raça+Palácio', score: cur.scoreBreakdown.factionPalace / 28 },
      { label: 'alinhamento Rodadas+Ciências', score: cur.scoreBreakdown.roundTiming / 24 },
      { label: 'Inovações da mesa', score: cur.scoreBreakdown.innovations / 14 },
      { label: 'Bônus da Rodada R1', score: cur.scoreBreakdown.roundBonus / 12 },
      { label: 'Ações de Livro', score: cur.scoreBreakdown.tableExtras / 8 },
      { label: 'posição segura na Roda de Terrenos', score: cur.scoreBreakdown.mapSafety / 14 },
    ].sort((a, b) => b.score - a.score)[0];

    if (i === 0) {
      const marginTxt = next ? ` (+${cur.marginOverNext} pts acima de ${next.factionName} + ${next.terrainName})` : '';
      const sharedTxt = cur.sharedTags.length ? ` com tags em comum (${cur.sharedTags.slice(0, 3).join(', ')})` : '';
      cur.whyBestChoice = `Melhor escolha do draft${marginTxt}: domina em ${topPillar.label}${sharedTxt} entre ${totalCombinationsEvaluated} combinação(ões) avaliada(s).`;
    } else {
      cur.whyBestChoice = `Fica ${Math.abs(cur.marginOverNext)} pts atrás de ${best.factionName}, destacando-se em ${topPillar.label}.`;
    }
  }

  const draftFormat = input.draftFormat ?? 'reverse_snake';
  const draftOrder = buildDraftOrder(input.playerCount, draftFormat);
  const mySeat = Math.min(input.playerCount, Math.max(1, input.mySeat ?? input.draftPosition ?? input.playerCount));
  const lockedCount =
    Number(Boolean(input.myLockedFactionId)) +
    Number(Boolean(input.myLockedTerrainId)) +
    Number(Boolean(input.myLockedPalaceId)) +
    Number(Boolean(input.myLockedBonusCardId));
  const mySlots = draftOrder.filter((s) => s.seat === mySeat);
  const currentSlot = mySlots[lockedCount];
  const nextSlot = mySlots[lockedCount + 1];
  const opponentPicksUntilNextTurn =
    currentSlot && nextSlot ? Math.max(0, nextSlot.pickNumber - currentSlot.pickNumber - 1) : 0;
  const isBackToBackTurn = Boolean(currentSlot && nextSlot && opponentPicksUntilNextTurn === 0);

  const missingCategories: DraftCategory[] = [];
  if (!input.myLockedFactionId) missingCategories.push('faction');
  if (!input.myLockedTerrainId) missingCategories.push('terrain');
  if (!input.myLockedPalaceId) missingCategories.push('palace');
  if (!input.myLockedBonusCardId && poolBonusCards.length > 0) missingCategories.push('bonusCard');

  const categoryLabels: Record<DraftCategory, string> = {
    faction: 'Raça / Facção',
    terrain: 'Cor / Terreno',
    palace: 'Palácio',
    bonusCard: 'Bônus da Rodada',
  };

  let nextPickRecommendation: NextPickRecommendation;
  const bestOverall = allScored[0];

  if (!bestOverall || missingCategories.length === 0) {
    nextPickRecommendation = {
      isComplete: missingCategories.length === 0 && Boolean(bestOverall),
      recommendedCategory: null,
      recommendedId: null,
      recommendedName: null,
      secondBackToBackPick: null,
      opponentPicksUntilNextTurn: 0,
      isBackToBackTurn: false,
      headline:
        missingCategories.length === 0
          ? 'Draft completo! Pronto para iniciar a partida.'
          : 'Sem combinações livres no pool atual.',
      explanation:
        missingCategories.length === 0
          ? `Você travou ${bestOverall?.factionName ?? ''} + ${bestOverall?.terrainName ?? ''} + ${bestOverall?.palaceName ?? ''}${bestOverall?.recommendedBonusCard ? ` + ${bestOverall.recommendedBonusCard.namePt}` : ''}. Clique em Iniciar Partida!`
          : 'Adicione Raças, Cores, Palácios ou Bônus abertos para receber a recomendação.',
      categoryVorBreakdown: [],
    };
  } else {
    const tiePriority: Record<DraftCategory, number> = { faction: 4, palace: 3, bonusCard: 2, terrain: 1 };
    const categoryVorBreakdown: CategoryVorOption[] = missingCategories
      .map((category) => {
        if (category === 'bonusCard') {
          const recBonus = bestOverall.recommendedBonusCard;
          const recommendedId = recBonus?.id ?? poolBonusCards[0].id;
          const recommendedName = recBonus?.namePt ?? poolBonusCards[0].namePt;
          const bestPalace = PALACES.find((p) => p.id === bestOverall.candidate.palaceId);
          const bestFaction = FACTIONS.find((f) => f.id === bestOverall.candidate.factionId);
          const combined = new Set([
            ...(bestFaction?.synergyTags ?? []),
            ...(bestPalace?.synergyTags ?? []),
          ]);
          const otherBonuses = poolBonusCards.filter((bc) => bc.id !== recommendedId);
          const bestAltBonusScore = otherBonuses.length
            ? Math.max(
                ...otherBonuses.map(
                  (bc) => scoreRoundBonusForSetup(bc, bestOverall.candidate.factionId, bestPalace, activeRounds, combined).score
                )
              )
            : Math.max(0, bestOverall.scoreBreakdown.roundBonus - 4);
          const bestScoreWithPiece = bestOverall.synergyScore;
          const bestScoreWithoutPiece = Math.max(
            0,
            bestScoreWithPiece - Math.max(0, bestOverall.scoreBreakdown.roundBonus - bestAltBonusScore)
          );
          const valueOverReplacement = Math.max(0, bestScoreWithPiece - bestScoreWithoutPiece);
          return {
            category,
            categoryLabel: categoryLabels.bonusCard,
            recommendedId,
            recommendedName,
            bestScoreWithPiece,
            bestScoreWithoutPiece,
            valueOverReplacement,
          };
        }

        const recommendedId =
          category === 'faction'
            ? bestOverall.candidate.factionId
            : category === 'terrain'
              ? bestOverall.candidate.terrainId
              : bestOverall.candidate.palaceId;
        const recommendedName =
          category === 'faction'
            ? bestOverall.factionName
            : category === 'terrain'
              ? bestOverall.terrainName
              : bestOverall.palaceName.split('—')[0].trim();

        const bestWithout = allScored.find((c) => {
          const cid =
            category === 'faction'
              ? c.candidate.factionId
              : category === 'terrain'
                ? c.candidate.terrainId
                : c.candidate.palaceId;
          return cid !== recommendedId;
        });

        const bestScoreWithPiece = bestOverall.synergyScore;
        const bestScoreWithoutPiece = bestWithout
          ? bestWithout.synergyScore
          : Math.max(0, bestOverall.synergyScore - 15);
        const valueOverReplacement = Math.max(0, bestScoreWithPiece - bestScoreWithoutPiece);

        return {
          category,
          categoryLabel: categoryLabels[category],
          recommendedId,
          recommendedName,
          bestScoreWithPiece,
          bestScoreWithoutPiece,
          valueOverReplacement,
        };
      })
      .sort((a, b) => b.valueOverReplacement - a.valueOverReplacement || tiePriority[b.category] - tiePriority[a.category]);

    const top = categoryVorBreakdown[0];
    const secondCat = categoryVorBreakdown[1];
    const secondBackToBackPick =
      isBackToBackTurn && secondCat
        ? { category: secondCat.category, id: secondCat.recommendedId, name: secondCat.recommendedName }
        : null;

    const headline = secondBackToBackPick
      ? `Elbow duplo! Trave ${top.recommendedName} + ${secondBackToBackPick.name}`
      : `Trave ${top.categoryLabel}: ${top.recommendedName}`;

    const explanation = secondBackToBackPick
      ? `Você tem 2 escolhas seguidas no cotovelo do ${draftFormat === 'reverse_snake' ? 'Reverse Snake' : 'Snake'}! Trave agora ${top.recommendedName} e ${secondBackToBackPick.name} sem risco de bloqueio.`
      : `Entre agora e seu próximo pick há ${opponentPicksUntilNextTurn} escolha(s) de rivais. Se roubarem ${top.recommendedName}, seu score máximo cai -${top.valueOverReplacement} pts (maior queda entre as peças restantes).`;

    nextPickRecommendation = {
      isComplete: false,
      recommendedCategory: top.category,
      recommendedId: top.recommendedId,
      recommendedName: top.recommendedName,
      secondBackToBackPick,
      opponentPicksUntilNextTurn,
      isBackToBackTurn,
      headline,
      explanation,
      categoryVorBreakdown,
    };
  }

  return {
    rankedCandidates,
    totalCombinationsEvaluated,
    poolSummary,
    draftOrder,
    nextPickRecommendation,
  };
}

function awardMajorityPoints(
  entries: Array<{ id: string; value: number }>,
  rewards: readonly [number, number, number]
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const e of entries) result[e.id] = 0;

  // Official rule: only players with value > 0 qualify for majorities
  const eligible = entries.filter((e) => e.value > 0).sort((a, b) => b.value - a.value);

  let idx = 0;
  while (idx < eligible.length && idx < rewards.length) {
    const groupValue = eligible[idx].value;
    let endIdx = idx;
    while (endIdx < eligible.length && eligible[endIdx].value === groupValue) {
      endIdx += 1;
    }
    const tiedCount = endIdx - idx;
    const poolRewards = rewards.slice(idx, Math.min(rewards.length, endIdx));
    const totalPool = poolRewards.reduce((sum, val) => sum + val, 0);
    const perPlayer = Math.floor(totalPool / tiedCount);

    for (let k = idx; k < endIdx; k++) {
      result[eligible[k].id] = perPlayer;
    }
    idx = endIdx;
  }

  return result;
}

function computeStandings(players: EndGameProjectionInput['players']): EndGamePlayerBreakdown[] {
  const scienceMaps: Record<ScienceId, Record<string, number>> = {
    banking: awardMajorityPoints(
      players.map((p) => ({ id: p.id, value: Math.max(0, p.sciences.banking) })),
      [8, 4, 2]
    ),
    law: awardMajorityPoints(
      players.map((p) => ({ id: p.id, value: Math.max(0, p.sciences.law) })),
      [8, 4, 2]
    ),
    engineering: awardMajorityPoints(
      players.map((p) => ({ id: p.id, value: Math.max(0, p.sciences.engineering) })),
      [8, 4, 2]
    ),
    medicine: awardMajorityPoints(
      players.map((p) => ({ id: p.id, value: Math.max(0, p.sciences.medicine) })),
      [8, 4, 2]
    ),
  };

  const areaMap = awardMajorityPoints(
    players.map((p) => ({ id: p.id, value: Math.max(0, p.largestNetworkSize) })),
    [18, 12, 6]
  );

  const raw: EndGamePlayerBreakdown[] = players.map((p) => {
    const scienceVpByTrack: Record<ScienceId, number> = {
      banking: scienceMaps.banking[p.id] ?? 0,
      law: scienceMaps.law[p.id] ?? 0,
      engineering: scienceMaps.engineering[p.id] ?? 0,
      medicine: scienceMaps.medicine[p.id] ?? 0,
    };
    const scienceVpTotal =
      scienceVpByTrack.banking +
      scienceVpByTrack.law +
      scienceVpByTrack.engineering +
      scienceVpByTrack.medicine;

    const areaVp = areaMap[p.id] ?? 0;
    const equivalentCoins =
      Math.max(0, p.leftoverCoins) +
      Math.max(0, p.leftoverTools) +
      Math.max(0, p.leftoverScholars) +
      Math.max(0, p.leftoverBooks) +
      Math.max(0, p.leftoverPowerBowl3);
    const resourceVp = Math.floor(equivalentCoins / 5);

    const totalProjectedVp = p.currentVp + scienceVpTotal + areaVp + resourceVp + p.bonusEndGameVp;

    return {
      id: p.id,
      name: p.name,
      isMe: p.isMe,
      currentVp: p.currentVp,
      scienceVpByTrack,
      scienceVpTotal,
      areaVp,
      equivalentCoins,
      resourceVp,
      bonusEndGameVp: p.bonusEndGameVp,
      totalProjectedVp,
      rank: 1,
      gapToLeader: 0,
    };
  });

  raw.sort((a, b) => b.totalProjectedVp - a.totalProjectedVp);
  const leaderVp = raw[0]?.totalProjectedVp ?? 0;

  let rank = 1;
  for (let i = 0; i < raw.length; i++) {
    if (i > 0 && raw[i].totalProjectedVp < raw[i - 1].totalProjectedVp) {
      rank = i + 1;
    }
    raw[i].rank = rank;
    raw[i].gapToLeader = raw[i].totalProjectedVp - leaderVp;
  }

  return raw;
}

export function calculateEndGameProjection(input: EndGameProjectionInput): EndGameProjectionResult {
  const players = input.players;
  if (players.length === 0) {
    return { standings: [], leaderName: '-', leaderVp: 0, swingHints: [] };
  }

  const standings = computeStandings(players);
  const leader = standings[0];
  const mePlayer = players.find((p) => p.isMe) ?? players[0];
  const meBase = standings.find((s) => s.id === mePlayer.id)!;

  // Pick leading opponent for net swing comparison
  const mainOpponentId =
    standings.find((s) => s.id !== mePlayer.id)?.id ?? mePlayer.id;
  const oppBase = standings.find((s) => s.id === mainOpponentId)!;

  const candidates: SwingHint[] = [];

  for (const science of SCIENCES) {
    for (const delta of [1, 2]) {
      const currentVal = mePlayer.sciences[science.id];
      if (currentVal + delta > 12) continue;
      const cloned = players.map((p) =>
        p.id === mePlayer.id
          ? { ...p, sciences: { ...p.sciences, [science.id]: currentVal + delta } }
          : p
      );
      const after = computeStandings(cloned);
      const meAfter = after.find((s) => s.id === mePlayer.id)!;
      const oppAfter = after.find((s) => s.id === mainOpponentId)!;
      const vpGainForMe = meAfter.totalProjectedVp - meBase.totalProjectedVp;
      const vpLossForLeader = oppBase.totalProjectedVp - oppAfter.totalProjectedVp;
      const netSwing = vpGainForMe + vpLossForLeader;
      if (netSwing > 0) {
        candidates.push({
          id: `sci-${science.id}-${delta}`,
          actionLabel: `+${delta} em ${science.namePt}`,
          vpGainForMe,
          vpLossForLeader,
          netSwing,
          detail:
            vpLossForLeader > 0
              ? `Você ganha +${vpGainForMe} PV e ${oppBase.name} perde -${vpLossForLeader} PV.`
              : `Você ganha +${vpGainForMe} PV na maioria de ${science.namePt}.`,
          whyBestMove:
            vpLossForLeader > 0
              ? `Gera um saldo líquido de +${netSwing} PV direto contra ${oppBase.name} ao tomar posição em ${science.namePt}.`
              : `Entrega +${vpGainForMe} PV imediatos sem depender de perda do líder na trilha de ${science.namePt}.`,
          efficiencyBadge: vpLossForLeader > 0 ? 'Vira Maioria' : delta === 1 ? 'Custo Baixo' : 'Salto Duplo',
        });
      }
    }
  }

  for (const delta of [1, 2]) {
    const cloned = players.map((p) =>
      p.id === mePlayer.id ? { ...p, largestNetworkSize: p.largestNetworkSize + delta } : p
    );
    const after = computeStandings(cloned);
    const meAfter = after.find((s) => s.id === mePlayer.id)!;
    const oppAfter = after.find((s) => s.id === mainOpponentId)!;
    const vpGainForMe = meAfter.totalProjectedVp - meBase.totalProjectedVp;
    const vpLossForLeader = oppBase.totalProjectedVp - oppAfter.totalProjectedVp;
    const netSwing = vpGainForMe + vpLossForLeader;
    if (netSwing > 0) {
      candidates.push({
        id: `net-${delta}`,
        actionLabel: `+${delta} na Maior Rede`,
        vpGainForMe,
        vpLossForLeader,
        netSwing,
        detail:
          vpLossForLeader > 0
            ? `Você ganha +${vpGainForMe} PV e ${oppBase.name} perde -${vpLossForLeader} PV na Área.`
            : `Você ganha +${vpGainForMe} PV na maioria de Maior Rede.`,
        whyBestMove:
          vpLossForLeader > 0
            ? `Vira a disputa de Maior Rede (18/12/6 PV), criando um swing decisivo de +${netSwing} PV contra ${oppBase.name}.`
            : `Aumenta seus pontos na maioria de Área (+${vpGainForMe} PV) consolidando sua colocação.`,
        efficiencyBadge: vpLossForLeader > 0 ? 'Swing de Área' : 'Consolida Rede',
      });
    }
  }

  // Deduplicate keeping smaller delta when swing is identical
  candidates.sort((a, b) => b.netSwing - a.netSwing || a.id.localeCompare(b.id));
  const bestByCategory = new Map<string, SwingHint>();
  for (const hint of candidates) {
    const category = hint.id.replace(/-[12]$/, '');
    const existing = bestByCategory.get(category);
    if (!existing || hint.netSwing > existing.netSwing) {
      bestByCategory.set(category, hint);
    }
  }
  const swingHints = [...bestByCategory.values()]
    .sort((a, b) => b.netSwing - a.netSwing)
    .slice(0, 3);

  if (swingHints[0]) {
    swingHints[0].efficiencyBadge = 'Maior Swing';
  }

  return {
    standings,
    leaderName: leader.name,
    leaderVp: leader.totalProjectedVp,
    swingHints,
  };
}

interface CandidateSpec {
  actionId: string;
  title: string;
  category: RecommendedMove['category'];
  costCoins: number;
  costTools: number;
  costScholars: number;
  costBooks: number;
  powerCost: number;
  gainCoins?: number;
  gainTools?: number;
  gainScholars?: number;
  gainBooks?: number;
  costSummary: string;
  consumedPowerAction?: keyof PowerActionsAvailability;
  spadesUsed: number;
  freeSpadesSaved: number;
  isBuildOrUpgrade: boolean;
  triggersWorkshop: boolean;
  triggersGuild: boolean;
  triggersSchool: boolean;
  triggersPalace: boolean;
  triggersUniversity: boolean;
  triggersInnovation: boolean;
  triggersScience: boolean;
  triggersCompetency: boolean;
  immediateAndRoundVp: number;
  economicReturnVp: number;
  strategicAndTempoVp: number;
  extraReasons: string[];
  extraTradeoffs: string[];
  applyPostEffect: (delta: MoveApplyDelta) => void;
}

function solveActionAffordability(
  base: BestMoveInput['resources'],
  spec: CandidateSpec
): {
  feasible: boolean;
  burnUsed: number;
  conversionRecipe: string[];
  missingSummary: string;
  applyDelta: MoveApplyDelta;
  leftoverCoinsEq: number;
  remainingCoins: number;
  remainingTools: number;
  remainingScholars: number;
  remainingBooks: number;
  remainingBowl1: number;
  remainingBowl2: number;
  remainingBowl3: number;
} {
  let coins = base.coins - spec.costCoins;
  let tools = base.tools - spec.costTools;
  let scholars = base.scholars - spec.costScholars;
  let books = base.books - spec.costBooks;
  let bowl1 = base.bowl1;
  let bowl2 = base.bowl2;
  let bowl3 = base.bowl3;

  const recipe: string[] = [];
  let totalPowerNeeded = spec.powerCost;

  // 1. Books deficit (5P -> 1B)
  if (books < 0) {
    const miss = Math.abs(books);
    totalPowerNeeded += miss * 5;
    recipe.push(`Converter ${miss * 5}P → ${miss} Livro(s)`);
    books = 0;
  }

  // 2. Scholars deficit (5P -> 1S)
  if (scholars < 0) {
    const miss = Math.abs(scholars);
    totalPowerNeeded += miss * 5;
    recipe.push(`Converter ${miss * 5}P → ${miss} Estudioso(s)`);
    scholars = 0;
  }

  // 3. Tools deficit (1S -> 1T, then 3P -> 1T)
  if (tools < 0) {
    let miss = Math.abs(tools);
    if (scholars > 0) {
      const used = Math.min(scholars, miss);
      scholars -= used;
      miss -= used;
      recipe.push(`Rebaixar ${used} Estud. → ${used} Ferr.`);
    }
    if (miss > 0) {
      totalPowerNeeded += miss * 3;
      recipe.push(`Converter ${miss * 3}P → ${miss} Ferr.`);
    }
    tools = 0;
  }

  // 4. Coins deficit (1T -> 1$, 1B -> 1$, 1S -> 1$, then 1P -> 1$)
  if (coins < 0) {
    let miss = Math.abs(coins);
    if (tools > 0) {
      const used = Math.min(tools, miss);
      tools -= used;
      miss -= used;
      recipe.push(`Converter ${used} Ferr. → ${used} Moeda(s)`);
    }
    if (miss > 0 && books > 0) {
      const used = Math.min(books, miss);
      books -= used;
      miss -= used;
      recipe.push(`Converter ${used} Livro(s) → ${used} Moeda(s)`);
    }
    if (miss > 0 && scholars > 0) {
      const used = Math.min(scholars, miss);
      scholars -= used;
      miss -= used;
      recipe.push(`Rebaixar ${used} Estud. → ${used} Moeda(s)`);
    }
    if (miss > 0) {
      totalPowerNeeded += miss;
      recipe.push(`Converter ${miss}P → ${miss} Moeda(s)`);
    }
    coins = 0;
  }

  let burnUsed = 0;
  let powerGap = 0;
  const maxBurnPairs = Math.floor(Math.max(0, bowl2) / 2);

  if (totalPowerNeeded > bowl3) {
    const neededFromBurn = totalPowerNeeded - bowl3;
    if (neededFromBurn <= maxBurnPairs) {
      burnUsed = neededFromBurn;
      bowl2 -= burnUsed * 2;
      bowl3 += burnUsed;
      recipe.unshift(`Queimar ${burnUsed} par(es) da Tigela II (+${burnUsed}P em III)`);
    } else {
      powerGap = neededFromBurn - maxBurnPairs;
    }
  }

  const feasible = powerGap === 0;

  if (feasible && totalPowerNeeded > 0) {
    bowl3 -= totalPowerNeeded;
    bowl1 += totalPowerNeeded;
  }

  const finalCoins = Math.max(0, coins) + (spec.gainCoins ?? 0);
  const finalTools = Math.max(0, tools) + (spec.gainTools ?? 0);
  const finalScholars = Math.max(0, scholars) + (spec.gainScholars ?? 0);
  const finalBooks = Math.max(0, books) + (spec.gainBooks ?? 0);

  const applyDelta: MoveApplyDelta = {
    coins: finalCoins,
    tools: finalTools,
    scholars: finalScholars,
    books: finalBooks,
    bowl1,
    bowl2,
    bowl3,
    spadeCostTools: base.spadeCostTools,
    innovationsOwnedCount: base.innovationsOwnedCount,
    hasPalaceBuilt: false,
    workshopsOnBoard: 0,
    guildsOnBoard: 0,
    schoolsOnBoard: 0,
    consumedPowerAction: spec.consumedPowerAction,
  };
  spec.applyPostEffect(applyDelta);

  const leftoverCoinsEq = finalCoins + finalTools + finalScholars + finalBooks + bowl3;
  const missingSummary =
    powerGap > 0
      ? `Faltam ~${powerGap} Poder III (ou equivalente em moedas/recursos)`
      : 'Recursos insuficientes';

  return {
    feasible,
    burnUsed,
    conversionRecipe: recipe,
    missingSummary,
    applyDelta,
    leftoverCoinsEq,
    remainingCoins: finalCoins,
    remainingTools: finalTools,
    remainingScholars: finalScholars,
    remainingBooks: finalBooks,
    remainingBowl1: bowl1,
    remainingBowl2: bowl2,
    remainingBowl3: bowl3,
  };
}

function roundTriggerBonus(
  roundScoringId: string,
  spec: {
    triggersWorkshop: boolean;
    triggersGuild: boolean;
    triggersSchool: boolean;
    triggersPalace: boolean;
    triggersUniversity: boolean;
    triggersInnovation: boolean;
    triggersScience: boolean;
    triggersCompetency: boolean;
    spadesUsed: number;
    isBuildOrUpgrade: boolean;
  },
  canFoundCityWithBuild: boolean
): { vp: number; label: string | null } {
  let vp = 0;
  const labels: string[] = [];

  switch (roundScoringId) {
    case 'rs-workshop':
    case 'rs-workshop-banking':
    case 'rs-workshop-law':
      if (spec.triggersWorkshop) {
        vp += 2;
        labels.push('+2 PV de Oficina');
      }
      break;
    case 'rs-guild':
    case 'rs-guild-law':
      if (spec.triggersGuild) {
        vp += 3;
        labels.push('+3 PV de Guilda');
      }
      break;
    case 'rs-guild-medicine':
      if (spec.triggersGuild) {
        vp += 4;
        labels.push('+4 PV de Guilda');
      }
      break;
    case 'rs-school':
    case 'rs-school-banking':
      if (spec.triggersSchool || spec.triggersUniversity) {
        vp += 4;
        labels.push('+4 PV de Escola/Universidade');
      }
      break;
    case 'rs-palace':
    case 'rs-palace-banking':
    case 'rs-palace-medicine':
      if (spec.triggersPalace || spec.triggersUniversity) {
        vp += 5;
        labels.push('+5 PV de Palácio/Universidade');
      }
      break;
    case 'rs-spade':
    case 'rs-spade-engineering':
      if (spec.spadesUsed > 0) {
        vp += spec.spadesUsed * 2;
        labels.push(`+${spec.spadesUsed * 2} PV de Terraformação (${spec.spadesUsed} pá)`);
      }
      break;
    case 'rs-innovation':
      if (spec.triggersInnovation) {
        vp += 4;
        labels.push('+4 PV de Inovação');
      }
      break;
    case 'rs-innovation-law':
      if (spec.triggersInnovation) {
        vp += 5;
        labels.push('+5 PV de Inovação');
      }
      break;
    case 'rs-science':
    case 'rs-science-medicine':
      if (spec.triggersScience || spec.triggersSchool || spec.triggersUniversity) {
        vp += 2;
        labels.push('+2 PV de Ciência');
      }
      break;
    case 'rs-competency':
      if (spec.triggersCompetency || spec.triggersSchool || spec.triggersUniversity) {
        vp += 3;
        labels.push('+3 PV de Competência');
      }
      break;
    case 'rs-city':
    case 'rs-city-engineering':
      if (spec.isBuildOrUpgrade && canFoundCityWithBuild) {
        vp += 5;
        labels.push('+5 PV de Cidade');
      }
      break;
    case 'rs-track-engineering':
      if (spec.triggersScience) {
        vp += 4;
        labels.push('+4 PV de Avanço de Trilha');
      }
      break;
  }

  return { vp, label: labels.length ? labels.join(', ') : null };
}

export function recommendBestMoves(input: BestMoveInput): BestMoveResult {
  const remainingRounds = Math.max(0, 6 - input.currentRound);
  const { resources, boardState } = input;
  const faction = FACTIONS.find((f) => f.id === input.factionId);
  const palace = PALACES.find((p) => p.id === input.palaceId);
  const factionTags = new Set(faction?.synergyTags ?? []);

  const hexSpades = boardState.cheapestOpenHexSpades;
  const spadeCost = resources.spadeCostTools;

  const specs: CandidateSpec[] = [];

  const createBaseSpec = (partial: Omit<CandidateSpec, 'immediateAndRoundVp' | 'economicReturnVp' | 'strategicAndTempoVp' | 'extraReasons' | 'extraTradeoffs' | 'applyPostEffect'> & {
    baseImmediateVp?: number;
    baseEconomicVp: number;
    baseStrategicVp?: number;
    extraReasons?: string[];
    extraTradeoffs?: string[];
    applyPostEffect: (d: MoveApplyDelta) => void;
    synergyTagCheck?: string[];
  }): CandidateSpec => {
    const reasons: string[] = [...(partial.extraReasons ?? [])];
    const tradeoffs: string[] = [...(partial.extraTradeoffs ?? [])];

    let immediateAndRoundVp = partial.baseImmediateVp ?? 0;
    const econVp = partial.baseEconomicVp;
    let strategicVp = partial.baseStrategicVp ?? 0;

    // Active round scoring bonus
    const curRoundMatch = roundTriggerBonus(input.roundScoringId, partial, boardState.canFoundCityWithBuild);
    if (curRoundMatch.vp > 0) {
      immediateAndRoundVp += curRoundMatch.vp;
      if (curRoundMatch.label) reasons.push(`Pontua nesta rodada: ${curRoundMatch.label}.`);
    }

    // City formation bonus
    if (partial.isBuildOrUpgrade && boardState.canFoundCityWithBuild) {
      immediateAndRoundVp += 7.0;
      reasons.push('Fecha uma Cidade agora (+7 PV eq. da peça + efeito).');
      if (input.factionId === 'felines') {
        immediateAndRoundVp += 4.0;
        reasons.push('Sinergia Felinos: fundar Cidade concede +3 níveis de Ciência e +1 Livro.');
      }
    }

    // Contested power action urgency
    if (partial.consumedPowerAction && boardState.contestedPowerAction) {
      strategicVp += 2.8;
      reasons.push('Ação de Poder disputada: jogar agora garante o espaço antes dos oponentes.');
    }

    // Next-round holding awareness
    if (input.nextRoundScoringId && input.nextRoundScoringId !== input.roundScoringId) {
      const nextRoundMatch = roundTriggerBonus(input.nextRoundScoringId, partial, boardState.canFoundCityWithBuild);
      if (nextRoundMatch.vp > 0 && curRoundMatch.vp === 0) {
        strategicVp -= 2.6;
        tradeoffs.push(`Segurar para R${Math.min(6, input.currentRound + 1)} renderia ${nextRoundMatch.label} (bônus da próxima rodada).`);
      }
    }

    // Science majority flip
    if (boardState.scienceMajorityGap1) {
      if (partial.actionId === 'send_scholar') {
        strategicVp += 5.0;
        reasons.push('Vira maioria de Ciência por +1 nível (alto impacto líquido).');
      } else if (partial.triggersSchool || partial.triggersUniversity) {
        strategicVp += 2.5;
        reasons.push('Ajuda a virar a maioria disputada em Ciência.');
      }
    }

    // Largest network contention
    if (boardState.networkMajorityContested && (partial.actionId === 'terraform_build' || partial.actionId.startsWith('power_spades_'))) {
      strategicVp += 3.5;
      reasons.push('Expande sua rede na disputa pelos 18/12/6 PV de Maior Rede.');
      if (input.factionId === 'moles' || input.factionId === 'navigators') {
        strategicVp += 1.2;
        reasons.push(`Vantagem de ${faction?.namePt ?? 'facção'} para conectar rede.`);
      }
    }

    // Faction synergy bonus
    if (partial.synergyTagCheck && partial.synergyTagCheck.some((t) => factionTags.has(t))) {
      strategicVp += 1.8;
      if (faction) reasons.push(`Forte sinergia com o estilo de ${faction.namePt}.`);
    }

    return {
      ...partial,
      immediateAndRoundVp: round1(immediateAndRoundVp),
      economicReturnVp: round1(econVp),
      strategicAndTempoVp: round1(strategicVp),
      extraReasons: reasons,
      extraTradeoffs: tradeoffs,
    };
  };

  // 1. Power action: 6P -> 2 Spades + Workshop
  if (boardState.powerActionsAvailable.spades2) {
    const residualSpades = Math.max(0, hexSpades - 2);
    const savedSpades = Math.min(2, hexSpades);
    const toolCost = 1 + residualSpades * spadeCost;
    specs.push(
      createBaseSpec({
        actionId: 'power_spades_2_build',
        title: 'Ação 6P (2 Pás) + Oficina',
        category: 'power',
        costCoins: 2,
        costTools: toolCost,
        costScholars: 0,
        costBooks: 0,
        powerCost: 6,
        costSummary: `6P + 2$ + ${toolCost}F`,
        consumedPowerAction: 'spades2',
        spadesUsed: hexSpades,
        freeSpadesSaved: savedSpades,
        isBuildOrUpgrade: true,
        triggersWorkshop: true,
        triggersGuild: false,
        triggersSchool: false,
        triggersPalace: false,
        triggersUniversity: false,
        triggersInnovation: false,
        triggersScience: false,
        triggersCompetency: false,
        baseEconomicVp: remainingRounds * 1.15 + savedSpades * spadeCost * (0.45 + remainingRounds * 0.14),
        extraReasons: savedSpades > 0 ? [`Economiza ${savedSpades * spadeCost} Ferramentas em terraformação.`] : ['Ação forte de expansão de mapa.'],
        synergyTagCheck: ['power', 'expansion', 'terraforming', 'workshops'],
        applyPostEffect: (d) => {
          d.workshopsOnBoard = boardState.workshopsOnBoard + 1;
          d.guildsOnBoard = boardState.guildsOnBoard;
          d.schoolsOnBoard = boardState.schoolsOnBoard;
          d.hasPalaceBuilt = boardState.hasPalaceBuilt;
        },
      })
    );
  }

  // 2. Power action: 4P -> 1 Spade + Workshop
  if (boardState.powerActionsAvailable.spades1) {
    const residualSpades = Math.max(0, hexSpades - 1);
    const savedSpades = Math.min(1, hexSpades);
    const toolCost = 1 + residualSpades * spadeCost;
    specs.push(
      createBaseSpec({
        actionId: 'power_spades_1_build',
        title: 'Ação 4P (1 Pá) + Oficina',
        category: 'power',
        costCoins: 2,
        costTools: toolCost,
        costScholars: 0,
        costBooks: 0,
        powerCost: 4,
        costSummary: `4P + 2$ + ${toolCost}F`,
        consumedPowerAction: 'spades1',
        spadesUsed: hexSpades,
        freeSpadesSaved: savedSpades,
        isBuildOrUpgrade: true,
        triggersWorkshop: true,
        triggersGuild: false,
        triggersSchool: false,
        triggersPalace: false,
        triggersUniversity: false,
        triggersInnovation: false,
        triggersScience: false,
        triggersCompetency: false,
        baseEconomicVp: remainingRounds * 1.15 + savedSpades * spadeCost * (0.45 + remainingRounds * 0.14),
        extraReasons: savedSpades > 0 ? [`Economiza ${savedSpades * spadeCost} Ferramentas usando 4P.`] : ['Oficina barata mantendo fluxo de poder.'],
        synergyTagCheck: ['power', 'workshops', 'expansion'],
        applyPostEffect: (d) => {
          d.workshopsOnBoard = boardState.workshopsOnBoard + 1;
          d.guildsOnBoard = boardState.guildsOnBoard;
          d.schoolsOnBoard = boardState.schoolsOnBoard;
          d.hasPalaceBuilt = boardState.hasPalaceBuilt;
        },
      })
    );
  }

  // 3. Power action: 4P -> 2 Tools
  if (boardState.powerActionsAvailable.tools2) {
    specs.push(
      createBaseSpec({
        actionId: 'power_tools_2',
        title: 'Ação 4P (+2 Ferramentas)',
        category: 'power',
        costCoins: 0,
        costTools: 0,
        costScholars: 0,
        costBooks: 0,
        powerCost: 4,
        gainTools: 2,
        costSummary: '4P → +2F',
        consumedPowerAction: 'tools2',
        spadesUsed: 0,
        freeSpadesSaved: 0,
        isBuildOrUpgrade: false,
        triggersWorkshop: false,
        triggersGuild: false,
        triggersSchool: false,
        triggersPalace: false,
        triggersUniversity: false,
        triggersInnovation: false,
        triggersScience: false,
        triggersCompetency: false,
        baseEconomicVp: 2 * (0.55 + remainingRounds * 0.16),
        extraReasons: ['Excelente eficiência de Poder→Ferramenta (2P por Ferr., melhor que 3:1 livre).'],
        synergyTagCheck: ['power', 'economy'],
        applyPostEffect: (d) => {
          d.workshopsOnBoard = boardState.workshopsOnBoard;
          d.guildsOnBoard = boardState.guildsOnBoard;
          d.schoolsOnBoard = boardState.schoolsOnBoard;
          d.hasPalaceBuilt = boardState.hasPalaceBuilt;
        },
      })
    );
  }

  // 4. Power action: 4P -> 7 Coins
  if (boardState.powerActionsAvailable.coins7) {
    specs.push(
      createBaseSpec({
        actionId: 'power_coins_7',
        title: 'Ação 4P (+7 Moedas)',
        category: 'power',
        costCoins: 0,
        costTools: 0,
        costScholars: 0,
        costBooks: 0,
        powerCost: 4,
        gainCoins: 7,
        costSummary: '4P → +7$',
        consumedPowerAction: 'coins7',
        spadesUsed: 0,
        freeSpadesSaved: 0,
        isBuildOrUpgrade: false,
        triggersWorkshop: false,
        triggersGuild: false,
        triggersSchool: false,
        triggersPalace: false,
        triggersUniversity: false,
        triggersInnovation: false,
        triggersScience: false,
        triggersCompetency: false,
        baseEconomicVp: 7 * (0.22 + remainingRounds * 0.05),
        extraReasons: ['Taxa superior à conversão livre (7$ por 4P vs 1:1).'],
        synergyTagCheck: ['power', 'economy'],
        applyPostEffect: (d) => {
          d.workshopsOnBoard = boardState.workshopsOnBoard;
          d.guildsOnBoard = boardState.guildsOnBoard;
          d.schoolsOnBoard = boardState.schoolsOnBoard;
          d.hasPalaceBuilt = boardState.hasPalaceBuilt;
        },
      })
    );
  }

  // 5. Develop Innovation
  if (resources.innovationsOwnedCount < 3) {
    const bookCost = 5 + resources.innovationsOwnedCount;
    specs.push(
      createBaseSpec({
        actionId: 'develop_innovation',
        title: `Desenvolver ${resources.innovationsOwnedCount + 1}ª Inovação`,
        category: 'innovation',
        costCoins: 0,
        costTools: 0,
        costScholars: 0,
        costBooks: bookCost,
        powerCost: 0,
        costSummary: `${bookCost} Livros`,
        spadesUsed: 0,
        freeSpadesSaved: 0,
        isBuildOrUpgrade: false,
        triggersWorkshop: false,
        triggersGuild: false,
        triggersSchool: false,
        triggersPalace: false,
        triggersUniversity: false,
        triggersInnovation: true,
        triggersScience: false,
        triggersCompetency: false,
        baseEconomicVp: 6.0 + remainingRounds * 1.55,
        extraReasons: [`Inovações criam motor assimétrico forte pelas próximas ${remainingRounds} rodada(s).`],
        synergyTagCheck: ['innovations', 'books'],
        applyPostEffect: (d) => {
          d.innovationsOwnedCount = Math.min(3, resources.innovationsOwnedCount + 1);
          d.workshopsOnBoard = boardState.workshopsOnBoard;
          d.guildsOnBoard = boardState.guildsOnBoard;
          d.schoolsOnBoard = boardState.schoolsOnBoard;
          d.hasPalaceBuilt = boardState.hasPalaceBuilt;
        },
      })
    );
  }

  // 6. Upgrade Palace
  if (!boardState.hasPalaceBuilt && boardState.guildsOnBoard > 0) {
    const isPalace17 = input.palaceId === 'palace-17';
    const timing = palace?.timing ?? 'mid';
    const palaceEcon =
      timing === 'early'
        ? remainingRounds * 2.4 + 2.0
        : timing === 'mid'
          ? remainingRounds * 1.8 + 2.5
          : remainingRounds * 0.8 + 3.0;
    specs.push(
      createBaseSpec({
        actionId: 'upgrade_palace',
        title: `Construir ${palace ? palace.namePt.split('—')[0].trim() : 'Palácio'}`,
        category: 'upgrade',
        costCoins: 6,
        costTools: 4,
        costScholars: 0,
        costBooks: 0,
        powerCost: 0,
        costSummary: '4F + 6$',
        spadesUsed: 0,
        freeSpadesSaved: 0,
        isBuildOrUpgrade: true,
        triggersWorkshop: false,
        triggersGuild: false,
        triggersSchool: false,
        triggersPalace: true,
        triggersUniversity: false,
        triggersInnovation: false,
        triggersScience: false,
        triggersCompetency: false,
        baseImmediateVp: isPalace17 ? 10.0 : 0,
        baseEconomicVp: palaceEcon,
        extraReasons: [
          isPalace17
            ? 'Palácio #17 entrega +10 PV imediatos diretos ao construir.'
            : `Libera a habilidade do ${palace?.namePt ?? 'Palácio'} por ${remainingRounds} rodada(s).`,
        ],
        synergyTagCheck: palace?.synergyTags ?? [],
        applyPostEffect: (d) => {
          d.hasPalaceBuilt = true;
          d.guildsOnBoard = Math.max(0, boardState.guildsOnBoard - 1);
          d.workshopsOnBoard = boardState.workshopsOnBoard;
          d.schoolsOnBoard = boardState.schoolsOnBoard;
        },
      })
    );
  }

  // 7. Upgrade University
  if (boardState.schoolsOnBoard > 0) {
    specs.push(
      createBaseSpec({
        actionId: 'upgrade_university',
        title: 'Construir Universidade',
        category: 'upgrade',
        costCoins: 8,
        costTools: 3,
        costScholars: 0,
        costBooks: 0,
        powerCost: 0,
        costSummary: '3F + 8$',
        spadesUsed: 0,
        freeSpadesSaved: 0,
        isBuildOrUpgrade: true,
        triggersWorkshop: false,
        triggersGuild: false,
        triggersSchool: false,
        triggersPalace: false,
        triggersUniversity: true,
        triggersInnovation: false,
        triggersScience: true,
        triggersCompetency: true,
        baseEconomicVp: remainingRounds * 1.8 + 3.2,
        extraReasons: ['Concede peça de Competência extra e facilita Cidades com 3 edifícios.'],
        synergyTagCheck: ['university', 'competencies', 'science'],
        applyPostEffect: (d) => {
          d.schoolsOnBoard = Math.max(0, boardState.schoolsOnBoard - 1);
          d.workshopsOnBoard = boardState.workshopsOnBoard;
          d.guildsOnBoard = boardState.guildsOnBoard;
          d.hasPalaceBuilt = boardState.hasPalaceBuilt;
        },
      })
    );
  }

  // 8. Upgrade School
  if (boardState.guildsOnBoard > 0) {
    specs.push(
      createBaseSpec({
        actionId: 'upgrade_school',
        title: 'Construir Escola',
        category: 'upgrade',
        costCoins: 5,
        costTools: 3,
        costScholars: 0,
        costBooks: 0,
        powerCost: 0,
        costSummary: '3F + 5$',
        spadesUsed: 0,
        freeSpadesSaved: 0,
        isBuildOrUpgrade: true,
        triggersWorkshop: false,
        triggersGuild: false,
        triggersSchool: true,
        triggersPalace: false,
        triggersUniversity: false,
        triggersInnovation: false,
        triggersScience: true,
        triggersCompetency: true,
        baseEconomicVp: remainingRounds * 1.9 + 2.2,
        extraReasons: [`Destrava Competência + fluxo de Estudiosos/Livros para ${remainingRounds} rodada(s).`],
        synergyTagCheck: ['schools', 'competencies', 'books', 'science'],
        applyPostEffect: (d) => {
          d.guildsOnBoard = Math.max(0, boardState.guildsOnBoard - 1);
          d.schoolsOnBoard = boardState.schoolsOnBoard + 1;
          d.workshopsOnBoard = boardState.workshopsOnBoard;
          d.hasPalaceBuilt = boardState.hasPalaceBuilt;
        },
      })
    );
  }

    // 9. Upgrade Guild
  if (boardState.workshopsOnBoard > 0) {
    const guildCoins = boardState.hasAdjacentOpponent ? 3 : 6;
    const hasGuildBonus = boardState.roundBonusCardId === 'rb-guild-power';
    specs.push(
      createBaseSpec({
        actionId: 'upgrade_guild',
        title: boardState.hasAdjacentOpponent ? 'Evoluir Guilda (c/ vizinho 3$)' : 'Evoluir Guilda (s/ vizinho 6$)',
        category: 'upgrade',
        costCoins: guildCoins,
        costTools: 2,
        costScholars: 0,
        costBooks: 0,
        powerCost: 0,
        costSummary: `2F + ${guildCoins}$`,
        spadesUsed: 0,
        freeSpadesSaved: 0,
        isBuildOrUpgrade: true,
        triggersWorkshop: false,
        triggersGuild: true,
        triggersSchool: false,
        triggersPalace: false,
        triggersUniversity: false,
        triggersInnovation: false,
        triggersScience: false,
        triggersCompetency: false,
        baseImmediateVp: hasGuildBonus ? 3 : 0,
        baseEconomicVp: remainingRounds * 1.35 + (boardState.hasAdjacentOpponent ? 1.8 : 0),
        extraReasons: [
          ...(hasGuildBonus ? ['Bônus da Rodada: +3 PV imediato ao evoluir Guilda!'] : []),
          boardState.hasAdjacentOpponent
            ? 'Aproveita desconto de vizinho (-3 Moedas) e abre caminho para Escola/Palácio.'
            : 'Aumenta renda de moedas/poder e prepara evolução para Escola/Palácio.',
        ],
        synergyTagCheck: ['guilds', 'economy'],
        applyPostEffect: (d) => {
          d.workshopsOnBoard = Math.max(0, boardState.workshopsOnBoard - 1);
          d.guildsOnBoard = boardState.guildsOnBoard + 1;
          d.schoolsOnBoard = boardState.schoolsOnBoard;
          d.hasPalaceBuilt = boardState.hasPalaceBuilt;
        },
      })
    );
  }

  // 9b. Round Bonus Special Action (if unused!)
  if (boardState.roundBonusCardId && !boardState.roundBonusActionUsed) {
    if (boardState.roundBonusCardId === 'rb-spade-book') {
      const residualSpades = Math.max(0, hexSpades - 1);
      const savedSpades = Math.min(1, hexSpades);
      const toolCost = 1 + residualSpades * spadeCost;
      specs.push(
        createBaseSpec({
          actionId: 'use_round_bonus_action',
          title: 'Bônus da Rodada: 1 Pá Grátis + Oficina',
          category: 'build',
          costCoins: 2,
          costTools: toolCost,
          costScholars: 0,
          costBooks: 0,
          powerCost: 0,
          costSummary: `Bônus + 2$ + ${toolCost}F`,
          spadesUsed: hexSpades,
          freeSpadesSaved: savedSpades,
          isBuildOrUpgrade: true,
          triggersWorkshop: true,
          triggersGuild: false,
          triggersSchool: false,
          triggersPalace: false,
          triggersUniversity: false,
          triggersInnovation: false,
          triggersScience: false,
          triggersCompetency: false,
          baseEconomicVp: remainingRounds * 1.15 + savedSpades * spadeCost * (0.5 + remainingRounds * 0.14),
          extraReasons: ['Usa a ação gratuita do seu Bônus da Rodada sem gastar Poder!'],
          synergyTagCheck: ['terraforming', 'expansion', 'workshops'],
          applyPostEffect: (d) => {
            d.workshopsOnBoard = boardState.workshopsOnBoard + 1;
            d.guildsOnBoard = boardState.guildsOnBoard;
            d.schoolsOnBoard = boardState.schoolsOnBoard;
            d.hasPalaceBuilt = boardState.hasPalaceBuilt;
            d.roundBonusActionUsed = true;
          },
        })
      );
    } else if (boardState.roundBonusCardId === 'rb-level-tools') {
      specs.push(
        createBaseSpec({
          actionId: 'use_round_bonus_action',
          title: 'Bônus da Rodada: +1 Nível de Ciência Grátis',
          category: 'science',
          costCoins: 0,
          costTools: 0,
          costScholars: 0,
          costBooks: 0,
          powerCost: 0,
          costSummary: 'Grátis (Ação do Bônus)',
          spadesUsed: 0,
          freeSpadesSaved: 0,
          isBuildOrUpgrade: false,
          triggersWorkshop: false,
          triggersGuild: false,
          triggersSchool: false,
          triggersPalace: false,
          triggersUniversity: false,
          triggersInnovation: false,
          triggersScience: true,
          triggersCompetency: false,
          baseImmediateVp: boardState.scienceMajorityGap1 ? 5 : 1.5,
          baseEconomicVp: 1.5 + (remainingRounds >= 3 ? 1.2 : 0.4),
          extraReasons: ['Ação gratuita do Bônus da Rodada: avança Ciência sem gastar Estudioso!'],
          synergyTagCheck: ['science', 'scholars'],
          applyPostEffect: (d) => {
            d.workshopsOnBoard = boardState.workshopsOnBoard;
            d.guildsOnBoard = boardState.guildsOnBoard;
            d.schoolsOnBoard = boardState.schoolsOnBoard;
            d.hasPalaceBuilt = boardState.hasPalaceBuilt;
            d.roundBonusActionUsed = true;
          },
        })
      );
    } else if (boardState.roundBonusCardId === 'rb-bridge-book') {
      specs.push(
        createBaseSpec({
          actionId: 'use_round_bonus_action',
          title: 'Bônus da Rodada: Construir Ponte Grátis',
          category: 'build',
          costCoins: 0,
          costTools: 0,
          costScholars: 0,
          costBooks: 0,
          powerCost: 0,
          costSummary: 'Grátis (Ação do Bônus)',
          spadesUsed: 0,
          freeSpadesSaved: 0,
          isBuildOrUpgrade: false,
          triggersWorkshop: false,
          triggersGuild: false,
          triggersSchool: false,
          triggersPalace: false,
          triggersUniversity: false,
          triggersInnovation: false,
          triggersScience: false,
          triggersCompetency: false,
          baseImmediateVp: boardState.canFoundCityWithBuild ? 5 : 0.5,
          baseEconomicVp: 1.8 + remainingRounds * 0.5,
          baseStrategicVp: boardState.networkMajorityContested ? 4.5 : 0,
          extraReasons: ['Ação gratuita do Bônus da Rodada: conecta sua rede sem gastar 3 Poder!'],
          synergyTagCheck: ['network', 'cities', 'shipping'],
          applyPostEffect: (d) => {
            d.workshopsOnBoard = boardState.workshopsOnBoard;
            d.guildsOnBoard = boardState.guildsOnBoard;
            d.schoolsOnBoard = boardState.schoolsOnBoard;
            d.hasPalaceBuilt = boardState.hasPalaceBuilt;
            d.roundBonusActionUsed = true;
          },
        })
      );
    }
  }

  // 10. Terraform & Build Workshop
  const buildTools = hexSpades * spadeCost + 1;
  const hasRiverBonus = boardState.roundBonusCardId === 'rb-river-reach';
  specs.push(
    createBaseSpec({
      actionId: 'terraform_build',
      title: hexSpades === 0 ? 'Construir Oficina (Terreno Natal)' : `Terraformar (${hexSpades} pá) + Oficina`,
      category: 'build',
      costCoins: 2,
      costTools: buildTools,
      costScholars: 0,
      costBooks: 0,
      powerCost: 0,
      costSummary: `${buildTools}F + 2$`,
      spadesUsed: hexSpades,
      freeSpadesSaved: 0,
      isBuildOrUpgrade: true,
      triggersWorkshop: true,
      triggersGuild: false,
      triggersSchool: false,
      triggersPalace: false,
      triggersUniversity: false,
      triggersInnovation: false,
      triggersScience: false,
      triggersCompetency: false,
      baseImmediateVp: hasRiverBonus ? 2 : 0,
      baseEconomicVp: remainingRounds * 1.15,
      extraReasons: [
        ...(hasRiverBonus ? ['Bônus da Rodada: +2 PV ao construir Oficina à margem do rio!'] : []),
        `Garante presença no mapa e renda de Ferramenta por ${remainingRounds} rodada(s).`,
      ],
      synergyTagCheck: ['workshops', 'expansion', 'terraforming'],
      applyPostEffect: (d) => {
        d.workshopsOnBoard = boardState.workshopsOnBoard + 1;
        d.guildsOnBoard = boardState.guildsOnBoard;
        d.schoolsOnBoard = boardState.schoolsOnBoard;
        d.hasPalaceBuilt = boardState.hasPalaceBuilt;
      },
    })
  );

  // 11. Advance Terraforming Track
  if (spadeCost > 1) {
    specs.push(
      createBaseSpec({
        actionId: 'advance_terraforming',
        title: `Melhorar Terraformação (Pá → ${spadeCost - 1}F)`,
        category: 'science',
        costCoins: 5,
        costTools: 2,
        costScholars: 1,
        costBooks: 0,
        powerCost: 0,
        costSummary: '1 Estud. + 2F + 5$',
        spadesUsed: 0,
        freeSpadesSaved: 0,
        isBuildOrUpgrade: false,
        triggersWorkshop: false,
        triggersGuild: false,
        triggersSchool: false,
        triggersPalace: false,
        triggersUniversity: false,
        triggersInnovation: false,
        triggersScience: false,
        triggersCompetency: false,
        baseEconomicVp: remainingRounds * 1.85,
        extraReasons:
          remainingRounds >= 2
            ? [`Reduz o custo de cada pá em 1 Ferramenta pelas próximas ${remainingRounds} rodada(s).`]
            : ['Poucas rodadas restantes reduzem o retorno deste investimento.'],
        synergyTagCheck: ['terraforming', 'expansion'],
        applyPostEffect: (d) => {
          d.spadeCostTools = (Math.max(1, spadeCost - 1)) as 1 | 2 | 3;
          d.workshopsOnBoard = boardState.workshopsOnBoard;
          d.guildsOnBoard = boardState.guildsOnBoard;
          d.schoolsOnBoard = boardState.schoolsOnBoard;
          d.hasPalaceBuilt = boardState.hasPalaceBuilt;
        },
      })
    );
  }

  // 12. Send Scholar
  const hasScholarBonus = boardState.roundBonusCardId === 'rb-scholar';
  specs.push(
    createBaseSpec({
      actionId: 'send_scholar',
      title: 'Enviar Estudioso para Ciência',
      category: 'science',
      costCoins: 0,
      costTools: 0,
      costScholars: 1,
      costBooks: 0,
      powerCost: 0,
      costSummary: '1 Estudioso',
      spadesUsed: 0,
      freeSpadesSaved: 0,
      isBuildOrUpgrade: false,
      triggersWorkshop: false,
      triggersGuild: false,
      triggersSchool: false,
      triggersPalace: false,
      triggersUniversity: false,
      triggersInnovation: false,
      triggersScience: true,
      triggersCompetency: false,
      baseImmediateVp: hasScholarBonus ? 2 : 0,
      baseEconomicVp: 1.2 + (remainingRounds >= 3 ? 1.2 : 0.6),
      extraReasons: [
        ...(hasScholarBonus ? ['Bônus da Rodada: +2 PV ao enviar Estudioso!'] : []),
        'Acelera trilhas de Ciência para bônus de Fase III e maiorias finais (8/4/2 PV).',
      ],
      synergyTagCheck: ['science', 'scholars'],
      applyPostEffect: (d) => {
        d.workshopsOnBoard = boardState.workshopsOnBoard;
        d.guildsOnBoard = boardState.guildsOnBoard;
        d.schoolsOnBoard = boardState.schoolsOnBoard;
        d.hasPalaceBuilt = boardState.hasPalaceBuilt;
      },
    })
  );

  // 13. Pass Round (always legal)
  const passTileBonusVp =
    boardState.roundBonusCardId === 'rb-pass-palace'
      ? (boardState.hasPalaceBuilt ? 4 : 0)
      : boardState.roundBonusCardId === 'rb-pass-school'
        ? boardState.schoolsOnBoard * 3
        : 0;
  specs.push(
    createBaseSpec({
      actionId: 'pass_round',
      title: input.currentRound >= 6 ? 'Encerrar Partida (Passar R6)' : `Passar Rodada (R${input.currentRound})`,
      category: 'pass',
      costCoins: 0,
      costTools: 0,
      costScholars: 0,
      costBooks: 0,
      powerCost: 0,
      costSummary: 'Sem custo',
      spadesUsed: 0,
      freeSpadesSaved: 0,
      isBuildOrUpgrade: false,
      triggersWorkshop: false,
      triggersGuild: false,
      triggersSchool: false,
      triggersPalace: false,
      triggersUniversity: false,
      triggersInnovation: false,
      triggersScience: false,
      triggersCompetency: false,
      baseImmediateVp: boardState.passBonusVpEstimate + passTileBonusVp + (remainingRounds > 0 ? 1.5 : 0),
      baseEconomicVp: remainingRounds > 0 ? 1.0 : 0,
      extraReasons: [
        ...(passTileBonusVp > 0 ? [`Bônus da Rodada ao passar: +${passTileBonusVp} PV!`] : []),
        remainingRounds > 0
          ? 'Preserva recursos e garante melhor ordem de turno + bônus de passe para a próxima rodada.'
          : 'Converte sobras em pontos finais (1 PV / 5 moedas eq.).',
      ],
      applyPostEffect: (d) => {
        d.workshopsOnBoard = boardState.workshopsOnBoard;
        d.guildsOnBoard = boardState.guildsOnBoard;
        d.schoolsOnBoard = boardState.schoolsOnBoard;
        d.hasPalaceBuilt = boardState.hasPalaceBuilt;
      },
    })
  );

  const feasibleMoves: RecommendedMove[] = [];
  const nearMissMoves: NearMissMove[] = [];

  for (const spec of specs) {
    const solved = solveActionAffordability(resources, spec);
    const burnPenalty = solved.burnUsed * (0.15 + remainingRounds * 0.55);
    const directCoinCost = spec.costCoins + spec.costTools + spec.costScholars + spec.costBooks + spec.powerCost * 0.35;
    const coinOppWeight = input.currentRound >= 6 ? 0.2 : 0.08 + (input.currentRound - 1) * 0.02;
    const resourcePenalty =
      spec.actionId === 'pass_round' ? 0 : round1(burnPenalty + Math.max(0, directCoinCost - (spec.gainCoins ?? 0) - (spec.gainTools ?? 0)) * coinOppWeight);

    const tradeoffs = [...spec.extraTradeoffs];
    const reasons = [...spec.extraReasons];
    let adjStrategicVp = spec.strategicAndTempoVp;
    let blockability: MoveBlockability = 'parcial';
    let priorityAdjustmentVp = 0;
    let proPrincipleTag: string | undefined;

    const hasAnyOpenPowerAction =
      boardState.powerActionsAvailable.spades2 ||
      boardState.powerActionsAvailable.spades1 ||
      boardState.powerActionsAvailable.tools2 ||
      boardState.powerActionsAvailable.coins7;

    // --- High-ELO BGA Action-Order Priority & Pro Heuristics ---
    if (spec.consumedPowerAction) {
      blockability = 'disputada';
      priorityAdjustmentVp = boardState.contestedPowerAction ? 3.6 : 2.0;
      proPrincipleTag = 'Regra Pro: Ação Disputada Primeiro';
      if (!boardState.contestedPowerAction) {
        reasons.push('Ação de Poder é limitada (1× por rodada): garanta antes de jogadas privadas.');
      }
    } else if (spec.actionId === 'develop_innovation') {
      blockability = 'disputada';
      priorityAdjustmentVp = 2.8;
      proPrincipleTag = 'Regra Pro: Garanta Inovação Única';
      reasons.push('Cada peça de Inovação é disputada na mesa; trave antes de evoluções privadas.');
    } else if (spec.actionId === 'terraform_build') {
      if (boardState.hexContested || boardState.networkMajorityContested || boardState.canFoundCityWithBuild) {
        blockability = 'disputada';
        priorityAdjustmentVp = boardState.hexContested ? 3.4 : 2.2;
        proPrincipleTag = boardState.hexContested
          ? 'Regra Pro: Evite Landlock no Mapa'
          : 'Regra Pro: Garanta Cidade / Rede';
        if (boardState.hexContested) {
          reasons.push('Hexágono disputado: ocupe antes de ações imbloqueáveis para evitar bloqueio (landlock).');
        }
      } else {
        blockability = hexSpades === 0 ? 'imbloqueavel' : 'parcial';
        priorityAdjustmentVp = -0.6;
      }

      // Anti-Hard-Dig Rule (R1–R2, 3 tools/spade)
      if (input.currentRound <= 2 && spadeCost === 3 && hexSpades >= 1) {
        adjStrategicVp = round1(adjStrategicVp - 2.5 * hexSpades);
        proPrincipleTag = 'Regra Pro: Evite Hard Dig (3F/pá)';
        tradeoffs.push(
          `Regra Pro BGA: cavar manualmente pagando 3F/pá na R${input.currentRound} destrói sua economia — prefira Ação de Poder (4P/6P) ou Bônus de Pá!`
        );
      }
    } else if (spec.actionId === 'upgrade_school' || spec.actionId === 'upgrade_university') {
      blockability = 'disputada';
      priorityAdjustmentVp = input.currentRound <= 4 ? 1.8 : 1.0;
      proPrincipleTag = 'Regra Pro: Competência Disputada';
      reasons.push('Peças de Competência são limitadas — Escola/Univ. cedo garante as melhores opções.');
    } else if (spec.actionId === 'send_scholar') {
      if (boardState.scienceMajorityGap1) {
        blockability = 'disputada';
        priorityAdjustmentVp = 2.4;
        proPrincipleTag = 'Regra Pro: Garanta Espaço de Ciência';
      } else {
        blockability = 'imbloqueavel';
        priorityAdjustmentVp = -0.5;
      }
    } else if (spec.actionId === 'upgrade_guild') {
      blockability = 'parcial';
      if (boardState.contestedPowerAction && boardState.hasAdjacentOpponent && hasAnyOpenPowerAction) {
        priorityAdjustmentVp = -0.8;
        proPrincipleTag = 'Regra Pro: Não Alimente Poder Antes da Ação';
        tradeoffs.push(
          'Atenção Pro: evoluir Guilda adjacente dá Poder ao vizinho antes de você pegar a Ação de Poder disputada.'
        );
      } else if (input.currentRound === 1 && boardState.guildsOnBoard === 0 && boardState.hasAdjacentOpponent) {
        adjStrategicVp = round1(adjStrategicVp + 1.4);
        priorityAdjustmentVp = 1.2;
        proPrincipleTag = 'Regra Pro: Abertura Guilda→Escola/Palácio';
        reasons.push('Abertura clássica de alto ELO na R1: Guilda por 3$ preparando Escola ou Palácio.');
      }
    } else if (spec.actionId === 'upgrade_palace') {
      blockability = 'parcial';
      priorityAdjustmentVp = 0.4;
      reasons.push('Seu Palácio já foi reservado no draft — prioridade logo após ações disputadas.');
    } else if (spec.actionId === 'advance_terraforming') {
      blockability = 'imbloqueavel';
      priorityAdjustmentVp = -2.4;
      proPrincipleTag = 'Regra Pro: Imbloqueável — Pode Esperar';
      reasons.push('Evoluir a pá é 100% privada e ninguém pode parar — faça APÓS ações disputadas.');
    } else if (spec.actionId === 'use_round_bonus_action') {
      if (boardState.hexContested && boardState.roundBonusCardId === 'rb-spade-book') {
        blockability = 'disputada';
        priorityAdjustmentVp = 2.6;
        proPrincipleTag = 'Regra Pro: Evite Landlock no Mapa';
      } else {
        blockability = 'imbloqueavel';
        priorityAdjustmentVp = -1.6;
        proPrincipleTag = 'Regra Pro: Ação Privada do Bônus';
        reasons.push('Ação do seu Bônus da Rodada é privada — pode ser usada após garantir ações disputadas.');
      }
    } else if (spec.actionId === 'pass_round') {
      blockability = 'imbloqueavel';
      priorityAdjustmentVp = 0;
    }

    // Phase III Science Bonus synergy in R1–R5
    const activeRsTile = ROUND_SCORINGS.find((r) => r.id === input.roundScoringId);
    if (
      input.currentRound <= 5 &&
      activeRsTile &&
      (spec.triggersSchool || spec.triggersUniversity || spec.triggersScience) &&
      /(?:Ferramenta|Livro|Pá|Estudioso)/i.test(activeRsTile.phaseThreeBonusPt)
    ) {
      adjStrategicVp = round1(adjStrategicVp + 0.8);
      reasons.push(`Alinha com o Bônus da Fase III (${activeRsTile.phaseThreeBonusPt}).`);
    }

    const rawValueVpEq = round1(
      spec.immediateAndRoundVp + spec.economicReturnVp + adjStrategicVp - resourcePenalty
    );
    const priorityScore = round1(rawValueVpEq + priorityAdjustmentVp);

    if (!solved.feasible) {
      nearMissMoves.push({
        actionId: spec.actionId,
        title: spec.title,
        potentialScoreVpEq: rawValueVpEq,
        missingSummary: solved.missingSummary,
      });
      continue;
    }

    if (solved.burnUsed > 0) {
      tradeoffs.push(`Exige queimar ${solved.burnUsed} par(es) da Tigela II (penalidade: -${round1(burnPenalty)} PV eq. na R${input.currentRound}).`);
    }
    if (spec.actionId !== 'pass_round' && solved.remainingCoins === 0 && solved.remainingTools === 0) {
      tradeoffs.push('Zera moedas e ferramentas após a jogada (pouca flexibilidade para o próximo turno).');
    }

    const blockabilityLabel =
      blockability === 'disputada'
        ? '🔴 Disputada — Faça Primeiro'
        : blockability === 'parcial'
          ? '🟠 Interação / Ritmo'
          : '🟢 Imbloqueável — Pode Esperar';

    const urgency: RecommendedMove['urgency'] =
      blockability === 'disputada' ||
      (spec.isBuildOrUpgrade && boardState.canFoundCityWithBuild) ||
      (boardState.scienceMajorityGap1 && spec.actionId === 'send_scholar')
        ? 'alta'
        : spec.economicReturnVp >= 4.0 || spec.immediateAndRoundVp >= 4.0
          ? 'media'
          : 'baixa';

    feasibleMoves.push({
      actionId: spec.actionId,
      title: spec.title,
      category: spec.category,
      urgency,
      blockability,
      blockabilityLabel,
      rawValueVpEq,
      priorityScore,
      proPrincipleTag,
      totalScoreVpEq: rawValueVpEq,
      leadOverSecondVpEq: 0,
      costSummary: spec.costSummary,
      conversionRecipe: solved.conversionRecipe,
      burnUsed: solved.burnUsed,
      scoreBreakdown: {
        immediateAndRoundVp: spec.immediateAndRoundVp,
        economicReturnVp: spec.economicReturnVp,
        strategicAndTempoVp: adjStrategicVp,
        resourceAndBurnPenaltyVp: resourcePenalty,
        priorityAdjustmentVp: round1(priorityAdjustmentVp),
      },
      whyBestSummary: '',
      reasons: reasons.slice(0, 4),
      tradeoffs,
      applyDelta: solved.applyDelta,
    });
  }

  feasibleMoves.sort((a, b) => b.priorityScore - a.priorityScore || b.rawValueVpEq - a.rawValueVpEq);
  nearMissMoves.sort((a, b) => b.potentialScoreVpEq - a.potentialScoreVpEq);

  const best = feasibleMoves[0];
  const second = feasibleMoves[1];

  for (let i = 0; i < feasibleMoves.length; i++) {
    const move = feasibleMoves[i];
    if (i === 0) {
      const lead = second ? round1(move.priorityScore - second.priorityScore) : 0;
      move.leadOverSecondVpEq = lead;
      const topReason = move.reasons[0] ?? 'Melhor relação entre prioridade tática e retorno econômico.';
      if (
        second &&
        move.blockability === 'disputada' &&
        second.blockability === 'imbloqueavel' &&
        second.rawValueVpEq >= move.rawValueVpEq - 1.5
      ) {
        move.whyBestSummary = `Prioridade Tática: mesmo que ${second.title} renda +${second.rawValueVpEq} PV eq., ela é imbloqueável e pode ficar para o próximo turno. Faça ${move.title} AGORA antes que os oponentes bloqueiem!`;
      } else {
        move.whyBestSummary = second
          ? `${move.title} lidera a ordem de jogada (+${move.rawValueVpEq} PV eq. · +${lead} prioridade sobre ${second.title}). ${topReason}`
          : `${move.title} é a única jogada viável no momento (+${move.rawValueVpEq} PV eq.). ${topReason}`;
      }
      if (second) {
        move.reasons.unshift(
          `Prioridade ${move.priorityScore} vs ${second.priorityScore} de #2 (${second.title}).`
        );
      }
    } else {
      const gap = round1(move.priorityScore - best.priorityScore);
      move.leadOverSecondVpEq = gap;
      move.whyBestSummary =
        move.blockability === 'imbloqueavel' && best.blockability === 'disputada'
          ? `Imbloqueável — seguro deixar para depois de ${best.title}.`
          : `Fica ${gap} pts de prioridade abaixo de ${best.title}.`;
    }
  }

  const seqCandidates =
    feasibleMoves[0]?.actionId === 'pass_round'
      ? [feasibleMoves[0]]
      : feasibleMoves.filter((m) => m.actionId !== 'pass_round').slice(0, 3);
  const roundSequencePlan = seqCandidates.map((m, idx) => ({
    step: idx + 1,
    title: m.title,
    blockability: m.blockability,
    reason:
      m.blockability === 'disputada'
        ? 'Trave antes que rivais bloqueiem.'
        : m.blockability === 'imbloqueavel'
          ? 'Privada: deixe para depois das disputadas.'
          : 'Boa interação/ritmo para encadear.',
  }));

  const rsTile = ROUND_SCORINGS.find((r) => r.id === input.roundScoringId);
  const contextSummary = `R${input.currentRound}/6 (${remainingRounds} rodada(s) restante(s)) · ${faction?.namePt ?? input.factionId}${rsTile ? ` · Bônus: ${rsTile.namePt}` : ''}`;

  return {
    bestMove: best,
    alternatives: feasibleMoves.slice(1, 4),
    nearMissMoves: nearMissMoves.slice(0, 2),
    contextSummary,
    roundSequencePlan,
  };
}

export function applyPhaseOneIncome(input: PhaseOneIncomeInput): PhaseOneIncomeResult {
  const { boardState, resources, extraIncome, palaceId, selectedBonusCardId, currentRound } = input;
  const breakdown: string[] = [];

  let addedCoins = 0;
  let addedTools = 0;
  let addedScholars = 0;
  let addedBooks = 0;
  let addedPower = 0;

  // Base board + Workshops
  const wsTools = 1 + boardState.workshopsOnBoard;
  addedTools += wsTools;
  breakdown.push(`Base + ${boardState.workshopsOnBoard} Oficina(s): +${wsTools} Ferr.`);

  // Guilds
  if (boardState.guildsOnBoard > 0) {
    const gCoins = boardState.guildsOnBoard * 2;
    const gPower = boardState.guildsOnBoard * 2;
    addedCoins += gCoins;
    addedPower += gPower;
    breakdown.push(`${boardState.guildsOnBoard} Guilda(s): +${gCoins}$ e +${gPower}P`);
  }

  // Schools
  if (boardState.schoolsOnBoard > 0) {
    const sScholars = boardState.schoolsOnBoard;
    addedScholars += sScholars;
    breakdown.push(`${boardState.schoolsOnBoard} Escola(s): +${sScholars} Estud.`);
  }

  // Palace income
  if (boardState.hasPalaceBuilt) {
    const pShort = palaceId.replace('palace-', 'Palácio #');
    if (palaceId === 'palace-1') {
      addedPower += 5;
      breakdown.push(`${pShort}: +5P`);
    } else if (palaceId === 'palace-4' || palaceId === 'palace-11') {
      addedScholars += 1;
      breakdown.push(`${pShort}: +1 Estud.`);
    } else if (palaceId === 'palace-6') {
      addedBooks += 1;
      addedPower += 2;
      breakdown.push(`${pShort}: +1 Livro, +2P`);
    } else if (palaceId === 'palace-9') {
      addedCoins += 2;
      breakdown.push(`${pShort}: +2$`);
    } else if (palaceId === 'palace-10') {
      addedCoins += 4;
      breakdown.push(`${pShort}: +4$`);
    } else {
      addedPower += 2;
      breakdown.push(`${pShort}: +2P`);
    }
  }

  // Official Round Bonus (Bônus da Rodada) income lookup + legacy bc-* fallback
  if (selectedBonusCardId) {
    const officialCard = BONUS_CARDS.find((b) => b.id === selectedBonusCardId);
    if (officialCard) {
      addedCoins += officialCard.income.coins;
      addedTools += officialCard.income.tools;
      addedScholars += officialCard.income.scholars;
      addedBooks += officialCard.income.books;
      addedPower += officialCard.income.power;
      breakdown.push(`Bônus da Rodada (${officialCard.namePt}): ${officialCard.incomeSummary}`);
    } else {
      switch (selectedBonusCardId) {
        case 'bc-tools':
          addedTools += 2;
          breakdown.push('Bônus da Rodada: +2 Ferr.');
          break;
        case 'bc-scholar':
          addedScholars += 1;
          breakdown.push('Bônus da Rodada: +1 Estud.');
          break;
        case 'bc-book':
          addedCoins += 2;
          addedBooks += 1;
          breakdown.push('Bônus da Rodada: +2$, +1 Livro');
          break;
        case 'bc-power-coins':
          addedPower += 3;
          addedCoins += 3;
          breakdown.push('Bônus da Rodada: +3P, +3$');
          break;
        case 'bc-shipping':
        case 'bc-ship-vp':
          addedPower += 3;
          breakdown.push('Bônus da Rodada: +3P');
          break;
        case 'bc-spade':
        case 'bc-workshop-vp':
        case 'bc-school-vp':
          addedCoins += 2;
          breakdown.push('Bônus da Rodada: +2$');
          break;
        case 'bc-guild-vp':
          addedTools += 1;
          breakdown.push('Bônus da Rodada: +1 Ferr.');
          break;
      }
    }
  }

  // Extra income from competencies / innovations
  if (extraIncome.coins || extraIncome.tools || extraIncome.scholars || extraIncome.books || extraIncome.power) {
    addedCoins += Math.max(0, extraIncome.coins);
    addedTools += Math.max(0, extraIncome.tools);
    addedScholars += Math.max(0, extraIncome.scholars);
    addedBooks += Math.max(0, extraIncome.books);
    addedPower += Math.max(0, extraIncome.power);
    const exParts: string[] = [];
    if (extraIncome.coins) exParts.push(`+${extraIncome.coins}$`);
    if (extraIncome.tools) exParts.push(`+${extraIncome.tools}F`);
    if (extraIncome.scholars) exParts.push(`+${extraIncome.scholars} Est.`);
    if (extraIncome.books) exParts.push(`+${extraIncome.books} Liv.`);
    if (extraIncome.power) exParts.push(`+${extraIncome.power}P`);
    breakdown.push(`Extras (Competências/Inov.): ${exParts.join(', ')}`);
  }

  // Cycle Phase I power income (0 VP cost)
  const powerCycle = simulatePowerCycle({
    bowl1: resources.bowl1,
    bowl2: resources.bowl2,
    bowl3: resources.bowl3,
    passiveGain: addedPower,
    burnCount: 0,
  });

  const nextRound = Math.min(6, currentRound + 1);

  return {
    nextRound,
    addedCoins,
    addedTools,
    addedScholars,
    addedBooks,
    addedPower: powerCycle.actualPassiveGain,
    breakdown,
    updatedResources: {
      ...resources,
      coins: resources.coins + addedCoins,
      tools: resources.tools + addedTools,
      scholars: resources.scholars + addedScholars,
      books: resources.books + addedBooks,
      bowl1: powerCycle.finalBowl1,
      bowl2: powerCycle.finalBowl2,
      bowl3: powerCycle.finalBowl3,
    },
    updatedBoardState: {
      ...boardState,
      roundBonusCardId: selectedBonusCardId ?? boardState.roundBonusCardId,
      roundBonusActionUsed: false,
      canFoundCityWithBuild: false,
      powerActionsAvailable: {
        spades2: true,
        spades1: true,
        tools2: true,
        coins7: true,
        bridge: true,
      },
    },
  };
}

export function parseBgaPastedText(rawText: string, myPlayerName?: string): ParsedBgaLogResult {
  const text = rawText.trim();
  const blockedSet = new Set<keyof PowerActionsAvailability>();
  const summaryLines: string[] = [];

  if (!text) {
    return {
      blockedPowerActions: [],
      detectedRound: null,
      detectedPowerGain: 0,
      detectedFinalVp: null,
      detectedPlacement: null,
      detectedStandings: [],
      summaryLines: ['Cole um trecho do log ou placar do BGA para analisar.'],
    };
  }

  // 1. Blocked power actions (PT-BR & EN)
  if (/(?:2\s*(?:pás|pas|spades?)|a[çc][ãa]o\s+de\s+poder.{0,18}6|power\s+action.{0,18}6)/i.test(text)) {
    blockedSet.add('spades2');
  }
  if (/(?:1\s*(?:pá|pa|spade)|a[çc][ãa]o\s+de\s+poder.{0,18}4.{0,12}p[aá]|power\s+action.{0,18}4.{0,12}spade)/i.test(text)) {
    blockedSet.add('spades1');
  }
  if (/(?:a[çc][ãa]o\s+de\s+poder.{0,24}(?:2\s*(?:ferramentas?|tools?))|power\s+action.{0,24}2\s*tools?|pegou\s+2\s+ferramentas?|takes?\s+2\s+tools?)/i.test(text)) {
    blockedSet.add('tools2');
  }
  if (/(?:7\s*(?:moedas?|coins?))/i.test(text)) {
    blockedSet.add('coins7');
  }
  if (/(?:constru[ií]u.{0,12}ponte|builds?\s+a\s+bridge|power\s+action.{0,12}bridge)/i.test(text)) {
    blockedSet.add('bridge');
  }

  const blockedPowerActions = [...blockedSet];
  if (blockedPowerActions.length > 0) {
    const labelMap: Record<keyof PowerActionsAvailability, string> = {
      spades2: '6P (2 Pás)',
      spades1: '4P (1 Pá)',
      tools2: '4P (2 Ferr.)',
      coins7: '4P (7 Moedas)',
      bridge: '3P (Ponte)',
    };
    summaryLines.push(
      `Ações de Poder detectadas como bloqueadas: ${blockedPowerActions.map((k) => labelMap[k]).join(', ')}.`
    );
  }

  // 2. Round detection
  let detectedRound: number | null = null;
  const roundRegex = /(?:rodada|round)\s*([1-6])/gi;
  let rm: RegExpExecArray | null;
  while ((rm = roundRegex.exec(text)) !== null) {
    const num = Number(rm[1]);
    if (num >= 1 && num <= 6 && (detectedRound === null || num > detectedRound)) {
      detectedRound = num;
    }
  }
  if (detectedRound !== null) {
    summaryLines.push(`Rodada detectada: R${detectedRound}/6.`);
  }

  // 3. Passive power gain / leech
  let detectedPowerGain = 0;
  const powerRegex = /(?:ganha|ganhou|recebe|recebeu|gains?|receives?|leech)\s*\+?(\d{1,2})\s*(?:de\s*)?(?:poder|power)/gi;
  let pm: RegExpExecArray | null;
  while ((pm = powerRegex.exec(text)) !== null) {
    detectedPowerGain += Number(pm[1]);
  }
  detectedPowerGain = Math.min(20, detectedPowerGain);
  if (detectedPowerGain > 0) {
    summaryLines.push(`Ganho de Poder detectado: +${detectedPowerGain}P.`);
  }

  // 4. End-of-game standings
  const detectedStandings: Array<{ name: string; vp: number; placement: number }> = [];
  const lineRegex = /^\s*#?([1-5])(?:º|°|st|nd|rd|th|\.)?\s+([A-Za-zÀ-ÿ0-9_\-.() ]{2,36}?)\s*[:\-–|]?\s*(\d{2,3})\s*(?:pv|pts?|points?|pontos?)?\s*$/i;
  for (const line of text.split(/\r?\n/)) {
    const lm = line.match(lineRegex);
    if (lm) {
      detectedStandings.push({
        placement: Number(lm[1]),
        name: lm[2].trim(),
        vp: Number(lm[3]),
      });
    }
  }

  let detectedFinalVp: number | null = null;
  let detectedPlacement: number | null = null;

  if (detectedStandings.length > 0) {
    const meLower = myPlayerName?.trim().toLowerCase();
    const matched =
      (meLower ? detectedStandings.find((s) => s.name.toLowerCase().includes(meLower)) : undefined) ??
      detectedStandings.find((s) => /(?:você|voce|lu[ií]s|you)/i.test(s.name)) ??
      (detectedStandings.length === 1 ? detectedStandings[0] : undefined);

    if (matched) {
      detectedFinalVp = matched.vp;
      detectedPlacement = matched.placement;
      summaryLines.push(`Placar final detectado para ${matched.name}: ${matched.placement}º lugar (${matched.vp} PV).`);
    } else {
      summaryLines.push(`Placar detectado (${detectedStandings.length} jogadores) — selecione qual linha é a sua.`);
    }
  }

  if (summaryLines.length === 0) {
    summaryLines.push('Nenhum evento reconhecido automaticamente. Cole linhas de ação, rodada ou placar do BGA.');
  }

  return {
    blockedPowerActions,
    detectedRound,
    detectedPowerGain,
    detectedFinalVp,
    detectedPlacement,
    detectedStandings,
    summaryLines,
  };
}
