<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useCompanionStore } from '../stores/companionStore';
import type {
  BestMoveBoardState,
  ExtraIncomeBonus,
  MatchLiveState,
  PowerActionsAvailability,
  RecommendedMove,
  ResourcePool,
} from '../types/game';
import {
  applyPhaseOneIncomeLocal,
  parseBgaPastedTextLocal,
  recommendBestMovesLocal,
  simulatePowerCycleLocal,
} from '../utils/calculators';

const store = useCompanionStore();

interface UndoSnapshot {
  resources: ResourcePool;
  boardState: BestMoveBoardState;
  currentRound: number;
}

const currentRound = ref(1);
const roundScoringId = ref('rs-guild-law');
const nextRoundScoringId = ref('rs-school-banking');
const factionId = ref('philosophers');
const palaceId = ref('palace-6');
const homeTerrainId = ref('forest');

const resources = ref<ResourcePool>({
  coins: 12,
  tools: 4,
  scholars: 1,
  books: 2,
  bowl1: 4,
  bowl2: 6,
  bowl3: 2,
  spadeCostTools: 3,
  innovationsOwnedCount: 0,
  homeTerrainId: 'forest',
});

const boardState = ref<BestMoveBoardState>({
  hasPalaceBuilt: false,
  workshopsOnBoard: 2,
  guildsOnBoard: 1,
  schoolsOnBoard: 0,
  hasAdjacentOpponent: true,
  cheapestOpenHexSpades: 1,
  canFoundCityWithBuild: false,
  contestedPowerAction: true,
  powerActionsAvailable: {
    spades2: true,
    spades1: true,
    tools2: true,
    coins7: true,
    bridge: true,
  },
  passBonusVpEstimate: 2,
  scienceMajorityGap1: false,
  networkMajorityContested: false,
  hexContested: false,
  roundBonusCardId: 'rb-spade-book',
  roundBonusActionUsed: false,
});

const extraIncome = ref<ExtraIncomeBonus>({
  coins: 0,
  tools: 0,
  scholars: 0,
  books: 0,
  power: 0,
});

const selectedBonusCardId = ref('rb-spade-book');
const undoStack = ref<UndoSnapshot[]>([]);
const appliedToast = ref('');
const savedBadge = ref('');
const hudShowSteppers = ref(false);

// Paste BGA Log Modal
const showLogModal = ref(false);
const pastedLogText = ref('');
const myPlayerName = ref('');
const selectedStandingIndex = ref<number | null>(null);

const isHydrating = ref(false);
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function buildLiveState(): MatchLiveState {
  return {
    resources: { ...resources.value },
    boardState: {
      ...boardState.value,
      powerActionsAvailable: { ...boardState.value.powerActionsAvailable },
    },
    extraIncome: { ...extraIncome.value },
    selectedBonusCardId: selectedBonusCardId.value,
    lastUpdatedAt: new Date().toISOString(),
  };
}

async function persistLiveStateNow() {
  const m = store.selectedMatch;
  if (!m || m.status !== 'active' || isHydrating.value) return;
  try {
    await store.updateMatch(m.id, {
      currentRound: currentRound.value,
      liveState: buildLiveState(),
    });
    savedBadge.value = '✓ Salvo na mesa';
    setTimeout(() => (savedBadge.value = ''), 1800);
  } catch {
    savedBadge.value = 'Erro ao salvar';
  }
}

function schedulePersist() {
  if (isHydrating.value || !store.selectedMatch || store.selectedMatch.status !== 'active') return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    persistLiveStateNow();
  }, 500);
}

onBeforeUnmount(() => {
  if (saveTimer) clearTimeout(saveTimer);
});

function syncFromActiveMatch() {
  const m = store.selectedMatch;
  if (!m) return;
  isHydrating.value = true;
  currentRound.value = m.currentRound;
  factionId.value = m.factionId;
  palaceId.value = m.palaceId;
  homeTerrainId.value = m.terrainId;
  roundScoringId.value = m.roundScoringIds[m.currentRound - 1] ?? roundScoringId.value;
  nextRoundScoringId.value = m.roundScoringIds[m.currentRound] ?? '';

  if (m.liveState) {
    resources.value = { ...m.liveState.resources, homeTerrainId: m.terrainId };
    boardState.value = {
      ...m.liveState.boardState,
      powerActionsAvailable: { ...m.liveState.boardState.powerActionsAvailable },
    };
    extraIncome.value = { ...m.liveState.extraIncome };
    selectedBonusCardId.value = m.liveState.selectedBonusCardId ?? '';
  } else {
    resources.value.homeTerrainId = m.terrainId;
  }

  undoStack.value = [];
  setTimeout(() => {
    isHydrating.value = false;
  }, 0);
}

watch(
  () => store.selectedMatch?.id,
  () => syncFromActiveMatch(),
  { immediate: true }
);

watch(currentRound, (r) => {
  const m = store.selectedMatch;
  if (!m) return;
  if (m.roundScoringIds[r - 1]) roundScoringId.value = m.roundScoringIds[r - 1];
  nextRoundScoringId.value = m.roundScoringIds[r] ?? '';
  schedulePersist();
});

watch(
  [resources, boardState, extraIncome, selectedBonusCardId],
  () => schedulePersist(),
  { deep: true }
);

const result = computed(() => {
  const cat = store.catalog;
  if (!cat) return null;
  return recommendBestMovesLocal(cat, {
    currentRound: currentRound.value,
    roundScoringId: roundScoringId.value,
    nextRoundScoringId: nextRoundScoringId.value || undefined,
    factionId: factionId.value,
    palaceId: palaceId.value,
    homeTerrainId: homeTerrainId.value,
    resources: resources.value,
    boardState: boardState.value,
  });
});

const activeRoundScoring = computed(
  () => store.catalog?.roundScorings.find((r) => r.id === roundScoringId.value) ?? null
);

const activeRoundBonus = computed(
  () => store.catalog?.bonusCards.find((b) => b.id === boardState.value.roundBonusCardId) ?? null
);

const incomePreview = computed(() =>
  applyPhaseOneIncomeLocal(
    {
      palaceId: palaceId.value,
      currentRound: currentRound.value,
      selectedBonusCardId: selectedBonusCardId.value || undefined,
      resources: resources.value,
      boardState: boardState.value,
      extraIncome: extraIncome.value,
    },
    store.catalog?.bonusCards,
    store.catalog?.palaces
  )
);

const parsedLog = computed(() => parseBgaPastedTextLocal(pastedLogText.value, myPlayerName.value));

function pushUndo() {
  undoStack.value.push({
    resources: { ...resources.value },
    boardState: {
      ...boardState.value,
      powerActionsAvailable: { ...boardState.value.powerActionsAvailable },
    },
    currentRound: currentRound.value,
  });
}

function showToast(msg: string) {
  appliedToast.value = msg;
  setTimeout(() => (appliedToast.value = ''), 2600);
}

function bumpResource(key: 'coins' | 'tools' | 'scholars' | 'books' | 'bowl1' | 'bowl2' | 'bowl3', delta: number) {
  resources.value[key] = Math.max(0, resources.value[key] + delta);
}

function togglePowerAction(key: keyof PowerActionsAvailability) {
  boardState.value.powerActionsAvailable[key] = !boardState.value.powerActionsAvailable[key];
}

function applyQuickLeech(gain: number) {
  pushUndo();
  const cycle = simulatePowerCycleLocal({
    bowl1: resources.value.bowl1,
    bowl2: resources.value.bowl2,
    bowl3: resources.value.bowl3,
    passiveGain: gain,
    burnCount: 0,
  });
  resources.value.bowl1 = cycle.finalBowl1;
  resources.value.bowl2 = cycle.finalBowl2;
  resources.value.bowl3 = cycle.finalBowl3;
  showToast(`+${cycle.actualPassiveGain}P nas tigelas (custo: -${cycle.vpCost} PV). Painel atualizado!`);
  persistLiveStateNow();
}

function triggerNextRoundIncome() {
  pushUndo();
  const inc = incomePreview.value;
  resources.value = { ...inc.updatedResources };
  boardState.value = {
    ...inc.updatedBoardState,
    powerActionsAvailable: { ...inc.updatedBoardState.powerActionsAvailable },
  };
  currentRound.value = inc.nextRound;
  showToast(
    `R${inc.nextRound}: +${inc.addedCoins}$ · +${inc.addedTools}F · +${inc.addedScholars} Est. · +${inc.addedBooks} Liv. · +${inc.addedPower}P`
  );
  persistLiveStateNow();
}

function applyMove(move: RecommendedMove) {
  pushUndo();

  const d = move.applyDelta;
  resources.value.coins = d.coins;
  resources.value.tools = d.tools;
  resources.value.scholars = d.scholars;
  resources.value.books = d.books;
  resources.value.bowl1 = d.bowl1;
  resources.value.bowl2 = d.bowl2;
  resources.value.bowl3 = d.bowl3;
  resources.value.spadeCostTools = d.spadeCostTools;
  resources.value.innovationsOwnedCount = d.innovationsOwnedCount;

  boardState.value.hasPalaceBuilt = d.hasPalaceBuilt;
  boardState.value.workshopsOnBoard = d.workshopsOnBoard;
  boardState.value.guildsOnBoard = d.guildsOnBoard;
  boardState.value.schoolsOnBoard = d.schoolsOnBoard;
  if (d.consumedPowerAction) {
    boardState.value.powerActionsAvailable[d.consumedPowerAction] = false;
  }
  if (d.roundBonusActionUsed) {
    boardState.value.roundBonusActionUsed = true;
  }
  if (move.category === 'build' || move.category === 'upgrade') {
    boardState.value.canFoundCityWithBuild = false;
  }
  if (move.actionId === 'pass_round' && currentRound.value < 6) {
    const inc = applyPhaseOneIncomeLocal(
      {
        palaceId: palaceId.value,
        currentRound: currentRound.value,
        selectedBonusCardId: selectedBonusCardId.value || undefined,
        resources: resources.value,
        boardState: boardState.value,
        extraIncome: extraIncome.value,
      },
      store.catalog?.bonusCards,
      store.catalog?.palaces
    );
    resources.value = { ...inc.updatedResources };
    boardState.value = {
      ...inc.updatedBoardState,
      powerActionsAvailable: { ...inc.updatedBoardState.powerActionsAvailable },
    };
    currentRound.value = inc.nextRound;
    showToast(`Passou → R${inc.nextRound} com Renda Auto aplicada (+${inc.addedCoins}$ / +${inc.addedTools}F / +${inc.addedPower}P)!`);
  } else {
    showToast(`Registrado: ${move.title}. Próxima recomendação pronta!`);
  }
  persistLiveStateNow();
}

function undoLastMove() {
  const prev = undoStack.value.pop();
  if (!prev) return;
  resources.value = prev.resources;
  boardState.value = prev.boardState;
  currentRound.value = prev.currentRound;
  showToast('Última atualização desfeita.');
  persistLiveStateNow();
}

function applyParsedLogEvents() {
  const p = parsedLog.value;
  pushUndo();
  for (const key of p.blockedPowerActions) {
    boardState.value.powerActionsAvailable[key] = false;
  }
  if (p.detectedRound !== null) {
    currentRound.value = p.detectedRound;
  }
  if (p.detectedPowerGain > 0) {
    const cycle = simulatePowerCycleLocal({
      bowl1: resources.value.bowl1,
      bowl2: resources.value.bowl2,
      bowl3: resources.value.bowl3,
      passiveGain: p.detectedPowerGain,
      burnCount: 0,
    });
    resources.value.bowl1 = cycle.finalBowl1;
    resources.value.bowl2 = cycle.finalBowl2;
    resources.value.bowl3 = cycle.finalBowl3;
  }
  showLogModal.value = false;
  showToast('Eventos do log aplicados no painel!');
  persistLiveStateNow();
}

async function finishMatchFromParsedLog() {
  const m = store.selectedMatch;
  if (!m) return;
  const p = parsedLog.value;
  const chosen =
    selectedStandingIndex.value !== null && p.detectedStandings[selectedStandingIndex.value]
      ? p.detectedStandings[selectedStandingIndex.value]
      : p.detectedFinalVp !== null && p.detectedPlacement !== null
        ? { vp: p.detectedFinalVp, placement: p.detectedPlacement }
        : null;
  if (!chosen) return;
  await store.updateMatch(m.id, {
    status: 'completed',
    currentRound: 6,
    finalVp: chosen.vp,
    placement: chosen.placement,
  });
  showLogModal.value = false;
  store.activeTab = 'stats';
}

function urgencyLabel(u: RecommendedMove['urgency']) {
  if (u === 'alta') return '🔥 Alta Prioridade';
  if (u === 'media') return '⚡ Média';
  return '✓ Normal';
}

function urgencyClass(u: RecommendedMove['urgency']) {
  if (u === 'alta') return 'badge-red';
  if (u === 'media') return 'badge-amber';
  return 'badge-green';
}

function blockabilityClass(b: RecommendedMove['blockability']) {
  if (b === 'disputada') return 'badge-red';
  if (b === 'parcial') return 'badge-amber';
  return 'badge-green';
}
</script>

<template>
  <div class="grid" style="gap: 12px">
    <!-- ========== COMPACT HUD MODE ========== -->
    <template v-if="store.compactHudMode && result">
      <div class="card">
        <div class="between" style="margin-bottom: 6px">
          <div class="hud-res-bar">
            <span class="hud-pill">{{ resources.coins }}$</span>
            <span class="hud-pill">{{ resources.tools }}F</span>
            <span class="hud-pill">{{ resources.scholars }} Est</span>
            <span class="hud-pill">{{ resources.books }} Liv</span>
            <span class="hud-pill" style="color: #e9d5ff">
              P {{ resources.bowl1 }}/{{ resources.bowl2 }}/{{ resources.bowl3 }}
            </span>
          </div>
          <button class="btn btn-sm" @click="hudShowSteppers = !hudShowSteppers">
            {{ hudShowSteppers ? 'Ocultar' : 'Editar' }}
          </button>
        </div>

        <div class="row" style="gap: 5px; margin-bottom: 6px">
          <span class="muted" style="font-size: 10px">Leech:</span>
          <button class="btn btn-power btn-sm" @click="applyQuickLeech(1)">+1P</button>
          <button class="btn btn-power btn-sm" @click="applyQuickLeech(2)">+2P</button>
          <button class="btn btn-power btn-sm" @click="applyQuickLeech(3)">+3P</button>
          <button class="btn btn-power btn-sm" @click="applyQuickLeech(4)">+4P</button>
          <span v-if="savedBadge" class="badge badge-green" style="font-size: 10px">{{ savedBadge }}</span>
        </div>

        <div class="row" style="gap: 5px">
          <label class="toggle-tile" :class="{ 'is-checked': boardState.canFoundCityWithBuild }" style="padding: 4px 8px; font-size: 11px">
            <input v-model="boardState.canFoundCityWithBuild" type="checkbox" style="margin: 0" />
            Cidade
          </label>
          <label class="toggle-tile" :class="{ 'is-checked': boardState.contestedPowerAction }" style="padding: 4px 8px; font-size: 11px">
            <input v-model="boardState.contestedPowerAction" type="checkbox" style="margin: 0" />
            Poder Disp.
          </label>
          <label class="toggle-tile" :class="{ 'is-checked': boardState.hasAdjacentOpponent }" style="padding: 4px 8px; font-size: 11px">
            <input v-model="boardState.hasAdjacentOpponent" type="checkbox" style="margin: 0" />
            Guilda 3$
          </label>
          <label class="toggle-tile" :class="{ 'is-checked': boardState.hexContested }" style="padding: 4px 8px; font-size: 11px">
            <input v-model="boardState.hexContested" type="checkbox" style="margin: 0" />
            Hex Disp.
          </label>
        </div>

        <div v-if="activeRoundBonus" class="between" style="margin-top: 6px; font-size: 11px">
          <span class="badge badge-green">Bônus: {{ activeRoundBonus.namePt }}</span>
          <label v-if="activeRoundBonus.hasSpecialAction" class="muted" style="cursor: pointer">
            <input v-model="boardState.roundBonusActionUsed" type="checkbox" style="margin-right: 3px" />
            Usada
          </label>
        </div>

        <div v-if="hudShowSteppers" class="grid grid-2" style="gap: 6px; margin-top: 8px">
          <div v-for="item in [
            { key: 'coins' as const, label: '$' },
            { key: 'tools' as const, label: 'F' },
            { key: 'scholars' as const, label: 'Est' },
            { key: 'books' as const, label: 'Liv' },
            { key: 'bowl2' as const, label: 'P-II' },
            { key: 'bowl3' as const, label: 'P-III' },
          ]" :key="item.key" class="stepper-card" style="padding: 5px 8px">
            <div class="stepper-controls" style="margin-top: 0">
              <button class="stepper-btn" style="width: 22px; height: 22px; font-size: 13px" @click="bumpResource(item.key, -1)">−</button>
              <strong class="num-mono" style="font-size: 12px">{{ item.label }}: {{ resources[item.key] }}</strong>
              <button class="stepper-btn" style="width: 22px; height: 22px; font-size: 13px" @click="bumpResource(item.key, 1)">+</button>
            </div>
          </div>
        </div>
      </div>

      <div v-if="appliedToast" class="banner banner-success" style="padding: 8px 10px; font-size: 12px">
        {{ appliedToast }}
      </div>

      <div class="card hero-card">
        <div class="between" style="margin-bottom: 6px">
          <span class="badge badge-amber">#1 R{{ currentRound }}/6</span>
          <div class="row" style="gap: 4px">
            <span class="badge" :class="blockabilityClass(result.bestMove.blockability)">
              {{ result.bestMove.blockabilityLabel }}
            </span>
            <span class="badge badge-green">+{{ result.bestMove.rawValueVpEq }} PV</span>
          </div>
        </div>

        <h2 style="margin: 0 0 4px; font-size: 17px; color: #fef3c7">
          {{ result.bestMove.title }}
        </h2>
        <div v-if="result.bestMove.proPrincipleTag" style="margin-bottom: 4px">
          <span class="badge badge-purple" style="font-size: 10px">🎓 {{ result.bestMove.proPrincipleTag }}</span>
        </div>
        <div class="muted" style="margin-bottom: 6px">
          Custo: <strong>{{ result.bestMove.costSummary }}</strong>
          <span v-if="result.bestMove.leadOverSecondVpEq > 0"> · +{{ result.bestMove.leadOverSecondVpEq }} vs #2</span>
        </div>

        <p style="margin: 0 0 6px; font-size: 12px">{{ result.bestMove.whyBestSummary }}</p>

        <ul style="margin: 0 0 8px; padding-left: 16px; font-size: 11px; color: #e2e8f0">
          <li v-for="(r, idx) in result.bestMove.reasons.slice(0, 3)" :key="idx">{{ r }}</li>
        </ul>

        <div v-if="result.bestMove.conversionRecipe.length" class="banner banner-warning" style="padding: 6px 8px; font-size: 11px; margin-bottom: 8px">
          ⚡ {{ result.bestMove.conversionRecipe.join(' · ') }}
        </div>

        <button class="btn btn-primary" style="width: 100%; margin-bottom: 4px" @click="applyMove(result.bestMove)">
          ✓ Fiz esta jogada no BGA
        </button>
        <div class="muted" style="font-size: 10px; text-align: center">
          Você executa a jogada no BGA; este botão apenas atualiza seu painel.
        </div>
      </div>

      <div class="grid grid-2" style="gap: 6px">
        <button class="btn btn-success btn-sm" @click="triggerNextRoundIncome">
          ⏭ Próx. Rodada (+Renda)
        </button>
        <button class="btn btn-sm" @click="showLogModal = true">
          📋 Colar Log BGA
        </button>
      </div>

      <div v-if="result.alternatives[0]" class="list-item" style="padding: 8px 10px; cursor: default">
        <div class="between">
          <span style="font-size: 11px"><strong>#2:</strong> {{ result.alternatives[0].title }}</span>
          <span class="badge badge-red">{{ result.alternatives[0].leadOverSecondVpEq }}</span>
        </div>
      </div>
      <div class="between">
        <button class="btn btn-sm" :disabled="undoStack.length === 0" @click="undoLastMove">
          ↩ Desfazer ({{ undoStack.length }})
        </button>
        <span class="muted" style="font-size: 10px">
          Próx. renda: +{{ incomePreview.addedCoins }}$ / +{{ incomePreview.addedTools }}F / +{{ incomePreview.addedPower }}P
        </span>
      </div>
    </template>

    <!-- ========== FULL MODE ========== -->
    <template v-else>
      <div class="card">
        <div class="between" style="margin-bottom: 10px">
          <div>
            <h2 class="card-title">Painel Rápido de Decisão (0 ms · Somente Consultivo)</h2>
            <p class="muted" style="margin: 2px 0 0">
              Você realiza as jogadas no BGA. O painel calcula a melhor opção, salva o estado automaticamente por mesa e soma sua renda da Fase I.
            </p>
          </div>
          <div class="row">
            <span v-if="savedBadge" class="badge badge-green">{{ savedBadge }}</span>
            <button class="btn btn-sm" @click="showLogModal = true">📋 Colar Log / Placar BGA</button>
            <button class="btn btn-sm" :disabled="undoStack.length === 0" @click="undoLastMove">
              ↩ Desfazer ({{ undoStack.length }})
            </button>
          </div>
        </div>

        <div class="grid grid-4" style="gap: 8px">
          <div class="field">
            <label>Rodada</label>
            <select v-model.number="currentRound" class="select">
              <option v-for="r in 6" :key="r" :value="r">R{{ r }}/6</option>
            </select>
          </div>
          <div class="field">
            <label>Pontuação desta Rodada</label>
            <select v-model="roundScoringId" class="select">
              <option v-for="rs in store.catalog?.roundScorings" :key="rs.id" :value="rs.id">
                {{ rs.namePt }}
              </option>
            </select>
            <span v-if="currentRound === 6" class="muted" style="font-size: 10px">
              Fase III: sem bônus na R6 (coberto pela Pontuação Final)
            </span>
            <span v-else-if="activeRoundScoring" class="muted" style="font-size: 10px">
              Fase III: <strong>{{ activeRoundScoring.phaseThreeBonusPt }}</strong>
            </span>
          </div>
          <div class="field">
            <label>Próxima Rodada</label>
            <select v-model="nextRoundScoringId" class="select">
              <option value="">—</option>
              <option v-for="rs in store.catalog?.roundScorings" :key="rs.id" :value="rs.id">
                {{ rs.namePt }}
              </option>
            </select>
          </div>
          <div class="field">
            <label>Facção / Palácio</label>
            <div class="row" style="flex-wrap: nowrap; gap: 4px">
              <select v-model="factionId" class="select">
                <option v-for="f in store.catalog?.factions" :key="f.id" :value="f.id">
                  {{ f.namePt }}
                </option>
              </select>
              <select v-model="palaceId" class="select" style="max-width: 96px">
                <option v-for="p in store.catalog?.palaces" :key="p.id" :value="p.id">
                  #{{ p.number }}
                </option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div class="split-layout" style="grid-template-columns: 370px minmax(0, 1fr)">
        <!-- Left: Steppers, Leech, Phase-I Income, Toggles -->
        <aside class="grid" style="gap: 12px; align-content: start">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">Recursos Atuais</h3>
              <span class="badge badge-purple">
                Máx. P3: {{ resources.bowl3 + Math.floor(resources.bowl2 / 2) }}P
              </span>
            </div>

            <div class="row" style="gap: 5px; margin-bottom: 10px">
              <span class="muted" style="font-size: 11px">Leech rápido:</span>
              <button class="btn btn-power btn-sm" @click="applyQuickLeech(1)">+1P grátis</button>
              <button class="btn btn-power btn-sm" @click="applyQuickLeech(2)">+2P (-1PV)</button>
              <button class="btn btn-power btn-sm" @click="applyQuickLeech(3)">+3P (-2PV)</button>
              <button class="btn btn-power btn-sm" @click="applyQuickLeech(4)">+4P (-3PV)</button>
            </div>

            <div class="grid grid-2" style="gap: 8px">
              <div v-for="item in [
                { key: 'coins' as const, label: 'Moedas ($)' },
                { key: 'tools' as const, label: 'Ferramentas (F)' },
                { key: 'scholars' as const, label: 'Estudiosos' },
                { key: 'books' as const, label: 'Livros' },
                { key: 'bowl1' as const, label: 'Tigela I' },
                { key: 'bowl2' as const, label: 'Tigela II' },
                { key: 'bowl3' as const, label: 'Tigela III' },
              ]" :key="item.key" class="stepper-card">
                <div class="stepper-label">{{ item.label }}</div>
                <div class="stepper-controls">
                  <button class="stepper-btn" @click="bumpResource(item.key, -1)">−</button>
                  <strong class="stepper-value">{{ resources[item.key] }}</strong>
                  <button class="stepper-btn" @click="bumpResource(item.key, 1)">+</button>
                </div>
              </div>

              <div class="stepper-card">
                <div class="stepper-label">Custo da Pá</div>
                <div class="row" style="margin-top: 6px; gap: 4px">
                  <button
                    v-for="c in ([3, 2, 1] as const)"
                    :key="c"
                    class="btn btn-sm"
                    :class="resources.spadeCostTools === c ? 'btn-primary' : ''"
                    @click="resources.spadeCostTools = c"
                  >
                    {{ c }}F
                  </button>
                </div>
              </div>
            </div>

            <div class="field" style="margin-top: 10px">
              <label>Pás do melhor hexágono livre</label>
              <div class="row" style="gap: 6px">
                <button
                  v-for="sp in ([0, 1, 2, 3] as const)"
                  :key="sp"
                  class="btn btn-sm"
                  :class="boardState.cheapestOpenHexSpades === sp ? 'btn-primary' : ''"
                  @click="boardState.cheapestOpenHexSpades = sp"
                >
                  {{ sp }} pá{{ sp === 1 ? '' : 's' }}
                </button>
              </div>
            </div>

            <div class="grid grid-3" style="margin-top: 10px; gap: 6px">
              <div class="field">
                <label>Oficinas</label>
                <input v-model.number="boardState.workshopsOnBoard" type="number" min="0" max="8" class="input" />
              </div>
              <div class="field">
                <label>Guildas</label>
                <input v-model.number="boardState.guildsOnBoard" type="number" min="0" max="4" class="input" />
              </div>
              <div class="field">
                <label>Escolas</label>
                <input v-model.number="boardState.schoolsOnBoard" type="number" min="0" max="3" class="input" />
              </div>
            </div>
          </div>

          <!-- Auto Phase-I Income Box -->
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">Bônus da Rodada & Renda (Fase I)</h3>
              <span class="badge badge-green">Próx.: R{{ incomePreview.nextRound }}</span>
            </div>

            <div class="field" style="margin-bottom: 8px">
              <label>Seu Bônus da Rodada ATUAL</label>
              <select v-model="boardState.roundBonusCardId" class="select">
                <option value="">Nenhum / não informado</option>
                <option v-for="bc in store.catalog?.bonusCards" :key="'act-' + bc.id" :value="bc.id">
                  {{ bc.namePt }}
                </option>
              </select>
              <label v-if="activeRoundBonus?.hasSpecialAction" class="row muted" style="cursor: pointer; margin-top: 3px; text-transform: none">
                <input v-model="boardState.roundBonusActionUsed" type="checkbox" />
                Ação especial deste bônus já foi usada nesta rodada
              </label>
            </div>

            <div class="field" style="margin-bottom: 8px">
              <label>Próximo Bônus da Rodada (ao passar)</label>
              <select v-model="selectedBonusCardId" class="select">
                <option value="">Manter / nenhum</option>
                <option v-for="bc in store.catalog?.bonusCards" :key="bc.id" :value="bc.id">
                  {{ bc.namePt }}
                </option>
              </select>
            </div>

            <div class="muted" style="font-size: 11px; margin-bottom: 8px">
              Prévia: <strong>+{{ incomePreview.addedCoins }}$</strong> ·
              <strong>+{{ incomePreview.addedTools }}F</strong> ·
              <strong>+{{ incomePreview.addedScholars }} Est.</strong> ·
              <strong>+{{ incomePreview.addedBooks }} Liv.</strong> ·
              <strong>+{{ incomePreview.addedPower }}P</strong>
            </div>

            <button class="btn btn-success" style="width: 100%" @click="triggerNextRoundIncome">
              ⏭ Próxima Rodada (+Renda Auto)
            </button>
          </div>

          <div class="card">
            <h3 class="card-title" style="margin-bottom: 10px">Situação Tática (1 clique)</h3>
            <div class="grid" style="gap: 6px">
              <label class="toggle-tile" :class="{ 'is-checked': boardState.hasAdjacentOpponent }">
                <input v-model="boardState.hasAdjacentOpponent" type="checkbox" />
                Vizinho adjacente (Guilda por 3$)
              </label>
              <label class="toggle-tile" :class="{ 'is-checked': boardState.canFoundCityWithBuild }">
                <input v-model="boardState.canFoundCityWithBuild" type="checkbox" />
                Construir/evoluir funda Cidade agora
              </label>
              <label class="toggle-tile" :class="{ 'is-checked': boardState.contestedPowerAction }">
                <input v-model="boardState.contestedPowerAction" type="checkbox" />
                Ações de Poder estão disputadas
              </label>
              <label class="toggle-tile" :class="{ 'is-checked': boardState.hexContested }">
                <input v-model="boardState.hexContested" type="checkbox" />
                Hexágono alvo disputado (risco de landlock)
              </label>
              <label class="toggle-tile" :class="{ 'is-checked': boardState.scienceMajorityGap1 }">
                <input v-model="boardState.scienceMajorityGap1" type="checkbox" />
                +1 Ciência vira maioria (8/4/2 PV)
              </label>
              <label class="toggle-tile" :class="{ 'is-checked': boardState.networkMajorityContested }">
                <input v-model="boardState.networkMajorityContested" type="checkbox" />
                Disputa aberta de Maior Rede (18 PV)
              </label>
              <label class="toggle-tile" :class="{ 'is-checked': boardState.hasPalaceBuilt }">
                <input v-model="boardState.hasPalaceBuilt" type="checkbox" />
                Palácio já construído
              </label>
            </div>

            <div class="field" style="margin-top: 10px">
              <label>Ações de Poder Livres no Tabuleiro</label>
              <div class="row" style="gap: 6px">
                <button
                  class="btn btn-sm"
                  :class="boardState.powerActionsAvailable.spades2 ? 'btn-power' : ''"
                  @click="togglePowerAction('spades2')"
                >
                  6P: 2 Pás
                </button>
                <button
                  class="btn btn-sm"
                  :class="boardState.powerActionsAvailable.spades1 ? 'btn-power' : ''"
                  @click="togglePowerAction('spades1')"
                >
                  4P: 1 Pá
                </button>
                <button
                  class="btn btn-sm"
                  :class="boardState.powerActionsAvailable.tools2 ? 'btn-power' : ''"
                  @click="togglePowerAction('tools2')"
                >
                  4P: 2F
                </button>
                <button
                  class="btn btn-sm"
                  :class="boardState.powerActionsAvailable.coins7 ? 'btn-power' : ''"
                  @click="togglePowerAction('coins7')"
                >
                  4P: 7$
                </button>
              </div>
            </div>
          </div>
        </aside>

        <!-- Right: Hero Recommendation + Alternatives + Near Miss -->
        <section v-if="result" class="grid" style="gap: 12px; align-content: start">
          <div v-if="appliedToast" class="banner banner-success">
            <strong>{{ appliedToast }}</strong>
          </div>

          <div class="card hero-card">
            <div class="between" style="margin-bottom: 8px">
              <div class="row">
                <span class="badge badge-amber" style="font-size: 12px">#1 FAZER AGORA</span>
                <span class="badge" :class="blockabilityClass(result.bestMove.blockability)">
                  {{ result.bestMove.blockabilityLabel }}
                </span>
                <span v-if="result.bestMove.proPrincipleTag" class="badge badge-purple">
                  🎓 {{ result.bestMove.proPrincipleTag }}
                </span>
              </div>
              <div class="row">
                <span class="badge badge-green num-mono" style="font-size: 13px">
                  +{{ result.bestMove.rawValueVpEq }} PV eq.
                </span>
                <span class="badge badge-blue num-mono" title="Score final considerando risco de bloqueio">
                  Prioridade: {{ result.bestMove.priorityScore }}
                </span>
              </div>
            </div>

            <div class="between" style="margin-bottom: 8px">
              <h2 style="margin: 0; font-size: 22px; color: #fef3c7">
                {{ result.bestMove.title }}
              </h2>
              <span class="muted">Custo: <strong>{{ result.bestMove.costSummary }}</strong></span>
            </div>

            <p style="margin: 0 0 12px; font-size: 14px; font-weight: 600">
              {{ result.bestMove.whyBestSummary }}
            </p>

            <div class="grid grid-4" style="gap: 8px; margin-bottom: 12px">
              <div class="pillar-card pillar-green">
                <div class="pillar-label">PV Diretos / Rodada</div>
                <strong class="pillar-val">+{{ result.bestMove.scoreBreakdown.immediateAndRoundVp }}</strong>
              </div>
              <div class="pillar-card pillar-blue">
                <div class="pillar-label">Retorno até R6</div>
                <strong class="pillar-val">+{{ result.bestMove.scoreBreakdown.economicReturnVp }}</strong>
              </div>
              <div class="pillar-card pillar-purple">
                <div class="pillar-label">Tempo / Posição</div>
                <strong class="pillar-val">
                  {{ result.bestMove.scoreBreakdown.strategicAndTempoVp >= 0 ? '+' : '' }}{{ result.bestMove.scoreBreakdown.strategicAndTempoVp }}
                </strong>
              </div>
              <div class="pillar-card pillar-red">
                <div class="pillar-label">Custo / Queima</div>
                <strong class="pillar-val">−{{ result.bestMove.scoreBreakdown.resourceAndBurnPenaltyVp }}</strong>
              </div>
            </div>
            <div class="muted" style="font-size: 11px; margin: -6px 0 12px; text-align: right">
              Ajuste de Prioridade (Bloqueio/Tempo):
              <strong class="num-mono" :style="{ color: result.bestMove.scoreBreakdown.priorityAdjustmentVp >= 0 ? '#fde68a' : '#86efac' }">
                {{ result.bestMove.scoreBreakdown.priorityAdjustmentVp >= 0 ? '+' : '' }}{{ result.bestMove.scoreBreakdown.priorityAdjustmentVp }}
              </strong>
              → Score de Ordem: <strong class="num-mono">{{ result.bestMove.priorityScore }}</strong>
            </div>

            <div class="grid grid-2" style="gap: 10px; margin-bottom: 12px">
              <div>
                <strong style="font-size: 12px; color: #fde68a">Por que esta é a melhor jogada?</strong>
                <ul style="margin: 6px 0 0; padding-left: 18px; font-size: 13px">
                  <li v-for="(r, idx) in result.bestMove.reasons" :key="idx" style="margin-bottom: 3px">
                    {{ r }}
                  </li>
                </ul>
              </div>

              <div class="grid" style="gap: 8px; align-content: start">
                <div v-if="result.bestMove.conversionRecipe.length" class="banner banner-warning" style="padding: 8px 10px">
                  <strong style="font-size: 12px">⚡ Receita de Conversão / Queima:</strong>
                  <ul style="margin: 4px 0 0; padding-left: 16px; font-size: 12px">
                    <li v-for="(step, idx) in result.bestMove.conversionRecipe" :key="idx">{{ step }}</li>
                  </ul>
                </div>
                <div v-if="result.bestMove.tradeoffs.length" class="banner banner-danger" style="padding: 8px 10px">
                  <strong style="font-size: 12px">Pontos de atenção:</strong>
                  <ul style="margin: 4px 0 0; padding-left: 16px; font-size: 12px">
                    <li v-for="(t, idx) in result.bestMove.tradeoffs" :key="idx">{{ t }}</li>
                  </ul>
                </div>
              </div>
            </div>

            <div class="between">
              <span class="muted">
                Você faz a jogada no BGA — clique ao lado apenas para atualizar seu painel.
              </span>
              <button class="btn btn-primary" @click="applyMove(result.bestMove)">
                ✓ Fiz esta jogada no BGA
              </button>
            </div>
          </div>

          <!-- Recommended Turn Sequence Strip -->
          <div v-if="result.roundSequencePlan.length > 0" class="card">
            <div class="card-header" style="margin-bottom: 8px">
              <h3 class="card-title">🧭 Ordem Recomendada dos Próximos Turnos</h3>
              <span class="muted">Disputadas primeiro · Imbloqueáveis depois</span>
            </div>
            <div class="grid grid-3" style="gap: 8px">
              <div
                v-for="seq in result.roundSequencePlan"
                :key="seq.step"
                class="sequence-card"
                :class="`seq-${seq.blockability}`"
              >
                <div class="between" style="margin-bottom: 5px">
                  <span class="row" style="gap: 6px">
                    <span class="step-circle">{{ seq.step }}</span>
                    <strong style="font-size: 12px">Passo {{ seq.step }}</strong>
                  </span>
                  <span class="badge" :class="blockabilityClass(seq.blockability)" style="font-size: 10px">
                    {{ seq.blockability === 'disputada' ? 'Disputada' : seq.blockability === 'imbloqueavel' ? 'Imbloqueável' : 'Interação' }}
                  </span>
                </div>
                <div style="font-size: 12.5px; font-weight: 600">{{ seq.title }}</div>
                <div class="muted" style="font-size: 11px; margin-top: 2px">{{ seq.reason }}</div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3 class="card-title">Alternativas Imediatas (Comparativo)</h3>
              <span class="muted">Ordenadas por Prioridade Tática (PV eq. + risco de bloqueio)</span>
            </div>
            <div class="grid" style="gap: 8px">
              <div
                v-for="(alt, idx) in result.alternatives"
                :key="alt.actionId"
                class="list-item"
                style="cursor: default"
              >
                <div class="between">
                  <div class="row">
                    <span class="badge">#{{ idx + 2 }}</span>
                    <strong>{{ alt.title }}</strong>
                    <span class="badge" :class="blockabilityClass(alt.blockability)" style="font-size: 10px">
                      {{ alt.blockabilityLabel }}
                    </span>
                    <span class="muted">({{ alt.costSummary }})</span>
                  </div>
                  <div class="row">
                    <span class="badge">+{{ alt.rawValueVpEq }} PV eq.</span>
                    <span class="badge badge-blue">Prio {{ alt.priorityScore }}</span>
                    <button class="btn btn-sm" @click="applyMove(alt)">Fiz esta</button>
                  </div>
                </div>
                <p class="muted" style="margin: 5px 0 0">
                  {{ alt.whyBestSummary }}
                  <span v-if="alt.tradeoffs[0]" style="color: #fca5a5"> · ⚠ {{ alt.tradeoffs[0] }}</span>
                </p>
              </div>
            </div>
          </div>

          <div v-if="result.nearMissMoves.length" class="card">
            <div class="card-header">
              <h3 class="card-title">Quase Disponíveis (se aceitar Leech / ganhar recursos!)</h3>
              <span class="muted">Jogadas de alto valor logo acima do seu orçamento atual</span>
            </div>
            <div class="grid grid-2" style="gap: 8px">
              <div v-for="nm in result.nearMissMoves" :key="nm.actionId" class="list-item" style="cursor: default">
                <div class="between">
                  <strong>{{ nm.title }}</strong>
                  <span class="badge badge-purple">Potencial +{{ nm.potentialScoreVpEq }}</span>
                </div>
                <p class="muted" style="margin: 4px 0 0">{{ nm.missingSummary }}</p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </template>

    <!-- ========== PASTE BGA LOG MODAL ========== -->
    <div v-if="showLogModal" class="modal-backdrop" @click.self="showLogModal = false">
      <div class="modal">
        <div class="card-header">
          <h3 class="card-title">📋 Colar Log ou Placar do BGA</h3>
          <button class="btn btn-sm" @click="showLogModal = false">✕</button>
        </div>
        <p class="muted" style="margin: 0 0 10px">
          Copie manualmente um trecho do log lateral (PT-BR ou EN) ou o placar final do BGA e cole abaixo. Nenhuma leitura automática ou ação no BGA é feita.
        </p>

        <div class="field" style="margin-bottom: 8px">
          <label>Seu nick no BGA (opcional, para achar sua linha no placar)</label>
          <input v-model="myPlayerName" class="input" placeholder="Ex.: Luís" />
        </div>

        <div class="field" style="margin-bottom: 10px">
          <label>Texto copiado do BGA</label>
          <textarea
            v-model="pastedLogText"
            class="textarea"
            style="min-height: 110px"
            placeholder="Ex.:&#10;Rodada 4&#10;Marina_BR pegou 2 pás&#10;Você ganha 3 de poder&#10;1º Luís 174 PV"
          ></textarea>
        </div>

        <div class="banner" style="margin-bottom: 10px">
          <strong>Resumo detectado:</strong>
          <ul style="margin: 6px 0 0; padding-left: 18px; font-size: 12px">
            <li v-for="(line, i) in parsedLog.summaryLines" :key="i">{{ line }}</li>
          </ul>
        </div>

        <div v-if="parsedLog.detectedStandings.length > 0" class="grid" style="gap: 6px; margin-bottom: 12px">
          <label
            v-for="(row, idx) in parsedLog.detectedStandings"
            :key="idx"
            class="between list-item"
            style="padding: 6px 10px; font-size: 12px"
          >
            <span class="row">
              <input v-model="selectedStandingIndex" type="radio" :value="idx" />
              <strong>{{ row.placement }}º {{ row.name }}</strong>
            </span>
            <span class="badge badge-amber">{{ row.vp }} PV</span>
          </label>
        </div>

        <div class="row" style="justify-content: flex-end">
          <button class="btn" @click="showLogModal = false">Cancelar</button>
          <button
            v-if="parsedLog.blockedPowerActions.length || parsedLog.detectedRound !== null || parsedLog.detectedPowerGain > 0"
            class="btn btn-power"
            @click="applyParsedLogEvents"
          >
            Aplicar Eventos na Mesa
          </button>
          <button
            v-if="store.selectedMatch && (selectedStandingIndex !== null || parsedLog.detectedFinalVp !== null)"
            class="btn btn-success"
            @click="finishMatchFromParsedLog"
          >
            Encerrar Mesa e Salvar no Diário
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
