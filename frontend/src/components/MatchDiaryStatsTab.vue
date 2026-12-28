<script setup lang="ts">
import { computed, ref } from 'vue';
import { useCompanionStore } from '../stores/companionStore';
import type { MatchMode } from '../types/game';
import { parseBgaPastedTextLocal } from '../utils/calculators';

const store = useCompanionStore();
const showLogModal = ref(false);
const showPasteScore = ref(false);
const pastedScoreText = ref('');

const parsedScore = computed(() => parseBgaPastedTextLocal(pastedScoreText.value));

function applyStandingToForm(vp: number, placement: number) {
  logForm.value.finalVp = vp;
  logForm.value.placement = placement;
  showPasteScore.value = false;
  showLogModal.value = true;
}

const logForm = ref({
  title: '',
  bgaTableId: '',
  mode: 'async' as MatchMode,
  playerCount: 4,
  factionId: 'philosophers',
  terrainId: 'forest',
  palaceId: 'palace-6',
  finalVp: 160,
  placement: 1,
  generalNotes: '',
});

const stats = computed(() => store.stats);

async function submitCompletedLog() {
  if (!logForm.value.title.trim()) return;
  await store.createMatch({
    title: logForm.value.title.trim(),
    bgaTableId: logForm.value.bgaTableId.trim(),
    mode: logForm.value.mode,
    status: 'completed',
    playerCount: logForm.value.playerCount,
    currentRound: 6,
    factionId: logForm.value.factionId,
    terrainId: logForm.value.terrainId,
    palaceId: logForm.value.palaceId,
    finalVp: Number(logForm.value.finalVp),
    placement: Number(logForm.value.placement),
    generalNotes: logForm.value.generalNotes,
  });
  logForm.value.title = '';
  logForm.value.bgaTableId = '';
  logForm.value.generalNotes = '';
  showLogModal.value = false;
}

async function deleteCompleted(id: string, title: string) {
  if (!window.confirm(`Remover "${title}" do histórico?`)) return;
  await store.deleteMatch(id);
}
</script>

<template>
  <div class="grid">
    <!-- KPIs -->
    <div v-if="stats" class="grid grid-4">
      <div class="card kpi-card kpi-card-blue">
        <div class="muted">Partidas Concluídas</div>
        <div class="kpi-value">{{ stats.completedCount }}</div>
        <div class="muted">+ {{ stats.activeCount }} em andamento</div>
      </div>
      <div class="card kpi-card kpi-card-green">
        <div class="muted">Taxa de Vitória</div>
        <div class="kpi-value" style="color: #4ade80">{{ stats.winRate }}%</div>
        <div class="muted">{{ stats.winsCount }} vitória(s)</div>
      </div>
      <div class="card kpi-card">
        <div class="muted">Média de Pontos (PV)</div>
        <div class="kpi-value" style="color: #fde68a">{{ stats.avgVp }}</div>
        <div class="muted">Recorde: {{ stats.bestVp }} PV</div>
      </div>
      <div class="card kpi-card kpi-card-purple">
        <div class="muted">Assíncrono vs Tempo Real</div>
        <div style="margin-top: 6px; font-size: 13px">
          <div>
            <span class="badge badge-blue">Assínc.</span>
            {{ stats.byMode.async.matches }}j · {{ stats.byMode.async.winRate }}% · {{ stats.byMode.async.avgVp }} PV
          </div>
          <div style="margin-top: 6px">
            <span class="badge badge-amber">T. Real</span>
            {{ stats.byMode.realtime.matches }}j · {{ stats.byMode.realtime.winRate }}% · {{ stats.byMode.realtime.avgVp }} PV
          </div>
        </div>
      </div>
    </div>

    <!-- Breakdown tables -->
    <div v-if="stats" class="grid grid-3">
      <div class="card">
        <h3 class="card-title" style="margin-bottom: 10px">Por Facção</h3>
        <div v-if="stats.byFaction.length === 0" class="muted">Sem dados ainda.</div>
        <div v-else class="table-wrap">
          <table>
            <thead>
              <tr><th>Facção</th><th>J</th><th>Win%</th><th>Média</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in stats.byFaction" :key="row.id">
                <td>{{ row.name }}</td>
                <td>{{ row.matches }}</td>
                <td>{{ row.winRate }}%</td>
                <td><strong>{{ row.avgVp }}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom: 10px">Por Terreno</h3>
        <div v-if="stats.byTerrain.length === 0" class="muted">Sem dados ainda.</div>
        <div v-else class="table-wrap">
          <table>
            <thead>
              <tr><th>Terreno</th><th>J</th><th>Win%</th><th>Média</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in stats.byTerrain" :key="row.id">
                <td>{{ row.name }}</td>
                <td>{{ row.matches }}</td>
                <td>{{ row.winRate }}%</td>
                <td><strong>{{ row.avgVp }}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom: 10px">Por Palácio</h3>
        <div v-if="stats.byPalace.length === 0" class="muted">Sem dados ainda.</div>
        <div v-else class="table-wrap">
          <table>
            <thead>
              <tr><th>Palácio</th><th>J</th><th>Win%</th><th>Média</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in stats.byPalace" :key="row.id">
                <td>{{ row.name.split('—')[0].trim() }}</td>
                <td>{{ row.matches }}</td>
                <td>{{ row.winRate }}%</td>
                <td><strong>{{ row.avgVp }}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- History table -->
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Diário de Partidas Concluídas</h2>
        <div class="row">
          <button class="btn btn-sm" @click="store.exportBackupJson()">Exportar Backup JSON</button>
          <button class="btn btn-sm" @click="showPasteScore = true">📋 Colar Placar Final do BGA</button>
          <button class="btn btn-primary btn-sm" @click="showLogModal = true">+ Registrar Partida Passada</button>
        </div>
      </div>

      <div v-if="store.completedMatches.length === 0" class="muted">
        Nenhuma partida finalizada registrada ainda.
      </div>
      <div v-else class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Mesa</th>
              <th>Modo</th>
              <th>Combinação</th>
              <th>Resultado</th>
              <th>PV</th>
              <th>Notas</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in store.completedMatches" :key="m.id">
              <td><strong>{{ m.title }}</strong></td>
              <td>
                <span class="badge" :class="m.mode === 'async' ? 'badge-blue' : 'badge-amber'">
                  {{ m.mode === 'async' ? 'Assínc.' : 'T. Real' }}
                </span>
              </td>
              <td>
                {{ store.getFactionName(m.factionId) }} ·
                {{ store.getTerrain(m.terrainId)?.namePt }} ·
                {{ store.getPalaceShort(m.palaceId) }}
              </td>
              <td>
                <span class="badge" :class="m.placement === 1 ? 'badge-green' : ''">
                  {{ m.placement ? `${m.placement}º lugar` : '—' }}
                </span>
              </td>
              <td><strong style="color: #fde68a">{{ m.finalVp ?? '—' }}</strong></td>
              <td class="muted" style="max-width: 280px; white-space: normal">{{ m.generalNotes || '—' }}</td>
              <td>
                <button class="btn btn-danger btn-sm" @click="deleteCompleted(m.id, m.title)">Excluir</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Log Past Match Modal -->
    <div v-if="showLogModal" class="modal-backdrop" @click.self="showLogModal = false">
      <div class="modal">
        <div class="card-header">
          <h3 class="card-title">Registrar Partida Concluída</h3>
          <button class="btn btn-sm" @click="showLogModal = false">✕</button>
        </div>
        <div class="grid">
          <div class="field">
            <label>Título da Mesa</label>
            <input v-model="logForm.title" class="input" placeholder="Ex.: Ranked BGA — 4J" />
          </div>
          <div class="grid grid-3">
            <div class="field">
              <label>Modo</label>
              <select v-model="logForm.mode" class="select">
                <option value="async">Assíncrono</option>
                <option value="realtime">Tempo Real</option>
              </select>
            </div>
            <div class="field">
              <label>PV Final</label>
              <input v-model.number="logForm.finalVp" type="number" class="input" />
            </div>
            <div class="field">
              <label>Colocação</label>
              <select v-model.number="logForm.placement" class="select">
                <option :value="1">1º</option>
                <option :value="2">2º</option>
                <option :value="3">3º</option>
                <option :value="4">4º</option>
                <option :value="5">5º</option>
              </select>
            </div>
          </div>
          <div class="grid grid-3">
            <div class="field">
              <label>Facção</label>
              <select v-model="logForm.factionId" class="select">
                <option v-for="f in store.catalog?.factions" :key="f.id" :value="f.id">{{ f.namePt }}</option>
              </select>
            </div>
            <div class="field">
              <label>Terreno</label>
              <select v-model="logForm.terrainId" class="select">
                <option v-for="t in store.catalog?.terrains" :key="t.id" :value="t.id">{{ t.namePt }}</option>
              </select>
            </div>
            <div class="field">
              <label>Palácio</label>
              <select v-model="logForm.palaceId" class="select">
                <option v-for="p in store.catalog?.palaces" :key="p.id" :value="p.id">{{ p.namePt }}</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label>Lições Aprendidas / Notas</label>
            <textarea v-model="logForm.generalNotes" class="textarea"></textarea>
          </div>
          <div class="row" style="justify-content: flex-end">
            <button class="btn" @click="showLogModal = false">Cancelar</button>
            <button class="btn btn-primary" @click="submitCompletedLog">Salvar no Diário</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Paste Scoreboard Modal -->
    <div v-if="showPasteScore" class="modal-backdrop" @click.self="showPasteScore = false">
      <div class="modal">
        <div class="card-header">
          <h3 class="card-title">📋 Colar Placar Final do BGA</h3>
          <button class="btn btn-sm" @click="showPasteScore = false">✕</button>
        </div>
        <div class="field" style="margin-bottom: 10px">
          <label>Cole o resumo final copiado do BGA</label>
          <textarea
            v-model="pastedScoreText"
            class="textarea"
            style="min-height: 110px"
            placeholder="Ex.:&#10;1º Luís 174 PV&#10;2º Marina_BR 162 PV"
          ></textarea>
        </div>
        <div v-if="parsedScore.detectedStandings.length > 0" class="grid" style="gap: 6px; margin-bottom: 10px">
          <div
            v-for="(row, i) in parsedScore.detectedStandings"
            :key="i"
            class="between list-item"
            style="cursor: default"
          >
            <strong>{{ row.placement }}º {{ row.name }} — {{ row.vp }} PV</strong>
            <button class="btn btn-primary btn-sm" @click="applyStandingToForm(row.vp, row.placement)">
              Usar este resultado
            </button>
          </div>
        </div>
        <p v-else class="muted" style="margin: 0">
          {{ parsedScore.summaryLines[0] }}
        </p>
      </div>
    </div>
  </div>
</template>
