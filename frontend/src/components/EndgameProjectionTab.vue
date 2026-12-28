<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useCompanionStore } from '../stores/companionStore';
import type { EndGamePlayerInput } from '../types/game';
import { calculateEndGameProjectionLocal } from '../utils/calculators';

const store = useCompanionStore();

function defaultPlayers(): EndGamePlayerInput[] {
  return [
    {
      id: 'p-1',
      name: 'Você',
      isMe: true,
      currentVp: 100,
      sciences: { banking: 5, law: 3, engineering: 6, medicine: 4 },
      largestNetworkSize: 8,
      leftoverCoins: 8,
      leftoverTools: 2,
      leftoverScholars: 1,
      leftoverBooks: 1,
      leftoverPowerBowl3: 3,
      bonusEndGameVp: 0,
    },
    {
      id: 'p-2',
      name: 'Oponente 1',
      isMe: false,
      currentVp: 104,
      sciences: { banking: 4, law: 5, engineering: 4, medicine: 2 },
      largestNetworkSize: 9,
      leftoverCoins: 6,
      leftoverTools: 1,
      leftoverScholars: 0,
      leftoverBooks: 1,
      leftoverPowerBowl3: 2,
      bonusEndGameVp: 0,
    },
    {
      id: 'p-3',
      name: 'Oponente 2',
      isMe: false,
      currentVp: 95,
      sciences: { banking: 3, law: 4, engineering: 5, medicine: 5 },
      largestNetworkSize: 6,
      leftoverCoins: 10,
      leftoverTools: 2,
      leftoverScholars: 0,
      leftoverBooks: 0,
      leftoverPowerBowl3: 1,
      bonusEndGameVp: 0,
    },
  ];
}

const players = ref<EndGamePlayerInput[]>(defaultPlayers());
const saveToast = ref('');

function loadFromActiveMatch() {
  const snap = store.selectedMatch?.endgameSnapshot;
  if (snap && snap.players.length > 0) {
    players.value = JSON.parse(JSON.stringify(snap.players)) as EndGamePlayerInput[];
  }
}

watch(
  () => store.selectedMatch?.id,
  () => {
    if (store.selectedMatch?.endgameSnapshot?.players?.length) {
      loadFromActiveMatch();
    }
  },
  { immediate: true }
);

const projection = computed(() =>
  calculateEndGameProjectionLocal(store.catalog?.sciences ?? [], { players: players.value })
);

function addPlayer() {
  if (players.value.length >= 5) return;
  players.value.push({
    id: `p-${Date.now()}`,
    name: `Oponente ${players.value.length}`,
    isMe: false,
    currentVp: 90,
    sciences: { banking: 2, law: 2, engineering: 2, medicine: 2 },
    largestNetworkSize: 5,
    leftoverCoins: 4,
    leftoverTools: 1,
    leftoverScholars: 0,
    leftoverBooks: 0,
    leftoverPowerBowl3: 1,
    bonusEndGameVp: 0,
  });
}

function removePlayer(id: string) {
  if (players.value.length <= 2) return;
  players.value = players.value.filter((p) => p.id !== id);
}

async function saveToMatch() {
  if (!store.selectedMatch) return;
  await store.updateMatch(store.selectedMatch.id, {
    endgameSnapshot: { players: JSON.parse(JSON.stringify(players.value)) },
  });
  saveToast.value = 'Projeção salva na partida!';
  setTimeout(() => (saveToast.value = ''), 2000);
}
</script>

<template>
  <div class="grid">
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Projeção de Pontuação Final (Maiorias & Conversões)</h2>
          <p class="muted" style="margin: 2px 0 0">
            Ciências: 8 / 4 / 2 PV por trilha (nível &gt; 0) · Maior Rede: 18 / 12 / 6 PV · Sobras: 1 PV / 5 moedas equivalentes.
          </p>
        </div>
        <div class="row">
          <span v-if="saveToast" class="badge badge-green">{{ saveToast }}</span>
          <button v-if="store.selectedMatch" class="btn btn-sm" @click="saveToMatch">
            Salvar em "{{ store.selectedMatch.title }}"
          </button>
          <button class="btn btn-primary btn-sm" :disabled="players.length >= 5" @click="addPlayer">
            + Jogador
          </button>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Jogador</th>
              <th>Você?</th>
              <th>PV Atual</th>
              <th style="color: #eab308">Finanças</th>
              <th style="color: #38bdf8">Direito</th>
              <th style="color: #d97706">Engenh.</th>
              <th style="color: #4ade80">Medicina</th>
              <th>Maior Rede</th>
              <th>Moedas</th>
              <th>Ferr.</th>
              <th>Estud.</th>
              <th>Livros</th>
              <th>Poder III</th>
              <th>Bônus PV</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in players" :key="p.id">
              <td><input v-model="p.name" class="input" style="min-width: 110px" /></td>
              <td><input v-model="p.isMe" type="checkbox" /></td>
              <td><input v-model.number="p.currentVp" type="number" class="input" style="width: 68px" /></td>
              <td><input v-model.number="p.sciences.banking" type="number" min="0" max="12" class="input" style="width: 56px" /></td>
              <td><input v-model.number="p.sciences.law" type="number" min="0" max="12" class="input" style="width: 56px" /></td>
              <td><input v-model.number="p.sciences.engineering" type="number" min="0" max="12" class="input" style="width: 56px" /></td>
              <td><input v-model.number="p.sciences.medicine" type="number" min="0" max="12" class="input" style="width: 56px" /></td>
              <td><input v-model.number="p.largestNetworkSize" type="number" min="0" class="input" style="width: 62px" /></td>
              <td><input v-model.number="p.leftoverCoins" type="number" min="0" class="input" style="width: 56px" /></td>
              <td><input v-model.number="p.leftoverTools" type="number" min="0" class="input" style="width: 54px" /></td>
              <td><input v-model.number="p.leftoverScholars" type="number" min="0" class="input" style="width: 54px" /></td>
              <td><input v-model.number="p.leftoverBooks" type="number" min="0" class="input" style="width: 54px" /></td>
              <td><input v-model.number="p.leftoverPowerBowl3" type="number" min="0" class="input" style="width: 56px" /></td>
              <td><input v-model.number="p.bonusEndGameVp" type="number" min="0" class="input" style="width: 58px" /></td>
              <td>
                <button class="btn btn-sm" :disabled="players.length <= 2" @click="removePlayer(p.id)">✕</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="grid grid-2">
      <!-- Live Standings -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Placar Projetado</h3>
          <span class="badge badge-amber">Líder: {{ projection.leaderName }} ({{ projection.leaderVp }} PV)</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Jogador</th>
                <th>Base</th>
                <th>Ciências</th>
                <th>Rede</th>
                <th>Sobras</th>
                <th>Bônus</th>
                <th>Total</th>
                <th>Dif.</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in projection.standings"
                :key="row.id"
                :style="{ backgroundColor: row.isMe ? 'rgba(245, 158, 11, 0.08)' : '' }"
              >
                <td><strong>{{ row.rank }}º</strong></td>
                <td>
                  <strong>{{ row.name }}</strong>
                  <span v-if="row.isMe" class="badge badge-amber" style="margin-left: 6px">Você</span>
                </td>
                <td>{{ row.currentVp }}</td>
                <td>+{{ row.scienceVpTotal }}</td>
                <td>+{{ row.areaVp }}</td>
                <td>+{{ row.resourceVp }} <span class="muted">({{ row.equivalentCoins }}$)</span></td>
                <td>+{{ row.bonusEndGameVp }}</td>
                <td><strong style="font-size: 14px; color: #fde68a">{{ row.totalProjectedVp }}</strong></td>
                <td class="muted">{{ row.gapToLeader === 0 ? '—' : row.gapToLeader }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Swing Hints -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Consultor de Swing Final</h3>
          <span class="muted">Top 3 jogadas de maior impacto líquido</span>
        </div>
        <div v-if="projection.swingHints.length === 0" class="muted">
          Nenhum salto de +1 ou +2 altera as maiorias atuais.
        </div>
        <div v-else class="grid" style="gap: 8px">
          <div
            v-for="(hint, idx) in projection.swingHints"
            :key="hint.id"
            class="list-item"
            :class="{ 'hero-card-compact': idx === 0 }"
            style="cursor: default"
          >
            <div class="between">
              <div class="row">
                <span class="badge" :class="idx === 0 ? 'badge-amber' : ''">{{ hint.efficiencyBadge }}</span>
                <strong>{{ hint.actionLabel }}</strong>
              </div>
              <span class="badge badge-green">Swing +{{ hint.netSwing }} PV</span>
            </div>
            <p style="margin: 5px 0 0; font-size: 12px">{{ hint.whyBestMove }}</p>
            <p class="muted" style="margin: 3px 0 0">{{ hint.detail }}</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
