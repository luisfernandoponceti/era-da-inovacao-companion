<script setup lang="ts">
import { computed, ref } from 'vue';
import { useCompanionStore } from '../stores/companionStore';
import type { DraftCandidate, DraftCategory, DraftFormat, ScienceId } from '../types/game';
import { analyzeDraftSynergyLocal } from '../utils/calculators';

const store = useCompanionStore();

// Draft format & seating (BGA Arena default = Reverse Snake!)
const mode = ref<'pool' | 'manual'>('pool');
const draftFormat = ref<DraftFormat>('reverse_snake');
const playerCount = ref(4);
const mySeat = ref(4); // Round 1 turn order (In Reverse Snake, Seat N picks #1 overall!)

// Table setup pools
const availableFactionIds = ref<string[]>(['philosophers', 'felines', 'blessed', 'omar', 'psychics']);
const availableTerrainIds = ref<string[]>(['forest', 'desert', 'lake', 'plains', 'swamp']);
const availablePalaceIds = ref<string[]>(['palace-6', 'palace-5', 'palace-1', 'palace-10', 'palace-17']);

// Rival picks (excluded + Terrain Wheel neighbors)
const opponentFactionIds = ref<string[]>([]);
const opponentTerrainIds = ref<string[]>(['lake']);
const opponentPalaceIds = ref<string[]>([]);
const opponentBonusCardIds = ref<string[]>([]);

// My locked picks during Reverse Snake Draft
const myLockedFactionId = ref('');
const myLockedTerrainId = ref('');
const myLockedPalaceId = ref('');
const myLockedBonusCardId = ref('');

// UI organization state (reduces clutter!)
const showOnlyOpenOnTable = ref(false);
const setupSubTab = ref<'rounds' | 'innovations' | 'books' | 'bonus'>('rounds');
const showCatalog = ref(false);
const catalogFilter = ref<'factions' | 'palaces' | 'innovations' | 'books' | 'bonus'>('factions');
const searchQuery = ref('');

// Round Scorings (12 official tiles with Phase III Science Bonus!) & Science override
const roundScoringIds = ref<string[]>([
  'rs-guild-law',
  'rs-school-banking',
  'rs-innovation-law',
  'rs-city-engineering',
  'rs-palace-banking',
  'rs-spade-engineering',
]);
const roundScienceIds = ref<Array<ScienceId | ''>>(['', '', '', '', '', '']);

// Table displays
const availableInnovationIds = ref<string[]>([
  'schools-neutral',
  'trading-routes',
  'libraries',
  'league-of-cities',
  'deus-ex-machina',
  'monument',
]);
const availableBookActionIds = ref<string[]>(['ba-power', 'ba-science', 'ba-coins']);
const availableBonusCardIds = ref<string[]>([
  'rb-spade-book',
  'rb-level-tools',
  'rb-bridge-book',
  'rb-guild-power',
  'rb-power-coins',
  'rb-coins-6',
  'rb-scholar',
]);

// Manual candidate mode
const candidates = ref<DraftCandidate[]>([
  { id: 'c-1', factionId: 'philosophers', terrainId: 'forest', palaceId: 'palace-6', bonusCardId: 'rb-spade-book' },
  { id: 'c-2', factionId: 'felines', terrainId: 'desert', palaceId: 'palace-5', bonusCardId: 'rb-level-tools' },
]);

// Result filters
const filterFactionId = ref('');
const filterTerrainId = ref('');
const filterPalaceId = ref('');

function ensureSeatBounds() {
  if (mySeat.value > playerCount.value) mySeat.value = playerCount.value;
}

function toggleInList(list: string[], id: string) {
  const idx = list.indexOf(id);
  if (idx !== -1) list.splice(idx, 1);
  else list.push(id);
}

function clearLockIfMatches(kind: DraftCategory, id: string) {
  if (kind === 'faction' && myLockedFactionId.value === id) myLockedFactionId.value = '';
  if (kind === 'terrain' && myLockedTerrainId.value === id) myLockedTerrainId.value = '';
  if (kind === 'palace' && myLockedPalaceId.value === id) myLockedPalaceId.value = '';
  if (kind === 'bonusCard' && myLockedBonusCardId.value === id) myLockedBonusCardId.value = '';
}

function toggleMyLock(kind: DraftCategory, id: string) {
  if (kind === 'faction') {
    myLockedFactionId.value = myLockedFactionId.value === id ? '' : id;
    if (myLockedFactionId.value === id) {
      if (!availableFactionIds.value.includes(id)) availableFactionIds.value.push(id);
      opponentFactionIds.value = opponentFactionIds.value.filter((x) => x !== id);
    }
  } else if (kind === 'terrain') {
    myLockedTerrainId.value = myLockedTerrainId.value === id ? '' : id;
    if (myLockedTerrainId.value === id) {
      if (!availableTerrainIds.value.includes(id)) availableTerrainIds.value.push(id);
      opponentTerrainIds.value = opponentTerrainIds.value.filter((x) => x !== id);
    }
  } else if (kind === 'palace') {
    myLockedPalaceId.value = myLockedPalaceId.value === id ? '' : id;
    if (myLockedPalaceId.value === id) {
      if (!availablePalaceIds.value.includes(id)) availablePalaceIds.value.push(id);
      opponentPalaceIds.value = opponentPalaceIds.value.filter((x) => x !== id);
    }
  } else {
    toggleBonusLock(id);
  }
}

function lockPiece(kind: DraftCategory, id: string) {
  if (kind === 'faction') {
    myLockedFactionId.value = id;
    opponentFactionIds.value = opponentFactionIds.value.filter((x) => x !== id);
  } else if (kind === 'terrain') {
    myLockedTerrainId.value = id;
    opponentTerrainIds.value = opponentTerrainIds.value.filter((x) => x !== id);
  } else if (kind === 'palace') {
    myLockedPalaceId.value = id;
    opponentPalaceIds.value = opponentPalaceIds.value.filter((x) => x !== id);
  } else {
    myLockedBonusCardId.value = id;
    if (!availableBonusCardIds.value.includes(id)) availableBonusCardIds.value.push(id);
    opponentBonusCardIds.value = opponentBonusCardIds.value.filter((x) => x !== id);
  }
}

function toggleOpponentPiece(kind: DraftCategory, id: string) {
  clearLockIfMatches(kind, id);
  if (kind === 'faction') {
    toggleInList(opponentFactionIds.value, id);
    if (opponentFactionIds.value.includes(id) && !availableFactionIds.value.includes(id)) {
      availableFactionIds.value.push(id);
    }
  } else if (kind === 'terrain') {
    toggleInList(opponentTerrainIds.value, id);
    if (opponentTerrainIds.value.includes(id) && !availableTerrainIds.value.includes(id)) {
      availableTerrainIds.value.push(id);
    }
  } else if (kind === 'palace') {
    toggleInList(opponentPalaceIds.value, id);
    if (opponentPalaceIds.value.includes(id) && !availablePalaceIds.value.includes(id)) {
      availablePalaceIds.value.push(id);
    }
  } else {
    toggleOpponentBonus(id);
  }
}

function markOpponentTook(kind: DraftCategory, id: string) {
  clearLockIfMatches(kind, id);
  if (kind === 'faction' && !opponentFactionIds.value.includes(id)) opponentFactionIds.value.push(id);
  if (kind === 'terrain' && !opponentTerrainIds.value.includes(id)) opponentTerrainIds.value.push(id);
  if (kind === 'palace' && !opponentPalaceIds.value.includes(id)) opponentPalaceIds.value.push(id);
  if (kind === 'bonusCard' && !opponentBonusCardIds.value.includes(id)) opponentBonusCardIds.value.push(id);
}

function lockRecommendedNextPick() {
  const rec = analysis.value?.nextPickRecommendation;
  if (!rec || rec.isComplete) return;
  if (rec.recommendedCategory && rec.recommendedId) {
    lockPiece(rec.recommendedCategory, rec.recommendedId);
  }
  if (rec.secondBackToBackPick) {
    lockPiece(rec.secondBackToBackPick.category, rec.secondBackToBackPick.id);
  }
}

function pickRandomSample<T>(items: T[], count: number): T[] {
  const copy = [...items];
  const out: T[] = [];
  while (out.length < count && copy.length > 0) {
    const idx = Math.floor(Math.random() * copy.length);
    out.push(copy.splice(idx, 1)[0]);
  }
  return out;
}

function randomizeTableSetup() {
  const cat = store.catalog;
  if (!cat) return;
  const n = playerCount.value;
  availableFactionIds.value = pickRandomSample(cat.factions.map((f) => f.id), Math.min(cat.factions.length, n + 1));
  availableTerrainIds.value = pickRandomSample(cat.terrains.map((t) => t.id), Math.min(cat.terrains.length, n + 1));
  availablePalaceIds.value = pickRandomSample(cat.palaces.map((p) => p.id), Math.min(cat.palaces.length, n + 1));
  opponentFactionIds.value = [];
  opponentTerrainIds.value = [];
  opponentPalaceIds.value = [];
  opponentBonusCardIds.value = [];
  myLockedFactionId.value = '';
  myLockedTerrainId.value = '';
  myLockedPalaceId.value = '';
  myLockedBonusCardId.value = '';
  const drawnRounds = pickRandomSample(cat.roundScorings.map((r) => r.id), 6);
  // Official rule: Spade scoring tile cannot be placed in Round 5 or Round 6
  for (const idx of [4, 5]) {
    if (drawnRounds[idx] === 'rs-spade-engineering') {
      const swapIdx = drawnRounds.findIndex((id, i) => i < 4 && id !== 'rs-spade-engineering');
      if (swapIdx !== -1) {
        const tmp = drawnRounds[swapIdx];
        drawnRounds[swapIdx] = drawnRounds[idx];
        drawnRounds[idx] = tmp;
      }
    }
  }
  roundScoringIds.value = drawnRounds;
  roundScienceIds.value = ['', '', '', '', '', ''];
  availableInnovationIds.value = pickRandomSample(cat.innovations.map((i) => i.id), 6);
  availableBookActionIds.value = pickRandomSample(cat.bookActions.map((b) => b.id), 3);
  availableBonusCardIds.value = pickRandomSample(cat.bonusCards.map((b) => b.id), Math.min(cat.bonusCards.length, n + 3));
  filterFactionId.value = '';
  filterTerrainId.value = '';
  filterPalaceId.value = '';
  showOnlyOpenOnTable.value = true;
}

function resetAll() {
  opponentFactionIds.value = [];
  opponentTerrainIds.value = [];
  opponentPalaceIds.value = [];
  opponentBonusCardIds.value = [];
  myLockedFactionId.value = '';
  myLockedTerrainId.value = '';
  myLockedPalaceId.value = '';
  myLockedBonusCardId.value = '';
  filterFactionId.value = '';
  filterTerrainId.value = '';
  filterPalaceId.value = '';
  showOnlyOpenOnTable.value = false;
}

function toggleBonusLock(id: string) {
  myLockedBonusCardId.value = myLockedBonusCardId.value === id ? '' : id;
  if (myLockedBonusCardId.value === id) {
    if (!availableBonusCardIds.value.includes(id)) availableBonusCardIds.value.push(id);
    opponentBonusCardIds.value = opponentBonusCardIds.value.filter((x) => x !== id);
  }
}

function toggleOpponentBonus(id: string) {
  if (myLockedBonusCardId.value === id) myLockedBonusCardId.value = '';
  toggleInList(opponentBonusCardIds.value, id);
  if (opponentBonusCardIds.value.includes(id) && !availableBonusCardIds.value.includes(id)) {
    availableBonusCardIds.value.push(id);
  }
}

function getRoundScoringInfo(id: string) {
  return store.catalog?.roundScorings.find((r) => r.id === id) ?? null;
}

function getBonusCardName(id: string): string {
  return store.catalog?.bonusCards.find((b) => b.id === id)?.namePt ?? id;
}

function addCandidate() {
  if (candidates.value.length >= 12) return;
  candidates.value.push({ id: `c-${Date.now()}`, factionId: 'omar', terrainId: 'plains', palaceId: 'palace-1', bonusCardId: 'rb-guild-power' });
}

function removeCandidate(idx: number) {
  if (candidates.value.length <= 1) return;
  candidates.value.splice(idx, 1);
}

const analysis = computed(() => {
  const cat = store.catalog;
  if (!cat) return null;
  return analyzeDraftSynergyLocal(cat, {
    autoGenerateFromPool: mode.value === 'pool',
    candidates: mode.value === 'manual' ? candidates.value : undefined,
    availableFactionIds: availableFactionIds.value,
    availableTerrainIds: availableTerrainIds.value,
    availablePalaceIds: availablePalaceIds.value,
    opponentFactionIds: opponentFactionIds.value,
    opponentTerrainIds: opponentTerrainIds.value,
    opponentPalaceIds: opponentPalaceIds.value,
    roundScoringIds: roundScoringIds.value.filter(Boolean),
    roundScienceIds: roundScienceIds.value,
    availableInnovationIds: availableInnovationIds.value,
    availableBookActionIds: availableBookActionIds.value,
    availableBonusCardIds: availableBonusCardIds.value,
    opponentBonusCardIds: opponentBonusCardIds.value,
    playerCount: playerCount.value,
    draftFormat: draftFormat.value,
    mySeat: mySeat.value,
    myLockedFactionId: myLockedFactionId.value || undefined,
    myLockedTerrainId: myLockedTerrainId.value || undefined,
    myLockedPalaceId: myLockedPalaceId.value || undefined,
    myLockedBonusCardId: myLockedBonusCardId.value || undefined,
    topN: 24,
  });
});

const myLockedCount = computed(
  () =>
    Number(Boolean(myLockedFactionId.value)) +
    Number(Boolean(myLockedTerrainId.value)) +
    Number(Boolean(myLockedPalaceId.value)) +
    Number(Boolean(myLockedBonusCardId.value))
);

const wavesGrouped = computed(() => {
  const order = analysis.value?.draftOrder ?? [];
  return ([1, 2, 3, 4] as const).map((wave) => ({
    wave,
    direction:
      draftFormat.value === 'reverse_snake'
        ? wave % 2 === 1
          ? 'N→1'
          : '1→N'
        : draftFormat.value === 'standard_snake'
          ? wave % 2 === 1
            ? '1→N'
            : 'N→1'
          : '1→N',
    slots: order.filter((s) => s.wave === wave),
  }));
});

const myNextSlotPickNumber = computed(() => {
  const mySlots = (analysis.value?.draftOrder ?? []).filter((s) => s.seat === mySeat.value);
  return mySlots[myLockedCount.value]?.pickNumber ?? null;
});

function isMySlotDone(pickNumber: number): boolean {
  const mySlots = (analysis.value?.draftOrder ?? []).filter((s) => s.seat === mySeat.value);
  const idx = mySlots.findIndex((s) => s.pickNumber === pickNumber);
  return idx !== -1 && idx < myLockedCount.value;
}

const visibleTerrains = computed(() => {
  const all = store.catalog?.terrains ?? [];
  if (!showOnlyOpenOnTable.value) return all;
  return all.filter((t) => availableTerrainIds.value.includes(t.id));
});

const visibleFactions = computed(() => {
  const all = store.catalog?.factions ?? [];
  if (!showOnlyOpenOnTable.value) return all;
  return all.filter((f) => availableFactionIds.value.includes(f.id));
});

const visiblePalaces = computed(() => {
  const all = store.catalog?.palaces ?? [];
  if (!showOnlyOpenOnTable.value) return all;
  return all.filter((p) => availablePalaceIds.value.includes(p.id));
});

const displayedCandidates = computed(() => {
  if (!analysis.value) return [];
  return analysis.value.rankedCandidates
    .filter((item) => !filterFactionId.value || item.candidate.factionId === filterFactionId.value)
    .filter((item) => !filterTerrainId.value || item.candidate.terrainId === filterTerrainId.value)
    .filter((item) => !filterPalaceId.value || item.candidate.palaceId === filterPalaceId.value)
    .slice(0, 6);
});

const topCandidate = computed(() => displayedCandidates.value[0] ?? null);
const altCandidates = computed(() => displayedCandidates.value.slice(1, 5));

const filteredFactions = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return (store.catalog?.factions ?? []).filter(
    (f) => !q || f.namePt.toLowerCase().includes(q) || f.nameEn.toLowerCase().includes(q) || f.abilitySummary.toLowerCase().includes(q)
  );
});
const filteredPalaces = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return (store.catalog?.palaces ?? []).filter(
    (p) => !q || p.namePt.toLowerCase().includes(q) || String(p.number).includes(q) || p.abilitySummary.toLowerCase().includes(q)
  );
});
const filteredInnovations = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return (store.catalog?.innovations ?? []).filter(
    (i) => !q || i.namePt.toLowerCase().includes(q) || i.nameEn.toLowerCase().includes(q) || i.ongoingEffect.toLowerCase().includes(q)
  );
});
const filteredBookActions = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return (store.catalog?.bookActions ?? []).filter(
    (b) => !q || b.namePt.toLowerCase().includes(q) || b.effectSummary.toLowerCase().includes(q)
  );
});
const filteredBonusCards = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return (store.catalog?.bonusCards ?? []).filter(
    (b) => !q || b.namePt.toLowerCase().includes(q) || b.description.toLowerCase().includes(q)
  );
});

const visibleBonusCards = computed(() => {
  const all = store.catalog?.bonusCards ?? [];
  if (!showOnlyOpenOnTable.value) return all;
  return all.filter((b) => availableBonusCardIds.value.includes(b.id));
});

async function startMatchFromCandidate(
  c: DraftCandidate,
  topInnovationIds: string[],
  recommendedBonusCardId?: string
) {
  await store.createMatch({
    title: `Mesa BGA — ${store.getFactionName(c.factionId)} (${store.getPalaceShort(c.palaceId)})`,
    mode: 'async',
    status: 'active',
    playerCount: playerCount.value,
    currentRound: 1,
    factionId: c.factionId,
    terrainId: c.terrainId,
    palaceId: c.palaceId,
    roundScoringIds: roundScoringIds.value.filter(Boolean),
    targetInnovationIds: topInnovationIds.slice(0, 3),
    generalNotes: `Draft Reverse Snake (Seat ${mySeat.value}/${playerCount.value}).`,
    liveState: {
      resources: {
        coins: 12,
        tools: 4,
        scholars: 1,
        books: 2,
        bowl1: 4,
        bowl2: 6,
        bowl3: 2,
        spadeCostTools: 3,
        innovationsOwnedCount: 0,
        homeTerrainId: c.terrainId,
      },
      boardState: {
        hasPalaceBuilt: false,
        workshopsOnBoard: 2,
        guildsOnBoard: 0,
        schoolsOnBoard: 0,
        hasAdjacentOpponent: true,
        cheapestOpenHexSpades: 1,
        canFoundCityWithBuild: false,
        contestedPowerAction: true,
        powerActionsAvailable: { spades2: true, spades1: true, tools2: true, coins7: true, bridge: true },
        passBonusVpEstimate: 2,
        scienceMajorityGap1: false,
        networkMajorityContested: false,
        roundBonusCardId: myLockedBonusCardId.value || recommendedBonusCardId || '',
        roundBonusActionUsed: false,
      },
      extraIncome: { coins: 0, tools: 0, scholars: 0, books: 0, power: 0 },
      selectedBonusCardId: myLockedBonusCardId.value || recommendedBonusCardId || '',
      lastUpdatedAt: new Date().toISOString(),
    },
  });
  store.activeTab = 'bestmove';
}
</script>

<template>
  <div class="grid" style="gap: 14px">
    <!-- ========== TOP BAR: REVERSE SNAKE TIMELINE ========== -->
    <div class="card">
      <div class="between" style="gap: 10px">
        <div>
          <h2 class="card-title" style="font-size: 17px">
            Draft BGA — Reverse Snake (Temporada Atual)
          </h2>
          <p class="muted" style="margin: 2px 0 0">
            Somente consultivo: 4 ondas na cobra reversa (<strong>N→1 · 1→N · N→1 · 1→N</strong>) cobrindo <strong>Raça, Cor, Palácio e Bônus da Rodada R1</strong>.
          </p>
        </div>

        <div class="row" style="gap: 6px">
          <div class="segmented">
            <button class="segmented-btn" :class="{ active: mode === 'pool' }" @click="mode = 'pool'">
              Pool da Mesa
            </button>
            <button class="segmented-btn" :class="{ active: mode === 'manual' }" @click="mode = 'manual'">
              Manual
            </button>
          </div>
          <button class="btn btn-sm" @click="randomizeTableSetup">🎲 Simular Mesa</button>
          <button class="btn btn-sm" @click="resetAll">↺ Resetar</button>
        </div>
      </div>

      <!-- Format + Seating Controls -->
      <div class="row" style="margin-top: 12px; gap: 10px; align-items: end">
        <div class="field" style="width: 118px">
          <label>Jogadores</label>
          <select v-model.number="playerCount" class="select" @change="ensureSeatBounds">
            <option :value="2">2J</option>
            <option :value="3">3J</option>
            <option :value="4">4J</option>
            <option :value="5">5J</option>
          </select>
        </div>

        <div class="field" style="width: 210px">
          <label>Sua Ordem de Turno (R1)</label>
          <select v-model.number="mySeat" class="select">
            <option v-for="s in playerCount" :key="s" :value="s">
              Seat {{ s }}º {{ s === playerCount ? '(1º pick geral)' : s === 1 ? '(cotovelo 1→2)' : '' }}
            </option>
          </select>
        </div>

        <div class="field" style="width: 200px">
          <label>Formato do Draft</label>
          <select v-model="draftFormat" class="select">
            <option value="reverse_snake">Reverse Snake (BGA ★)</option>
            <option value="standard_snake">Snake Padrão</option>
            <option value="linear">Linear</option>
          </select>
        </div>

        <div v-if="analysis" class="muted" style="padding-bottom: 8px; margin-left: auto">
          <strong>{{ analysis.totalCombinationsEvaluated }}</strong> combos avaliados · {{ analysis.poolSummary }}
        </div>
      </div>

      <!-- Visual Reverse Snake Ribbon -->
      <div class="snake-ribbon">
        <div v-for="wg in wavesGrouped" :key="wg.wave" class="snake-wave">
          <span class="snake-wave-label">Onda {{ wg.wave }} ({{ wg.direction }})</span>
          <span
            v-for="slot in wg.slots"
            :key="slot.pickNumber"
            class="snake-step"
            :class="{
              'is-me': slot.seat === mySeat,
              'is-elbow': slot.isBackToBack,
              'is-done': slot.seat === mySeat && isMySlotDone(slot.pickNumber),
              'is-current': slot.pickNumber === myNextSlotPickNumber,
            }"
            :title="`Pick #${slot.pickNumber} — Seat ${slot.seat}${slot.isBackToBack ? ' (escolha dupla seguida!)' : ''}`"
          >
            {{ slot.seat === mySeat ? `EU` : `S${slot.seat}` }}
          </span>
        </div>
        <span class="muted" style="font-size: 10px">
          Barra roxa = escolhas seguidas (elbow) · Destaque amarelo = seu próximo pick
        </span>
      </div>
    </div>

    <!-- ========== 2-COLUMN STICKY WORKSPACE ========== -->
    <div class="draft-workspace">
      <!-- LEFT COLUMN: TABLE POOL & SETTINGS -->
      <div class="grid" style="gap: 12px">
        <!-- Pool da Mesa (Raças, Cores, Palácios) -->
        <div v-if="mode === 'pool'" class="card">
          <div class="between" style="margin-bottom: 10px">
            <div>
              <h3 class="card-title">Peças da Mesa</h3>
              <span class="muted" style="font-size: 11px">
                Clique na peça = na mesa · <strong>Eu</strong> = seu pick · <strong>✕</strong> = rival pegou
              </span>
            </div>
            <label class="badge" style="cursor: pointer">
              <input v-model="showOnlyOpenOnTable" type="checkbox" style="margin: 0 4px 0 0" />
              Mostrar só abertas
            </label>
          </div>

          <!-- Colors / Terrains -->
          <div style="margin-bottom: 12px">
            <div class="between" style="margin-bottom: 6px">
              <span class="section-label">Cores / Terrenos ({{ availableTerrainIds.length }})</span>
              <span class="muted" style="font-size: 10px">{{ opponentTerrainIds.length }} pego(s) por rivais</span>
            </div>
            <div class="wheel-grid">
              <div
                v-for="t in visibleTerrains"
                :key="t.id"
                class="pick-chip"
                :class="{
                  'on-table': availableTerrainIds.includes(t.id) && !opponentTerrainIds.includes(t.id) && myLockedTerrainId !== t.id,
                  'locked-me': myLockedTerrainId === t.id,
                  'taken-rival': opponentTerrainIds.includes(t.id),
                }"
              >
                <button class="pick-chip-main" @click="toggleInList(availableTerrainIds, t.id)">
                  <span class="terrain-dot" :style="{ backgroundColor: t.hexColor }"></span>
                  {{ t.namePt }}
                </button>
                <button
                  class="pick-chip-act"
                  :class="{ 'me-active': myLockedTerrainId === t.id }"
                  title="Travar como minha cor"
                  @click="toggleMyLock('terrain', t.id)"
                >
                  Eu
                </button>
                <button
                  class="pick-chip-act"
                  :class="{ 'rival-active': opponentTerrainIds.includes(t.id) }"
                  title="Oponente já pegou"
                  @click="toggleOpponentPiece('terrain', t.id)"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>

          <!-- Factions / Races -->
          <div style="margin-bottom: 12px">
            <div class="between" style="margin-bottom: 6px">
              <span class="section-label">Raças / Facções ({{ availableFactionIds.length }})</span>
              <span class="muted" style="font-size: 10px">{{ opponentFactionIds.length }} pega(s) por rivais</span>
            </div>
            <div class="row" style="gap: 6px">
              <div
                v-for="f in visibleFactions"
                :key="f.id"
                class="pick-chip"
                :class="{
                  'on-table': availableFactionIds.includes(f.id) && !opponentFactionIds.includes(f.id) && myLockedFactionId !== f.id,
                  'locked-me': myLockedFactionId === f.id,
                  'taken-rival': opponentFactionIds.includes(f.id),
                }"
              >
                <button
                  class="pick-chip-main"
                  :title="`${f.nameEn}: ${f.abilitySummary}`"
                  @click="toggleInList(availableFactionIds, f.id)"
                >
                  {{ f.namePt }}
                </button>
                <button
                  class="pick-chip-act"
                  :class="{ 'me-active': myLockedFactionId === f.id }"
                  title="Travar como minha raça"
                  @click="toggleMyLock('faction', f.id)"
                >
                  Eu
                </button>
                <button
                  class="pick-chip-act"
                  :class="{ 'rival-active': opponentFactionIds.includes(f.id) }"
                  title="Oponente já pegou"
                  @click="toggleOpponentPiece('faction', f.id)"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>

          <!-- Palaces -->
          <div style="margin-bottom: 12px">
            <div class="between" style="margin-bottom: 6px">
              <span class="section-label">Palácios #1–#17 ({{ availablePalaceIds.length }})</span>
              <span class="muted" style="font-size: 10px">{{ opponentPalaceIds.length }} pego(s) por rivais</span>
            </div>
            <div class="row" style="gap: 5px">
              <div
                v-for="p in visiblePalaces"
                :key="p.id"
                class="pick-chip"
                :class="{
                  'on-table': availablePalaceIds.includes(p.id) && !opponentPalaceIds.includes(p.id) && myLockedPalaceId !== p.id,
                  'locked-me': myLockedPalaceId === p.id,
                  'taken-rival': opponentPalaceIds.includes(p.id),
                }"
              >
                <button
                  class="pick-chip-main"
                  :title="`${p.namePt}: ${p.abilitySummary}`"
                  @click="toggleInList(availablePalaceIds, p.id)"
                >
                  #{{ p.number }}
                </button>
                <button
                  class="pick-chip-act"
                  :class="{ 'me-active': myLockedPalaceId === p.id }"
                  title="Travar como meu palácio"
                  @click="toggleMyLock('palace', p.id)"
                >
                  Eu
                </button>
                <button
                  class="pick-chip-act"
                  :class="{ 'rival-active': opponentPalaceIds.includes(p.id) }"
                  title="Oponente já pegou"
                  @click="toggleOpponentPiece('palace', p.id)"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>

          <!-- Round Bonuses (10 official BGA tiles) -->
          <div>
            <div class="between" style="margin-bottom: 6px">
              <span class="section-label">Bônus da Rodada R1 ({{ availableBonusCardIds.length }} abertos)</span>
              <span class="muted" style="font-size: 10px">{{ opponentBonusCardIds.length }} pego(s) por rivais</span>
            </div>
            <div class="row" style="gap: 5px">
              <div
                v-for="bc in visibleBonusCards"
                :key="'pool-' + bc.id"
                class="pick-chip"
                :class="{
                  'on-table': availableBonusCardIds.includes(bc.id) && !opponentBonusCardIds.includes(bc.id) && myLockedBonusCardId !== bc.id,
                  'locked-me': myLockedBonusCardId === bc.id,
                  'taken-rival': opponentBonusCardIds.includes(bc.id),
                }"
              >
                <button
                  class="pick-chip-main"
                  :title="bc.description"
                  @click="toggleInList(availableBonusCardIds, bc.id)"
                >
                  {{ bc.namePt }}
                </button>
                <button
                  class="pick-chip-act"
                  :class="{ 'me-active': myLockedBonusCardId === bc.id }"
                  title="Travar como meu Bônus da Rodada R1"
                  @click="toggleBonusLock(bc.id)"
                >
                  Eu
                </button>
                <button
                  class="pick-chip-act"
                  :class="{ 'rival-active': opponentBonusCardIds.includes(bc.id) }"
                  title="Rival já pegou"
                  @click="toggleOpponentBonus(bc.id)"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Manual combos mode -->
        <div v-else class="card">
          <div class="card-header">
            <h3 class="card-title">Candidatos Manuais</h3>
            <button class="btn btn-sm" @click="addCandidate">+ Candidato</button>
          </div>
          <div class="grid" style="gap: 10px">
            <div v-for="(cand, idx) in candidates" :key="cand.id ?? idx" class="list-item" style="cursor: default">
              <div class="grid grid-4" style="align-items: end; gap: 6px">
                <div class="field">
                  <label>Raça</label>
                  <select v-model="cand.factionId" class="select">
                    <option v-for="f in store.catalog?.factions" :key="f.id" :value="f.id">{{ f.namePt }}</option>
                  </select>
                </div>
                <div class="field">
                  <label>Cor</label>
                  <select v-model="cand.terrainId" class="select">
                    <option v-for="t in store.catalog?.terrains" :key="t.id" :value="t.id">{{ t.namePt }}</option>
                  </select>
                </div>
                <div class="field">
                  <label>Palácio</label>
                  <select v-model="cand.palaceId" class="select">
                    <option v-for="p in store.catalog?.palaces" :key="p.id" :value="p.id">#{{ p.number }}</option>
                  </select>
                </div>
                <button class="btn btn-danger btn-sm" :disabled="candidates.length <= 1" @click="removeCandidate(idx)">
                  Remover
                </button>
              </div>
              <div class="field" style="margin-top: 6px">
                <label>Bônus da Rodada R1</label>
                <select v-model="cand.bonusCardId" class="select">
                  <option value="">Automático (melhor do pool)</option>
                  <option v-for="bc in store.catalog?.bonusCards" :key="'mc-' + bc.id" :value="bc.id">{{ bc.namePt }}</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <!-- Tabbed Table Settings (zero vertical bloat) -->
        <div class="card">
          <div class="between" style="margin-bottom: 12px">
            <h3 class="card-title">Regras & Display da Mesa</h3>
            <div class="segmented">
              <button class="segmented-btn" :class="{ active: setupSubTab === 'rounds' }" @click="setupSubTab = 'rounds'">
                Rodadas (6)
              </button>
              <button class="segmented-btn" :class="{ active: setupSubTab === 'innovations' }" @click="setupSubTab = 'innovations'">
                Inovações ({{ availableInnovationIds.length }})
              </button>
              <button class="segmented-btn" :class="{ active: setupSubTab === 'books' }" @click="setupSubTab = 'books'">
                Livros ({{ availableBookActionIds.length }})
              </button>
              <button class="segmented-btn" :class="{ active: setupSubTab === 'bonus' }" @click="setupSubTab = 'bonus'">
                Bônus ({{ availableBonusCardIds.length }})
              </button>
            </div>
          </div>

          <div v-if="setupSubTab === 'rounds'" class="grid grid-3" style="gap: 8px">
            <div v-for="r in 6" :key="r" class="field" style="gap: 4px">
              <label>Rodada {{ r }}</label>
              <select v-model="roundScoringIds[r - 1]" class="select">
                <option value="">Pontuação: —</option>
                <option v-for="rs in store.catalog?.roundScorings" :key="rs.id" :value="rs.id">
                  {{ rs.namePt }}
                </option>
              </select>
              <div v-if="r === 6" class="badge" style="font-size: 10px; justify-content: flex-start">
                R6: sem Fase III (Pontuação Final)
              </div>
              <div v-else-if="getRoundScoringInfo(roundScoringIds[r - 1])" class="badge badge-blue" style="font-size: 10px; justify-content: flex-start">
                Fase III: {{ getRoundScoringInfo(roundScoringIds[r - 1])?.phaseThreeBonusPt }}
              </div>
              <div
                v-if="roundScoringIds[r - 1] === 'rs-spade-engineering' && (r === 5 || r === 6)"
                class="badge badge-red"
                style="font-size: 10px; justify-content: flex-start"
              >
                ⚠ Regra oficial: Pás não sai em R5/R6
              </div>
              <select v-if="r < 6" v-model="roundScienceIds[r - 1]" class="select" style="font-size: 11px">
                <option value="">Ciência (auto da peça)</option>
                <option v-for="sci in store.catalog?.sciences" :key="sci.id" :value="sci.id">
                  Forçar: {{ sci.namePt }}
                </option>
              </select>
            </div>
          </div>

          <div v-else-if="setupSubTab === 'innovations'" class="row" style="gap: 6px">
            <button
              v-for="inn in store.catalog?.innovations"
              :key="inn.id"
              class="btn btn-sm"
              :class="availableInnovationIds.includes(inn.id) ? 'btn-primary' : ''"
              @click="toggleInList(availableInnovationIds, inn.id)"
            >
              {{ inn.namePt }}
            </button>
          </div>

          <div v-else-if="setupSubTab === 'books'" class="grid grid-2" style="gap: 6px">
            <button
              v-for="ba in store.catalog?.bookActions"
              :key="ba.id"
              class="btn btn-sm"
              style="justify-content: flex-start"
              :class="availableBookActionIds.includes(ba.id) ? 'btn-power' : ''"
              @click="toggleInList(availableBookActionIds, ba.id)"
            >
              {{ ba.namePt }}
            </button>
          </div>

          <div v-else class="row" style="gap: 6px">
            <button
              v-for="bc in store.catalog?.bonusCards"
              :key="bc.id"
              class="btn btn-sm"
              :class="availableBonusCardIds.includes(bc.id) ? 'btn-success' : ''"
              @click="toggleInList(availableBonusCardIds, bc.id)"
            >
              {{ bc.namePt }}
            </button>
          </div>
        </div>
      </div>

      <!-- RIGHT COLUMN (STICKY): LIVE DECISION ENGINE -->
      <aside v-if="analysis" class="sticky-col">
        <!-- My Locked Draft Slots (4 official picks incl. Bônus da Rodada R1) -->
        <div class="card">
          <div class="between" style="margin-bottom: 8px">
            <span class="section-label">Seu Tabuleiro no Draft ({{ myLockedCount }}/4)</span>
            <span class="badge badge-purple">Seat {{ mySeat }}º · {{ draftFormat === 'reverse_snake' ? 'Reverse Snake (4 ondas)' : draftFormat === 'standard_snake' ? 'Snake' : 'Linear' }}</span>
          </div>
          <div class="my-slots">
            <div class="my-slot" :class="{ filled: Boolean(myLockedFactionId) }">
              <div class="muted" style="font-size: 10px">Raça</div>
              <div class="between" style="margin-top: 2px; flex-wrap: nowrap">
                <strong>{{ myLockedFactionId ? store.getFactionName(myLockedFactionId) : '—' }}</strong>
                <button v-if="myLockedFactionId" class="btn btn-sm" style="padding: 1px 5px" @click="myLockedFactionId = ''">✕</button>
              </div>
            </div>
            <div class="my-slot" :class="{ filled: Boolean(myLockedTerrainId) }">
              <div class="muted" style="font-size: 10px">Cor</div>
              <div class="between" style="margin-top: 2px; flex-wrap: nowrap">
                <strong class="row" style="gap: 4px; flex-wrap: nowrap">
                  <span
                    v-if="myLockedTerrainId"
                    class="terrain-dot"
                    :style="{ backgroundColor: store.getTerrain(myLockedTerrainId)?.hexColor ?? '#64748b' }"
                  ></span>
                  {{ myLockedTerrainId ? store.getTerrain(myLockedTerrainId)?.namePt : '—' }}
                </strong>
                <button v-if="myLockedTerrainId" class="btn btn-sm" style="padding: 1px 5px" @click="myLockedTerrainId = ''">✕</button>
              </div>
            </div>
            <div class="my-slot" :class="{ filled: Boolean(myLockedPalaceId) }">
              <div class="muted" style="font-size: 10px">Palácio</div>
              <div class="between" style="margin-top: 2px; flex-wrap: nowrap">
                <strong>{{ myLockedPalaceId ? store.getPalaceShort(myLockedPalaceId) : '—' }}</strong>
                <button v-if="myLockedPalaceId" class="btn btn-sm" style="padding: 1px 5px" @click="myLockedPalaceId = ''">✕</button>
              </div>
            </div>
            <div class="my-slot" :class="{ filled: Boolean(myLockedBonusCardId) }">
              <div class="muted" style="font-size: 10px">Bônus da Rodada R1</div>
              <div class="between" style="margin-top: 2px; flex-wrap: nowrap">
                <strong style="font-size: 11px">{{ myLockedBonusCardId ? getBonusCardName(myLockedBonusCardId) : '—' }}</strong>
                <button v-if="myLockedBonusCardId" class="btn btn-sm" style="padding: 1px 5px" @click="myLockedBonusCardId = ''">✕</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Next Pick Recommendation (VOR) -->
        <div v-if="mode === 'pool'" class="card hero-card-power">
          <div class="between" style="margin-bottom: 6px">
            <span class="badge badge-purple">🎯 PRÓXIMO PICK RECOMENDADO</span>
            <span v-if="!analysis.nextPickRecommendation.isComplete" class="badge" :class="analysis.nextPickRecommendation.isBackToBackTurn ? 'badge-green' : 'badge-amber'">
              {{ analysis.nextPickRecommendation.isBackToBackTurn ? 'Escolha dupla!' : `${analysis.nextPickRecommendation.opponentPicksUntilNextTurn} rival(is) até voltar` }}
            </span>
          </div>

          <h3 style="margin: 0 0 4px; font-size: 17px; color: #f3e8ff">
            {{ analysis.nextPickRecommendation.headline }}
          </h3>
          <p class="muted" style="margin: 0 0 10px; color: #e2e8f0; font-size: 12px">
            {{ analysis.nextPickRecommendation.explanation }}
          </p>

          <div v-if="analysis.nextPickRecommendation.categoryVorBreakdown.length" class="grid" style="gap: 6px; margin-bottom: 10px">
            <div v-for="vor in analysis.nextPickRecommendation.categoryVorBreakdown" :key="vor.category" class="score-bar-row">
              <span>{{ vor.categoryLabel.split('/')[0].trim() }}: <strong>{{ vor.recommendedName }}</strong></span>
              <div class="score-bar">
                <div
                  class="score-bar-fill vor-fill"
                  :style="{ width: `${Math.min(100, Math.max(8, vor.valueOverReplacement * 5))}%` }"
                ></div>
              </div>
              <span class="num-mono" style="text-align: right; color: #fde68a; font-weight: 700">−{{ vor.valueOverReplacement }}</span>
            </div>
          </div>

          <button
            v-if="!analysis.nextPickRecommendation.isComplete && analysis.nextPickRecommendation.recommendedId"
            class="btn btn-power"
            style="width: 100%"
            @click="lockRecommendedNextPick"
          >
            ✓ Travei {{ analysis.nextPickRecommendation.secondBackToBackPick ? 'as 2 peças' : analysis.nextPickRecommendation.recommendedName }} no BGA
          </button>
        </div>

        <!-- #1 Best Combo Card -->
        <div v-if="topCandidate" class="card hero-card">
          <div class="between" style="margin-bottom: 6px">
            <span class="badge badge-amber">★ #1 MELHOR COMBO</span>
            <div class="row" style="gap: 5px">
              <span class="badge badge-green" style="font-size: 13px">{{ topCandidate.synergyScore }}/100</span>
              <span v-if="topCandidate.marginOverNext > 0" class="badge badge-blue">+{{ topCandidate.marginOverNext }}</span>
            </div>
          </div>

          <h3 style="margin: 0 0 6px; font-size: 16px; color: #fef3c7">
            {{ topCandidate.factionName }} + {{ topCandidate.terrainName }} + {{ store.getPalaceShort(topCandidate.candidate.palaceId) }}
          </h3>

          <p style="margin: 0 0 10px; font-size: 12px">{{ topCandidate.whyBestChoice }}</p>

          <!-- 6 Pillar Visual Bars (sum = 100) -->
          <div class="grid" style="gap: 5px; margin-bottom: 10px">
            <div class="score-bar-row">
              <span>Raça + Palácio</span>
              <div class="score-bar"><div class="score-bar-fill" :style="{ width: `${(topCandidate.scoreBreakdown.factionPalace / 28) * 100}%` }"></div></div>
              <span class="num-mono" style="text-align: right">{{ topCandidate.scoreBreakdown.factionPalace }}/28</span>
            </div>
            <div class="score-bar-row">
              <span>Rodadas + Ciência</span>
              <div class="score-bar"><div class="score-bar-fill" :style="{ width: `${(topCandidate.scoreBreakdown.roundTiming / 24) * 100}%` }"></div></div>
              <span class="num-mono" style="text-align: right">{{ topCandidate.scoreBreakdown.roundTiming }}/24</span>
            </div>
            <div class="score-bar-row">
              <span>Inovações</span>
              <div class="score-bar"><div class="score-bar-fill" :style="{ width: `${(topCandidate.scoreBreakdown.innovations / 14) * 100}%` }"></div></div>
              <span class="num-mono" style="text-align: right">{{ topCandidate.scoreBreakdown.innovations }}/14</span>
            </div>
            <div class="score-bar-row">
              <span>Bônus da Rodada</span>
              <div class="score-bar"><div class="score-bar-fill vor-fill" :style="{ width: `${(topCandidate.scoreBreakdown.roundBonus / 12) * 100}%` }"></div></div>
              <span class="num-mono" style="text-align: right">{{ topCandidate.scoreBreakdown.roundBonus }}/12</span>
            </div>
            <div class="score-bar-row">
              <span>Ações de Livro</span>
              <div class="score-bar"><div class="score-bar-fill" :style="{ width: `${(topCandidate.scoreBreakdown.tableExtras / 8) * 100}%` }"></div></div>
              <span class="num-mono" style="text-align: right">{{ topCandidate.scoreBreakdown.tableExtras }}/8</span>
            </div>
            <div class="score-bar-row">
              <span>Roda de Terrenos</span>
              <div class="score-bar"><div class="score-bar-fill" :style="{ width: `${(topCandidate.scoreBreakdown.mapSafety / 14) * 100}%` }"></div></div>
              <span class="num-mono" style="text-align: right">{{ topCandidate.scoreBreakdown.mapSafety }}/14</span>
            </div>
          </div>

          <div class="muted" style="font-size: 11px; margin-bottom: 6px">
            <strong>Roda:</strong> {{ topCandidate.mapContentionAlert }}
          </div>
          <div v-if="topCandidate.recommendedBonusCard" class="banner banner-success" style="padding: 7px 10px; font-size: 11px; margin-bottom: 8px">
            <strong>Bônus da Rodada R1:</strong> {{ topCandidate.recommendedBonusCard.namePt }}
            <div class="muted" style="font-size: 10.5px; margin-top: 2px; color: #dcfce7">{{ topCandidate.recommendedBonusCard.reason }}</div>
          </div>
          <div class="row" style="gap: 4px; margin-bottom: 10px">
            <span v-for="inn in topCandidate.topInnovations" :key="inn.id" class="badge badge-purple">
              {{ inn.namePt }}
            </span>
          </div>

          <button
            class="btn btn-primary"
            style="width: 100%"
            @click="
              startMatchFromCandidate(
                topCandidate.candidate,
                topCandidate.topInnovations.map((i) => i.id),
                topCandidate.recommendedBonusCard?.id
              )
            "
          >
            ✓ Iniciar Partida com este Setup
          </button>
        </div>

        <!-- Compact Alternatives + Filters -->
        <div class="card">
          <div class="between" style="margin-bottom: 8px">
            <span class="section-label">Alternativas (#2–#5)</span>
            <div class="row" style="gap: 4px">
              <select v-model="filterFactionId" class="select" style="width: 96px; padding: 3px 5px; font-size: 11px">
                <option value="">Raça...</option>
                <option v-for="f in store.catalog?.factions" :key="f.id" :value="f.id">{{ f.namePt }}</option>
              </select>
              <select v-model="filterTerrainId" class="select" style="width: 88px; padding: 3px 5px; font-size: 11px">
                <option value="">Cor...</option>
                <option v-for="t in store.catalog?.terrains" :key="t.id" :value="t.id">{{ t.namePt }}</option>
              </select>
              <select v-model="filterPalaceId" class="select" style="width: 72px; padding: 3px 5px; font-size: 11px">
                <option value="">Pal...</option>
                <option v-for="p in store.catalog?.palaces" :key="p.id" :value="p.id">#{{ p.number }}</option>
              </select>
            </div>
          </div>

          <div v-if="altCandidates.length === 0" class="muted" style="font-size: 11px">
            Nenhuma alternativa extra com os filtros atuais.
          </div>

          <div v-else class="grid" style="gap: 6px">
            <div
              v-for="(alt, idx) in altCandidates"
              :key="`${alt.candidate.factionId}|${alt.candidate.terrainId}|${alt.candidate.palaceId}`"
              class="list-item"
              style="padding: 8px 10px; cursor: default"
            >
              <div class="between" style="gap: 6px">
                <span style="font-size: 12px">
                  <strong>#{{ idx + 2 }}</strong> {{ alt.factionName }} + {{ alt.terrainName }} + {{ store.getPalaceShort(alt.candidate.palaceId) }}
                </span>
                <div class="row" style="gap: 4px">
                  <span class="badge">{{ alt.synergyScore }}</span>
                  <span class="badge badge-red">{{ alt.marginOverNext }}</span>
                </div>
              </div>
              <div v-if="alt.recommendedBonusCard" class="muted" style="font-size: 10.5px; margin-top: 4px">
                Bônus R1: <strong style="color: #bbf7d0">{{ alt.recommendedBonusCard.namePt }}</strong>
              </div>
              <div v-if="mode === 'pool'" class="row" style="margin-top: 5px; gap: 4px">
                <button class="btn btn-sm" style="padding: 2px 6px; font-size: 10px" @click="markOpponentTook('faction', alt.candidate.factionId)">
                  ✕ {{ alt.factionName }}
                </button>
                <button class="btn btn-sm" style="padding: 2px 6px; font-size: 10px" @click="markOpponentTook('terrain', alt.candidate.terrainId)">
                  ✕ {{ alt.terrainName }}
                </button>
                <button class="btn btn-sm" style="padding: 2px 6px; font-size: 10px" @click="markOpponentTook('palace', alt.candidate.palaceId)">
                  ✕ {{ store.getPalaceShort(alt.candidate.palaceId) }}
                </button>
                <button
                  v-if="alt.recommendedBonusCard"
                  class="btn btn-sm"
                  style="padding: 2px 6px; font-size: 10px"
                  @click="markOpponentTook('bonusCard', alt.recommendedBonusCard.id)"
                >
                  ✕ Bônus
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <!-- ========== COLLAPSIBLE QUICK CATALOG ========== -->
    <div class="card">
      <div class="between">
        <button class="btn btn-sm" @click="showCatalog = !showCatalog">
          {{ showCatalog ? '▼ Ocultar Catálogo Rápido' : '▶ 📚 Abrir Catálogo Rápido (12 Raças · 17 Palácios · 18 Inovações · 10 Bônus · 6 Livros)' }}
        </button>
        <input
          v-if="showCatalog"
          v-model="searchQuery"
          class="input"
          style="max-width: 260px"
          placeholder="Buscar por nome (PT/EN) ou efeito..."
        />
      </div>

      <template v-if="showCatalog">
        <div class="segmented" style="margin: 12px 0">
          <button class="segmented-btn" :class="{ active: catalogFilter === 'factions' }" @click="catalogFilter = 'factions'">12 Raças</button>
          <button class="segmented-btn" :class="{ active: catalogFilter === 'palaces' }" @click="catalogFilter = 'palaces'">17 Palácios</button>
          <button class="segmented-btn" :class="{ active: catalogFilter === 'innovations' }" @click="catalogFilter = 'innovations'">18 Inovações</button>
          <button class="segmented-btn" :class="{ active: catalogFilter === 'books' }" @click="catalogFilter = 'books'">6 Ações de Livro</button>
          <button class="segmented-btn" :class="{ active: catalogFilter === 'bonus' }" @click="catalogFilter = 'bonus'">10 Bônus da Rodada</button>
        </div>

        <div v-if="catalogFilter === 'factions'" class="grid grid-3">
          <div v-for="f in filteredFactions" :key="f.id" class="list-item" style="cursor: default">
            <div class="between">
              <strong>{{ f.namePt }} <span class="muted">({{ f.nameEn }})</span></strong>
              <span class="badge">{{ f.complexity }}</span>
            </div>
            <p class="muted" style="margin: 6px 0 4px">{{ f.setupSummary }}</p>
            <p style="margin: 0; font-size: 12px">{{ f.abilitySummary }}</p>
          </div>
        </div>
        <div v-else-if="catalogFilter === 'palaces'" class="grid grid-3">
          <div v-for="p in filteredPalaces" :key="p.id" class="list-item" style="cursor: default">
            <div class="between">
              <strong>{{ p.namePt }}</strong>
              <span class="badge badge-amber">{{ p.timing === 'early' ? 'Início' : p.timing === 'mid' ? 'Meio' : 'Final' }}</span>
            </div>
            <p class="muted" style="margin: 6px 0 4px">Renda: {{ p.incomeSummary }}</p>
            <p style="margin: 0; font-size: 12px">{{ p.abilitySummary }}</p>
          </div>
        </div>
        <div v-else-if="catalogFilter === 'innovations'" class="grid grid-3">
          <div v-for="i in filteredInnovations" :key="i.id" class="list-item" style="cursor: default">
            <div class="between">
              <strong>{{ i.namePt }}</strong>
              <span class="badge badge-purple">{{ i.category === 'neutral_building' ? 'Edifício' : i.category === 'special_ability' ? 'Ação' : 'Passiva' }}</span>
            </div>
            <p class="muted" style="margin: 6px 0 4px">{{ i.immediateBonus }}</p>
            <p style="margin: 0; font-size: 12px">{{ i.ongoingEffect }}</p>
          </div>
        </div>
        <div v-else-if="catalogFilter === 'books'" class="grid grid-3">
          <div v-for="b in filteredBookActions" :key="b.id" class="list-item" style="cursor: default">
            <div class="between">
              <strong>{{ b.namePt }}</strong>
              <span class="badge badge-power">{{ b.bookCost }} Livro(s)</span>
            </div>
            <p style="margin: 6px 0 0; font-size: 12px">{{ b.effectSummary }}</p>
          </div>
        </div>
        <div v-else class="grid grid-3">
          <div v-for="bc in filteredBonusCards" :key="bc.id" class="list-item" style="cursor: default">
            <div class="between">
              <strong>{{ bc.namePt }}</strong>
              <span class="badge badge-green">{{ bc.hasSpecialAction ? 'Ação' : 'Renda/Passiva' }}</span>
            </div>
            <p class="muted" style="margin: 6px 0 2px">Renda: {{ bc.incomeSummary }}</p>
            <p style="margin: 0; font-size: 12px">{{ bc.actionSummary || bc.passiveSummary || bc.description }}</p>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
