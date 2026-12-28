import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { api } from '../services/api';
import type { GameCatalog, MatchRecord, MatchStats } from '../types/game';

export type ActiveTab = 'bestmove' | 'matches' | 'simulator' | 'draft' | 'endgame' | 'stats';

export const useCompanionStore = defineStore('companion', () => {
  const catalog = ref<GameCatalog | null>(null);
  const matches = ref<MatchRecord[]>([]);
  const stats = ref<MatchStats | null>(null);
  const selectedMatchId = ref<string | null>(null);
  const activeTab = ref<ActiveTab>('bestmove');
  const compactHudMode = ref(false);
  const loading = ref(false);
  const error = ref<string | null>(null);

  function toggleCompactHud() {
    compactHudMode.value = !compactHudMode.value;
    if (compactHudMode.value) {
      activeTab.value = 'bestmove';
    }
  }

  const activeMatches = computed(() => matches.value.filter((m) => m.status === 'active'));
  const completedMatches = computed(() => matches.value.filter((m) => m.status === 'completed'));
  const selectedMatch = computed(
    () => matches.value.find((m) => m.id === selectedMatchId.value) ?? activeMatches.value[0] ?? null
  );

  function getFactionName(id: string): string {
    return catalog.value?.factions.find((f) => f.id === id)?.namePt ?? id;
  }
  function getTerrain(id: string) {
    return catalog.value?.terrains.find((t) => t.id === id) ?? null;
  }
  function getPalaceName(id: string): string {
    const p = catalog.value?.palaces.find((item) => item.id === id);
    return p ? p.namePt : id;
  }
  function getPalaceShort(id: string): string {
    const p = catalog.value?.palaces.find((item) => item.id === id);
    return p ? `#${p.number}` : id;
  }
  function getInnovationName(id: string): string {
    return catalog.value?.innovations.find((i) => i.id === id)?.namePt ?? id;
  }
  function getRoundScoringName(id: string): string {
    return catalog.value?.roundScorings.find((r) => r.id === id)?.namePt ?? id;
  }

  async function bootstrap() {
    loading.value = true;
    error.value = null;
    try {
      const [cat, list, st] = await Promise.all([
        api.getCatalog(),
        api.listMatches(),
        api.getStats(),
      ]);
      catalog.value = cat;
      matches.value = list;
      stats.value = st;
      if (!selectedMatchId.value) {
        selectedMatchId.value = list.find((m) => m.status === 'active')?.id ?? list[0]?.id ?? null;
      }
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Falha ao carregar dados da API.';
    } finally {
      loading.value = false;
    }
  }

  async function refreshStats() {
    try {
      stats.value = await api.getStats();
    } catch {
      // silent refresh failure
    }
  }

  async function createMatch(payload: Partial<MatchRecord>): Promise<MatchRecord> {
    const created = await api.createMatch(payload);
    matches.value.unshift(created);
    if (created.status === 'active') {
      selectedMatchId.value = created.id;
    }
    await refreshStats();
    return created;
  }

  async function updateMatch(id: string, payload: Partial<MatchRecord>): Promise<MatchRecord> {
    const updated = await api.updateMatch(id, payload);
    const idx = matches.value.findIndex((m) => m.id === id);
    if (idx !== -1) {
      matches.value[idx] = updated;
    } else {
      matches.value.unshift(updated);
    }
    await refreshStats();
    return updated;
  }

  async function deleteMatch(id: string): Promise<void> {
    await api.deleteMatch(id);
    matches.value = matches.value.filter((m) => m.id !== id);
    if (selectedMatchId.value === id) {
      selectedMatchId.value = activeMatches.value[0]?.id ?? matches.value[0]?.id ?? null;
    }
    await refreshStats();
  }

  function exportBackupJson() {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), matches: matches.value }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `era-da-inovacao-bga-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return {
    catalog,
    matches,
    stats,
    selectedMatchId,
    activeTab,
    compactHudMode,
    toggleCompactHud,
    loading,
    error,
    activeMatches,
    completedMatches,
    selectedMatch,
    getFactionName,
    getTerrain,
    getPalaceName,
    getPalaceShort,
    getInnovationName,
    getRoundScoringName,
    bootstrap,
    refreshStats,
    createMatch,
    updateMatch,
    deleteMatch,
    exportBackupJson,
  };
});
