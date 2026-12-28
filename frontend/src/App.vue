<script setup lang="ts">
import { computed, onMounted } from 'vue';
import ActiveMatchesTab from './components/ActiveMatchesTab.vue';
import BestMoveTab from './components/BestMoveTab.vue';
import DraftAssistantTab from './components/DraftAssistantTab.vue';
import EndgameProjectionTab from './components/EndgameProjectionTab.vue';
import MatchDiaryStatsTab from './components/MatchDiaryStatsTab.vue';
import RoundSimulatorTab from './components/RoundSimulatorTab.vue';
import { useCompanionStore, type ActiveTab } from './stores/companionStore';

const store = useCompanionStore();

onMounted(() => {
  store.bootstrap();
});

const tabs: Array<{ id: ActiveTab; icon: string; label: string }> = [
  { id: 'bestmove', icon: '⚡', label: 'Melhor Jogada' },
  { id: 'matches', icon: '♟', label: 'Partidas' },
  { id: 'simulator', icon: '⚙', label: 'Simulador & Poder' },
  { id: 'draft', icon: '◈', label: 'Draft & Catálogo' },
  { id: 'endgame', icon: '★', label: 'Projeção Final' },
  { id: 'stats', icon: '◩', label: 'Diário & Stats' },
];

const selectedTerrain = computed(() =>
  store.selectedMatch ? store.getTerrain(store.selectedMatch.terrainId) : null
);

const bgaTableUrl = computed(() => {
  const raw = store.selectedMatch?.bgaTableId?.trim();
  if (!raw) return null;
  if (raw.startsWith('http')) return raw;
  return `https://boardgamearena.com/table?table=${encodeURIComponent(raw)}`;
});
</script>

<template>
  <div class="app-shell" :class="{ 'hud-mode': store.compactHudMode }">
    <header class="top-header">
      <div class="brand">
        <div class="brand-mark">EI</div>
        <div v-if="!store.compactHudMode">
          <h1>Era da Inovação — BGA Companion</h1>
          <p>Apenas consultivo — você faz as jogadas no BGA com total segurança e agilidade</p>
        </div>
        <div v-else>
          <h1 class="brand-title-hud">Era da Inovação HUD</h1>
          <p class="brand-sub-hud">Somente consultivo</p>
        </div>
      </div>

      <div class="row" style="gap: 6px">
        <select
          v-if="store.activeMatches.length > 1"
          class="select header-select"
          :value="store.selectedMatch?.id ?? ''"
          @change="store.selectedMatchId = ($event.target as HTMLSelectElement).value"
        >
          <option v-for="m in store.activeMatches" :key="m.id" :value="m.id">
            R{{ m.currentRound }} · {{ m.title }}
          </option>
        </select>

        <div v-if="store.selectedMatch && !store.compactHudMode" class="active-pill">
          <span
            class="terrain-dot"
            :style="{ backgroundColor: selectedTerrain?.hexColor ?? '#64748b' }"
          ></span>
          <strong>{{ store.getFactionName(store.selectedMatch.factionId) }}</strong>
          <span class="muted">· {{ store.getPalaceShort(store.selectedMatch.palaceId) }}</span>
          <span class="badge" :class="store.selectedMatch.mode === 'async' ? 'badge-blue' : 'badge-amber'">
            {{ store.selectedMatch.mode === 'async' ? 'Assíncrono' : 'Tempo Real' }}
          </span>
          <span class="badge badge-purple">R{{ store.selectedMatch.currentRound }}/6</span>
        </div>

        <a
          v-if="bgaTableUrl"
          :href="bgaTableUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="btn btn-sm"
        >
          BGA ↗
        </a>
        <button class="btn btn-sm" :class="store.compactHudMode ? 'btn-primary' : ''" @click="store.toggleCompactHud()">
          {{ store.compactHudMode ? '⊞ Completo' : '◫ HUD Compacto' }}
        </button>
      </div>
    </header>

    <div v-if="store.error" class="banner banner-danger" style="margin-bottom: 14px">
      <strong>Erro de conexão:</strong> {{ store.error }}
      <button class="btn btn-sm" style="margin-left: 10px" @click="store.bootstrap()">Tentar novamente</button>
    </div>

    <nav v-if="!store.compactHudMode" class="nav-tabs" aria-label="Módulos do Companion">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        class="nav-tab"
        :class="{ active: store.activeTab === tab.id }"
        @click="store.activeTab = tab.id"
      >
        <span class="nav-tab-icon" aria-hidden="true">{{ tab.icon }}</span>
        <span>{{ tab.label }}</span>
      </button>
    </nav>

    <div v-if="store.loading && !store.catalog" class="card">
      <p class="muted" style="margin: 0">Carregando catálogo e partidas do servidor...</p>
    </div>

    <main v-else-if="store.catalog" :key="store.activeTab" class="view-fade">
      <BestMoveTab v-if="store.activeTab === 'bestmove'" />
      <ActiveMatchesTab v-else-if="store.activeTab === 'matches'" />
      <RoundSimulatorTab v-else-if="store.activeTab === 'simulator'" />
      <DraftAssistantTab v-else-if="store.activeTab === 'draft'" />
      <EndgameProjectionTab v-else-if="store.activeTab === 'endgame'" />
      <MatchDiaryStatsTab v-else-if="store.activeTab === 'stats'" />
    </main>
  </div>
</template>
