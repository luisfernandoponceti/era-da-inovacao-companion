<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useCompanionStore } from '../stores/companionStore';
import type { MatchMode, RoundPlanNote } from '../types/game';

const store = useCompanionStore();

const selectedRound = ref(1);
const newGoalText = ref('');
const saveMessage = ref('');
const showNewModal = ref(false);
const showFinishModal = ref(false);

const newForm = ref({
  title: '',
  bgaTableId: '',
  mode: 'async' as MatchMode,
  playerCount: 4,
  factionId: 'philosophers',
  terrainId: 'forest',
  palaceId: 'palace-6',
});

const finishForm = ref({
  finalVp: 150,
  placement: 1,
});

const match = computed(() => store.selectedMatch);

watch(
  () => match.value?.id,
  () => {
    if (match.value) {
      selectedRound.value = match.value.currentRound;
      saveMessage.value = '';
    }
  },
  { immediate: true }
);

const currentRoundPlan = computed<RoundPlanNote>(() => {
  if (!match.value) return { round: selectedRound.value, goals: [], notes: '' };
  const found = match.value.roundPlans.find((r) => r.round === selectedRound.value);
  return found ?? { round: selectedRound.value, goals: [], notes: '' };
});

function selectMatch(id: string) {
  store.selectedMatchId = id;
}

function getScoringForRound(round: number): string {
  const id = match.value?.roundScoringIds[round - 1];
  if (!id) return '—';
  return store.getRoundScoringName(id);
}

async function persistRoundPlans(updatedPlans: RoundPlanNote[], currentRoundOverride?: number) {
  if (!match.value) return;
  try {
    await store.updateMatch(match.value.id, {
      roundPlans: updatedPlans,
      ...(currentRoundOverride ? { currentRound: currentRoundOverride } : {}),
    });
    saveMessage.value = 'Salvo!';
    setTimeout(() => (saveMessage.value = ''), 1800);
  } catch (err) {
    saveMessage.value = err instanceof Error ? err.message : 'Erro ao salvar.';
  }
}

async function setActiveRound(round: number) {
  selectedRound.value = round;
  if (!match.value) return;
  if (match.value.currentRound !== round) {
    await store.updateMatch(match.value.id, { currentRound: round });
  }
}

async function addGoal() {
  if (!match.value || !newGoalText.value.trim()) return;
  const plans: RoundPlanNote[] = [1, 2, 3, 4, 5, 6].map((r) => {
    const existing = match.value!.roundPlans.find((p) => p.round === r);
    return existing
      ? { ...existing, goals: [...existing.goals] }
      : { round: r, goals: [], notes: '' };
  });
  const target = plans.find((p) => p.round === selectedRound.value)!;
  target.goals.push({
    id: `g-${Date.now()}`,
    text: newGoalText.value.trim(),
    done: false,
  });
  newGoalText.value = '';
  await persistRoundPlans(plans);
}

async function toggleGoal(goalId: string) {
  if (!match.value) return;
  const plans = match.value.roundPlans.map((p) =>
    p.round === selectedRound.value
      ? {
          ...p,
          goals: p.goals.map((g) => (g.id === goalId ? { ...g, done: !g.done } : g)),
        }
      : p
  );
  await persistRoundPlans(plans);
}

async function removeGoal(goalId: string) {
  if (!match.value) return;
  const plans = match.value.roundPlans.map((p) =>
    p.round === selectedRound.value
      ? { ...p, goals: p.goals.filter((g) => g.id !== goalId) }
      : p
  );
  await persistRoundPlans(plans);
}

async function saveNotes() {
  if (!match.value) return;
  await store.updateMatch(match.value.id, {
    roundPlans: match.value.roundPlans,
    generalNotes: match.value.generalNotes,
    roundScoringIds: match.value.roundScoringIds,
    targetInnovationIds: match.value.targetInnovationIds,
  });
  saveMessage.value = 'Anotações salvas no servidor!';
  setTimeout(() => (saveMessage.value = ''), 2000);
}

async function toggleTargetInnovation(id: string) {
  if (!match.value) return;
  const list = [...match.value.targetInnovationIds];
  const idx = list.indexOf(id);
  if (idx !== -1) {
    list.splice(idx, 1);
  } else if (list.length < 3) {
    list.push(id);
  } else {
    return;
  }
  await store.updateMatch(match.value.id, { targetInnovationIds: list });
}

async function updateRoundScoring(roundIndex: number, scoringId: string) {
  if (!match.value) return;
  const next = [...match.value.roundScoringIds];
  while (next.length < 6) next.push('');
  next[roundIndex] = scoringId;
  await store.updateMatch(match.value.id, { roundScoringIds: next });
}

async function submitNewMatch() {
  if (!newForm.value.title.trim()) return;
  await store.createMatch({
    title: newForm.value.title.trim(),
    bgaTableId: newForm.value.bgaTableId.trim(),
    mode: newForm.value.mode,
    status: 'active',
    playerCount: newForm.value.playerCount,
    currentRound: 1,
    factionId: newForm.value.factionId,
    terrainId: newForm.value.terrainId,
    palaceId: newForm.value.palaceId,
    roundScoringIds: [],
    targetInnovationIds: [],
    generalNotes: '',
  });
  newForm.value.title = '';
  newForm.value.bgaTableId = '';
  showNewModal.value = false;
}

async function finishMatch() {
  if (!match.value) return;
  await store.updateMatch(match.value.id, {
    status: 'completed',
    currentRound: 6,
    finalVp: Number(finishForm.value.finalVp),
    placement: Number(finishForm.value.placement),
  });
  showFinishModal.value = false;
  store.activeTab = 'stats';
}

async function removeMatch() {
  if (!match.value) return;
  if (!window.confirm(`Excluir a partida "${match.value.title}"?`)) return;
  await store.deleteMatch(match.value.id);
}
</script>

<template>
  <div class="split-layout">
    <!-- Sidebar: Active matches -->
    <aside class="card">
      <div class="card-header">
        <h2 class="card-title">Mesas Ativas ({{ store.activeMatches.length }})</h2>
        <button class="btn btn-primary btn-sm" @click="showNewModal = true">+ Nova</button>
      </div>

      <div v-if="store.activeMatches.length === 0" class="muted">
        Nenhuma partida ativa. Clique em <strong>+ Nova</strong> ou crie a partir do Assistente de Draft.
      </div>

      <div v-else class="grid" style="gap: 8px">
        <div
          v-for="m in store.activeMatches"
          :key="m.id"
          class="list-item"
          :class="{ selected: match?.id === m.id }"
          @click="selectMatch(m.id)"
        >
          <div class="between">
            <strong style="font-size: 13px">{{ m.title }}</strong>
            <span class="badge badge-purple">R{{ m.currentRound }}</span>
          </div>
          <div class="row" style="margin-top: 6px; font-size: 12px">
            <span
              class="terrain-dot"
              :style="{ backgroundColor: store.getTerrain(m.terrainId)?.hexColor ?? '#64748b' }"
            ></span>
            <span>{{ store.getFactionName(m.factionId) }}</span>
            <span class="muted">· {{ store.getPalaceShort(m.palaceId) }}</span>
          </div>
          <div class="row" style="margin-top: 6px">
            <span class="badge" :class="m.mode === 'async' ? 'badge-blue' : 'badge-amber'">
              {{ m.mode === 'async' ? 'Assíncrono' : 'Tempo Real' }}
            </span>
            <span class="muted">{{ m.playerCount }}J</span>
          </div>
        </div>
      </div>
    </aside>

    <!-- Main workspace -->
    <section v-if="match" class="grid">
      <div class="card">
        <div class="between">
          <div>
            <h2 class="card-title" style="font-size: 18px">{{ match.title }}</h2>
            <p class="muted" style="margin: 3px 0 0">
              {{ store.getFactionName(match.factionId) }} ·
              {{ store.getTerrain(match.terrainId)?.namePt }} ·
              {{ store.getPalaceName(match.palaceId) }}
            </p>
            <div v-if="match.liveState?.boardState.roundBonusCardId" style="margin-top: 5px">
              <span class="badge badge-green">
                Bônus da Rodada:
                {{ store.catalog?.bonusCards.find((b) => b.id === match.liveState?.boardState.roundBonusCardId)?.namePt ?? match.liveState.boardState.roundBonusCardId }}
              </span>
            </div>
          </div>
          <div class="row">
            <span v-if="saveMessage" class="badge badge-green">{{ saveMessage }}</span>
            <button class="btn btn-primary btn-sm" @click="store.activeTab = 'bestmove'">⚡ Melhor Jogada Agora</button>
            <button class="btn btn-sm" @click="store.activeTab = 'simulator'">Simular Rodada</button>
            <button class="btn btn-sm" @click="store.activeTab = 'endgame'">Projeção Final</button>
            <button
              v-if="match.status === 'active'"
              class="btn btn-success btn-sm"
              @click="showFinishModal = true"
            >
              Encerrar Partida
            </button>
            <button class="btn btn-danger btn-sm" @click="removeMatch">Excluir</button>
          </div>
        </div>

        <div class="round-pills" style="margin-top: 14px">
          <div
            v-for="r in 6"
            :key="r"
            class="round-pill"
            :class="{ active: selectedRound === r }"
            @click="setActiveRound(r)"
          >
            <strong>R{{ r }}</strong>
            <div class="muted" style="font-size: 10px; margin-top: 2px">
              {{ getScoringForRound(r) }}
            </div>
          </div>
        </div>
      </div>

      <div class="grid grid-2">
        <!-- Round goals checklist -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Plano da Rodada {{ selectedRound }}</h3>
            <span class="badge badge-amber">{{ getScoringForRound(selectedRound) }}</span>
          </div>

          <div class="row" style="margin-bottom: 10px">
            <input
              v-model="newGoalText"
              class="input"
              style="flex: 1"
              placeholder="Ex.: Subir Escola, pegar Competência e comprar Rotas Comerciais..."
              @keyup.enter="addGoal"
            />
            <button class="btn btn-primary btn-sm" @click="addGoal">Adicionar</button>
          </div>

          <div v-if="currentRoundPlan.goals.length === 0" class="muted" style="margin-bottom: 10px">
            Nenhuma meta registrada para a R{{ selectedRound }}. Excelente para não esquecer o plano entre turnos assíncronos!
          </div>

          <div v-else class="grid" style="gap: 6px; margin-bottom: 12px">
            <div v-for="goal in currentRoundPlan.goals" :key="goal.id" class="between list-item" style="cursor: default">
              <label class="row" style="cursor: pointer; flex: 1; font-size: 13px">
                <input type="checkbox" :checked="goal.done" @change="toggleGoal(goal.id)" />
                <span :style="{ textDecoration: goal.done ? 'line-through' : 'none', opacity: goal.done ? 0.6 : 1 }">
                  {{ goal.text }}
                </span>
              </label>
              <button class="btn btn-sm" @click="removeGoal(goal.id)">✕</button>
            </div>
          </div>

          <div class="field">
            <label>Anotações da Rodada {{ selectedRound }}</label>
            <textarea
              v-model="currentRoundPlan.notes"
              class="textarea"
              placeholder="Riscos de bloqueio, quem tem poder para roubar a pá de 6P..."
            ></textarea>
          </div>
          <div class="row" style="margin-top: 8px; justify-content: flex-end">
            <button class="btn btn-primary btn-sm" @click="saveNotes">Salvar Anotações</button>
          </div>
        </div>

        <!-- Round scoring config + target innovations -->
        <div class="grid">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">Pontuações de Rodada (R1–R6)</h3>
            </div>
            <div class="grid grid-2" style="gap: 8px">
              <div v-for="r in 6" :key="r" class="field">
                <label>Rodada {{ r }}</label>
                <select
                  class="select"
                  :value="match.roundScoringIds[r - 1] ?? ''"
                  @change="updateRoundScoring(r - 1, ($event.target as HTMLSelectElement).value)"
                >
                  <option value="">Selecionar...</option>
                  <option
                    v-for="rs in store.catalog?.roundScorings"
                    :key="rs.id"
                    :value="rs.id"
                  >
                    {{ rs.namePt }}
                  </option>
                </select>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3 class="card-title">Inovações-Alvo ({{ match.targetInnovationIds.length }}/3)</h3>
              <span class="muted">Máx. 3 por partida</span>
            </div>
            <div class="row">
              <button
                v-for="inn in store.catalog?.innovations"
                :key="inn.id"
                class="btn btn-sm"
                :class="match.targetInnovationIds.includes(inn.id) ? 'btn-primary' : ''"
                @click="toggleTargetInnovation(inn.id)"
              >
                {{ inn.namePt }}
              </button>
            </div>
          </div>

          <div class="card">
            <div class="field">
              <label>Notas Gerais da Partida</label>
              <textarea
                v-model="match.generalNotes"
                class="textarea"
                placeholder="Plano macro de Cidades, trilhas de Ciência e leitura dos oponentes..."
              ></textarea>
            </div>
            <div class="row" style="margin-top: 8px; justify-content: flex-end">
              <button class="btn btn-sm" @click="saveNotes">Salvar Notas Gerais</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section v-else class="card">
      <h2 class="card-title">Bem-vindo ao seu Companion de Era da Inovação</h2>
      <p class="muted">Crie uma partida ativa para começar a planejar suas rodadas no BGA.</p>
      <button class="btn btn-primary" @click="showNewModal = true">+ Criar Primeira Partida</button>
    </section>

    <!-- New Match Modal -->
    <div v-if="showNewModal" class="modal-backdrop" @click.self="showNewModal = false">
      <div class="modal">
        <div class="card-header">
          <h3 class="card-title">Nova Partida BGA</h3>
          <button class="btn btn-sm" @click="showNewModal = false">✕</button>
        </div>
        <div class="grid">
          <div class="field">
            <label>Título da Mesa</label>
            <input v-model="newForm.title" class="input" placeholder="Ex.: Liga BGA #420 — Assíncrona 4J" />
          </div>
          <div class="grid grid-2">
            <div class="field">
              <label>ID / URL da Mesa BGA (opcional)</label>
              <input v-model="newForm.bgaTableId" class="input" placeholder="Ex.: 598421033" />
            </div>
            <div class="field">
              <label>Modo de Jogo</label>
              <select v-model="newForm.mode" class="select">
                <option value="async">Assíncrono (Turnos)</option>
                <option value="realtime">Tempo Real</option>
              </select>
            </div>
          </div>
          <div class="grid grid-3">
            <div class="field">
              <label>Jogadores</label>
              <select v-model.number="newForm.playerCount" class="select">
                <option :value="2">2J</option>
                <option :value="3">3J</option>
                <option :value="4">4J</option>
                <option :value="5">5J</option>
              </select>
            </div>
            <div class="field">
              <label>Facção</label>
              <select v-model="newForm.factionId" class="select">
                <option v-for="f in store.catalog?.factions" :key="f.id" :value="f.id">
                  {{ f.namePt }}
                </option>
              </select>
            </div>
            <div class="field">
              <label>Terreno Natal</label>
              <select v-model="newForm.terrainId" class="select">
                <option v-for="t in store.catalog?.terrains" :key="t.id" :value="t.id">
                  {{ t.namePt }} ({{ t.colorNamePt }})
                </option>
              </select>
            </div>
          </div>
          <div class="field">
            <label>Palácio (#1–#17)</label>
            <select v-model="newForm.palaceId" class="select">
              <option v-for="p in store.catalog?.palaces" :key="p.id" :value="p.id">
                {{ p.namePt }}
              </option>
            </select>
          </div>
          <div class="row" style="justify-content: flex-end; margin-top: 6px">
            <button class="btn" @click="showNewModal = false">Cancelar</button>
            <button class="btn btn-primary" @click="submitNewMatch">Criar Partida</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Finish Match Modal -->
    <div v-if="showFinishModal" class="modal-backdrop" @click.self="showFinishModal = false">
      <div class="modal">
        <div class="card-header">
          <h3 class="card-title">Encerrar Partida e Registrar no Diário</h3>
          <button class="btn btn-sm" @click="showFinishModal = false">✕</button>
        </div>
        <div class="grid grid-2">
          <div class="field">
            <label>Pontuação Final (PV)</label>
            <input v-model.number="finishForm.finalVp" type="number" class="input" min="0" />
          </div>
          <div class="field">
            <label>Colocação</label>
            <select v-model.number="finishForm.placement" class="select">
              <option :value="1">1º Lugar (Vitória!)</option>
              <option :value="2">2º Lugar</option>
              <option :value="3">3º Lugar</option>
              <option :value="4">4º Lugar</option>
              <option :value="5">5º Lugar</option>
            </select>
          </div>
        </div>
        <div class="row" style="justify-content: flex-end; margin-top: 14px">
          <button class="btn" @click="showFinishModal = false">Cancelar</button>
          <button class="btn btn-success" @click="finishMatch">Salvar Resultado</button>
        </div>
      </div>
    </div>
  </div>
</template>
