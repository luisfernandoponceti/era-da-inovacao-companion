<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useCompanionStore } from '../stores/companionStore';
import type { ResourcePool, RoundActionStep } from '../types/game';
import {
  getTerraformDistance,
  recommendBestMovesLocal,
  simulatePowerCycleLocal,
  simulateRoundPlanLocal,
} from '../utils/calculators';

const store = useCompanionStore();

// Power Bowls quick widget
const quickPower = ref({
  bowl1: 4,
  bowl2: 6,
  bowl3: 2,
  passiveGain: 3,
  burnCount: 0,
  round: 2,
});

const powerResult = computed(() => simulatePowerCycleLocal(quickPower.value));

const leechRecommendation = computed(() => {
  const { vpCost, actualPassiveGain } = powerResult.value;
  if (actualPassiveGain === 0) return 'Sem ganho efetivo (todas as fichas já estão na Tigela III).';
  if (vpCost === 0) return 'Sempre aceite (+1 Poder grátis!).';
  if (quickPower.value.round <= 3) {
    return vpCost <= 3
      ? `Vale muito a pena na R${quickPower.value.round} (giro de poder gera mais ritmo que ${vpCost} PV).`
      : `Cuidado com o custo (-${vpCost} PV), mas geralmente compensa se garantir ação de 4P/6P.`;
  }
  return vpCost <= 2
    ? `Aceitável na R${quickPower.value.round} se destravar conversão ou ação crucial.`
    : `Caro para R${quickPower.value.round} (-${vpCost} PV): só aceite se fechar Cidade/Inovação/Maioria.`;
});

// Interactive terrain wheel
const wheelFrom = ref(store.selectedMatch?.terrainId ?? 'forest');
const wheelTo = ref('lake');
const wheelDistance = computed(() =>
  getTerraformDistance(store.catalog?.terrains ?? [], wheelFrom.value, wheelTo.value)
);

// Round action sequencer
const roundBonusCardId = ref(store.selectedMatch?.liveState?.boardState.roundBonusCardId ?? 'rb-spade-book');
const startingPool = ref<ResourcePool>({
  coins: 12,
  tools: 4,
  scholars: 1,
  books: 2,
  bowl1: 4,
  bowl2: 6,
  bowl3: 2,
  spadeCostTools: 3,
  innovationsOwnedCount: 0,
  homeTerrainId: store.selectedMatch?.terrainId ?? 'forest',
});

watch(
  () => store.selectedMatch?.terrainId,
  (t) => {
    if (t) {
      startingPool.value.homeTerrainId = t;
      wheelFrom.value = t;
    }
  }
);

const steps = ref<RoundActionStep[]>([
  { id: 'init-1', type: 'terraform_build', targetTerrainId: 'lake', freeSpades: 0 },
  { id: 'init-2', type: 'upgrade_guild', hasAdjacentOpponent: true },
]);

const planResult = computed(() =>
  simulateRoundPlanLocal(store.catalog?.terrains ?? [], startingPool.value, steps.value)
);

const nextRecommendedMove = computed(() => {
  const cat = store.catalog;
  if (!cat) return null;
  const f = planResult.value.finalResources;
  const m = store.selectedMatch;
  const round = m?.currentRound ?? quickPower.value.round;
  return recommendBestMovesLocal(cat, {
    currentRound: round,
    roundScoringId: m?.roundScoringIds[round - 1] ?? 'rs-workshop',
    nextRoundScoringId: m?.roundScoringIds[round],
    factionId: m?.factionId ?? 'philosophers',
    palaceId: m?.palaceId ?? 'palace-6',
    homeTerrainId: startingPool.value.homeTerrainId,
    resources: {
      coins: Math.max(0, f.coins),
      tools: Math.max(0, f.tools),
      scholars: Math.max(0, f.scholars),
      books: Math.max(0, f.books),
      bowl1: Math.max(0, f.bowl1),
      bowl2: Math.max(0, f.bowl2),
      bowl3: Math.max(0, f.bowl3),
      spadeCostTools: (Math.min(3, Math.max(1, f.spadeCostTools))) as 1 | 2 | 3,
      innovationsOwnedCount: Math.min(3, Math.max(0, f.innovationsOwnedCount)),
      homeTerrainId: startingPool.value.homeTerrainId,
    },
    boardState: {
      hasPalaceBuilt: false,
      workshopsOnBoard: 2,
      guildsOnBoard: 1,
      schoolsOnBoard: 0,
      hasAdjacentOpponent: true,
      cheapestOpenHexSpades: (Math.min(3, wheelDistance.value)) as 0 | 1 | 2 | 3,
      canFoundCityWithBuild: false,
      contestedPowerAction: true,
      powerActionsAvailable: { spades2: true, spades1: true, tools2: true, coins7: true, bridge: true },
      passBonusVpEstimate: 2,
      scienceMajorityGap1: false,
      networkMajorityContested: false,
      roundBonusCardId: roundBonusCardId.value || undefined,
      roundBonusActionUsed: false,
    },
  }).bestMove;
});

function appendRecommendedStep() {
  const move = nextRecommendedMove.value;
  if (!move) return;
  switch (move.actionId) {
    case 'power_spades_2_build':
      addStep({ type: 'power_action', powerCost: 6, rewardFreeSpades: 2, label: 'Ação 6P: 2 Pás Grátis' });
      break;
    case 'power_spades_1_build':
      addStep({ type: 'power_action', powerCost: 4, rewardFreeSpades: 1, label: 'Ação 4P: 1 Pá Grátis' });
      break;
    case 'power_tools_2':
      addStep({ type: 'power_action', powerCost: 4, rewardTools: 2, label: 'Ação 4P: +2 Ferr.' });
      break;
    case 'power_coins_7':
      addStep({ type: 'power_action', powerCost: 4, rewardCoins: 7, label: 'Ação 4P: +7 Moedas' });
      break;
    case 'upgrade_palace':
      addStep({ type: 'upgrade_palace' });
      break;
    case 'upgrade_school':
      addStep({ type: 'upgrade_school' });
      break;
    case 'upgrade_university':
      addStep({ type: 'upgrade_university' });
      break;
    case 'upgrade_guild':
      addStep({ type: 'upgrade_guild', hasAdjacentOpponent: true });
      break;
    case 'develop_innovation':
      addStep({ type: 'develop_innovation' });
      break;
    case 'advance_terraforming':
      addStep({ type: 'advance_track', track: 'terraforming' });
      break;
    case 'send_scholar':
      addStep({ type: 'send_scholar' });
      break;
    default:
      addStep({ type: 'terraform_build', targetTerrainId: wheelTo.value, freeSpades: 0 });
  }
}

function addStep(step: Omit<RoundActionStep, 'id'>) {
  steps.value.push({
    ...step,
    id: `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  });
}

function removeStep(id: string) {
  steps.value = steps.value.filter((s) => s.id !== id);
}

function clearSteps() {
  steps.value = [];
}
</script>

<template>
  <div class="grid">
    <!-- Top row: Power cycle + Terrain Wheel -->
    <div class="grid grid-2">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Tigelas de Poder & Queima</h2>
          <span class="badge badge-purple">
            Máx. imediato (c/ queima): {{ powerResult.maxImmediatelySpendable }}P
          </span>
        </div>

        <div class="bowl-grid">
          <div class="bowl">
            <div class="muted">Tigela I</div>
            <div class="bowl-value">{{ powerResult.finalBowl1 }}</div>
            <input v-model.number="quickPower.bowl1" type="number" min="0" class="input" style="text-align: center" />
          </div>
          <div class="bowl">
            <div class="muted">Tigela II</div>
            <div class="bowl-value">{{ powerResult.finalBowl2 }}</div>
            <input v-model.number="quickPower.bowl2" type="number" min="0" class="input" style="text-align: center" />
          </div>
          <div class="bowl" style="border-color: var(--power)">
            <div class="muted">Tigela III</div>
            <div class="bowl-value">{{ powerResult.finalBowl3 }}</div>
            <input v-model.number="quickPower.bowl3" type="number" min="0" class="input" style="text-align: center" />
          </div>
        </div>

        <div class="grid grid-3" style="margin-top: 12px">
          <div class="field">
            <label>Ganho Passivo</label>
            <input v-model.number="quickPower.passiveGain" type="number" min="0" max="12" class="input" />
          </div>
          <div class="field">
            <label>Queimar (II→III)</label>
            <input v-model.number="quickPower.burnCount" type="number" min="0" max="10" class="input" />
          </div>
          <div class="field">
            <label>Rodada Atual</label>
            <select v-model.number="quickPower.round" class="select">
              <option v-for="r in 6" :key="r" :value="r">R{{ r }}</option>
            </select>
          </div>
        </div>

        <div class="row" style="margin-top: 10px">
          <span class="badge badge-purple">Ganho efetivo: +{{ powerResult.actualPassiveGain }}P</span>
          <span class="badge" :class="powerResult.vpCost > 2 ? 'badge-amber' : 'badge-green'">
            Custo: -{{ powerResult.vpCost }} PV
          </span>
          <span v-if="powerResult.burnInvalid" class="badge badge-red">Queima excedeu Tigela II!</span>
        </div>

        <p class="muted" style="margin: 10px 0 0">{{ leechRecommendation }}</p>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Roda de Terraformação (7 Terrenos)</h2>
          <span class="badge badge-amber">{{ wheelDistance }} pá(s)</span>
        </div>

        <div class="field" style="margin-bottom: 10px">
          <label>Seu Terreno Natal</label>
          <div class="wheel-grid">
            <button
              v-for="t in store.catalog?.terrains"
              :key="'from-' + t.id"
              class="terrain-chip"
              :class="{ active: wheelFrom === t.id }"
              @click="wheelFrom = t.id"
            >
              <span class="terrain-dot" :style="{ backgroundColor: t.hexColor }"></span>
              {{ t.namePt }}
            </button>
          </div>
        </div>

        <div class="field" style="margin-bottom: 12px">
          <label>Hexágono Alvo</label>
          <div class="wheel-grid">
            <button
              v-for="t in store.catalog?.terrains"
              :key="'to-' + t.id"
              class="terrain-chip"
              :class="{ active: wheelTo === t.id }"
              @click="wheelTo = t.id"
            >
              <span class="terrain-dot" :style="{ backgroundColor: t.hexColor }"></span>
              {{ t.namePt }}
            </button>
          </div>
        </div>

        <div class="grid grid-3">
          <div class="pillar-card pillar-red">
            <div class="pillar-label">Pá 3 Ferr. (Base)</div>
            <strong class="pillar-val">{{ wheelDistance * 3 }}F</strong>
          </div>
          <div class="pillar-card pillar-amber">
            <div class="pillar-label">Pá 2 Ferr. (Nv.2)</div>
            <strong class="pillar-val">{{ wheelDistance * 2 }}F</strong>
          </div>
          <div class="pillar-card pillar-green">
            <div class="pillar-label">Pá 1 Ferr. (Nv.3)</div>
            <strong class="pillar-val">{{ wheelDistance }}F</strong>
          </div>
        </div>

        <p class="muted" style="margin: 10px 0 0">
          Ordem oficial horária: Planície → Pântano → Lago → Floresta → Montanha → Terra Devastada → Deserto.
        </p>
      </div>
    </div>

    <!-- Round Action Sequencer -->
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Simulador de Rodada & Conversões Livres Automáticas</h2>
        <button class="btn btn-sm" @click="clearSteps">Limpar Fila</button>
      </div>

      <!-- Starting pool -->
      <div class="grid grid-4" style="margin-bottom: 14px">
        <div class="field">
          <label>Moedas</label>
          <input v-model.number="startingPool.coins" type="number" class="input" />
        </div>
        <div class="field">
          <label>Ferramentas</label>
          <input v-model.number="startingPool.tools" type="number" class="input" />
        </div>
        <div class="field">
          <label>Estudiosos</label>
          <input v-model.number="startingPool.scholars" type="number" class="input" />
        </div>
        <div class="field">
          <label>Livros</label>
          <input v-model.number="startingPool.books" type="number" class="input" />
        </div>
        <div class="field">
          <label>Poder Tigela I / II / III</label>
          <div class="row" style="flex-wrap: nowrap; gap: 4px">
            <input v-model.number="startingPool.bowl1" type="number" class="input" title="Tigela I" />
            <input v-model.number="startingPool.bowl2" type="number" class="input" title="Tigela II" />
            <input v-model.number="startingPool.bowl3" type="number" class="input" title="Tigela III" />
          </div>
        </div>
        <div class="field">
          <label>Custo da Pá (Ferr.)</label>
          <select v-model.number="startingPool.spadeCostTools" class="select">
            <option :value="3">3 Ferramentas (Inicial)</option>
            <option :value="2">2 Ferramentas</option>
            <option :value="1">1 Ferramenta</option>
          </select>
        </div>
        <div class="field">
          <label>Inovações já compradas</label>
          <select v-model.number="startingPool.innovationsOwnedCount" class="select">
            <option :value="0">0 (próxima: 5 livros)</option>
            <option :value="1">1 (próxima: 6 livros)</option>
            <option :value="2">2 (próxima: 7 livros)</option>
          </select>
        </div>
        <div class="field">
          <label>Terreno Natal</label>
          <select v-model="startingPool.homeTerrainId" class="select">
            <option v-for="t in store.catalog?.terrains" :key="t.id" :value="t.id">
              {{ t.namePt }}
            </option>
          </select>
        </div>
        <div class="field" style="grid-column: span 2">
          <label>Bônus da Rodada Ativo</label>
          <select v-model="roundBonusCardId" class="select">
            <option value="">Nenhum</option>
            <option v-for="bc in store.catalog?.bonusCards" :key="bc.id" :value="bc.id">
              {{ bc.namePt }}
            </option>
          </select>
        </div>
      </div>

      <!-- Quick add buttons -->
      <div class="row" style="margin-bottom: 14px">
        <button class="btn btn-sm" @click="addStep({ type: 'terraform_build', targetTerrainId: wheelTo, freeSpades: 0 })">
          + Terraformar ({{ store.getTerrain(wheelTo)?.namePt }}) + Oficina
        </button>
        <button class="btn btn-sm" @click="addStep({ type: 'upgrade_guild', hasAdjacentOpponent: true })">
          + Guilda c/ vizinho (2F+3$)
        </button>
        <button class="btn btn-sm" @click="addStep({ type: 'upgrade_guild', hasAdjacentOpponent: false })">
          + Guilda s/ vizinho (2F+6$)
        </button>
        <button class="btn btn-sm" @click="addStep({ type: 'upgrade_school' })">
          + Escola (3F+5$)
        </button>
        <button class="btn btn-sm" @click="addStep({ type: 'upgrade_palace' })">
          + Palácio (4F+6$)
        </button>
        <button class="btn btn-sm" @click="addStep({ type: 'upgrade_university' })">
          + Universidade (3F+8$)
        </button>
        <button class="btn btn-sm" @click="addStep({ type: 'develop_innovation' })">
          + Desenvolver Inovação
        </button>
        <button class="btn btn-power btn-sm" @click="addStep({ type: 'power_action', powerCost: 4, rewardTools: 2, label: 'Ação Poder: +2 Ferr.' })">
          + 4P → 2 Ferr.
        </button>
        <button class="btn btn-power btn-sm" @click="addStep({ type: 'power_action', powerCost: 4, rewardCoins: 7, label: 'Ação Poder: +7 Moedas' })">
          + 4P → 7 Moedas
        </button>
        <button class="btn btn-power btn-sm" @click="addStep({ type: 'power_action', powerCost: 6, rewardFreeSpades: 2, label: 'Ação Poder: 2 Pás Grátis' })">
          + 6P → 2 Pás
        </button>
        <button class="btn btn-sm" @click="addStep({ type: 'send_scholar' })">
          + Enviar Estudioso
        </button>
        <button class="btn btn-sm" @click="addStep({ type: 'advance_track', track: 'terraforming' })">
          + Avançar Pá
        </button>
        <button class="btn btn-sm" @click="addStep({ type: 'passive_power', gain: 3 })">
          + Leech +3P
        </button>
      </div>

      <!-- Feasibility Banner -->
      <div
        class="banner"
        :class="
          planResult.isFeasibleDirectly
            ? 'banner-success'
            : planResult.isFeasibleWithConversions
              ? 'banner-warning'
              : 'banner-danger'
        "
        style="margin-bottom: 14px"
      >
        <strong v-if="planResult.isFeasibleDirectly">
          ✅ Plano viável diretamente sem precisar de conversões livres!
        </strong>
        <strong v-else-if="planResult.isFeasibleWithConversions">
          ⚡ Viável usando conversões livres / queima de poder:
        </strong>
        <strong v-else>
          ❌ Recursos insuficientes mesmo após todas as conversões livres possíveis.
        </strong>
        <ul v-if="planResult.conversionSuggestions.length" style="margin: 6px 0 0; padding-left: 18px">
          <li v-for="(sug, i) in planResult.conversionSuggestions" :key="i">{{ sug }}</li>
        </ul>
      </div>

      <!-- Final resources bar -->
      <div class="row" style="margin-bottom: 12px">
        <span class="badge" :class="planResult.finalResources.coins < 0 ? 'badge-red' : ''">
          Moedas finais: {{ planResult.finalResources.coins }}
        </span>
        <span class="badge" :class="planResult.finalResources.tools < 0 ? 'badge-red' : ''">
          Ferramentas finais: {{ planResult.finalResources.tools }}
        </span>
        <span class="badge" :class="planResult.finalResources.scholars < 0 ? 'badge-red' : ''">
          Estudiosos finais: {{ planResult.finalResources.scholars }}
        </span>
        <span class="badge" :class="planResult.finalResources.books < 0 ? 'badge-red' : ''">
          Livros finais: {{ planResult.finalResources.books }}
        </span>
        <span class="badge badge-purple">
          Poder I/II/III: {{ planResult.finalResources.bowl1 }}/{{ planResult.finalResources.bowl2 }}/{{ planResult.finalResources.bowl3 }}
        </span>
        <span v-if="planResult.totalVpLeechCost > 0" class="badge badge-amber">
          Leech: -{{ planResult.totalVpLeechCost }} PV
        </span>
      </div>

      <!-- Recommended next step banner -->
      <div
        v-if="nextRecommendedMove"
        class="banner"
        style="margin-bottom: 12px; border-color: rgba(168, 85, 247, 0.55); background: rgba(168, 85, 247, 0.1)"
      >
        <div class="between">
          <div>
            <strong>💡 Próximo Passo Recomendado: {{ nextRecommendedMove.title }}</strong>
            <span class="badge badge-green" style="margin-left: 8px">+{{ nextRecommendedMove.totalScoreVpEq }} PV eq.</span>
            <p class="muted" style="margin: 4px 0 0; color: #e2e8f0">
              {{ nextRecommendedMove.whyBestSummary }}
            </p>
          </div>
          <button
            v-if="nextRecommendedMove.actionId !== 'pass_round'"
            class="btn btn-power btn-sm"
            @click="appendRecommendedStep"
          >
            + Adicionar à fila
          </button>
        </div>
      </div>

      <!-- Step ledger table -->
      <div v-if="planResult.stepLedger.length > 0" class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Ação</th>
              <th>Resumo</th>
              <th>Moedas</th>
              <th>Ferr.</th>
              <th>Estud.</th>
              <th>Livros</th>
              <th>P (I/II/III)</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(entry, idx) in planResult.stepLedger" :key="entry.stepId">
              <td>{{ idx + 1 }}</td>
              <td>
                <strong>{{ entry.label }}</strong>
                <div v-for="w in entry.warnings" :key="w" style="color: #fde68a; font-size: 11px">
                  ⚠ {{ w }}
                </div>
              </td>
              <td class="muted">{{ entry.summary }}</td>
              <td :style="{ color: entry.snapshot.coins < 0 ? '#fca5a5' : '' }">{{ entry.snapshot.coins }}</td>
              <td :style="{ color: entry.snapshot.tools < 0 ? '#fca5a5' : '' }">{{ entry.snapshot.tools }}</td>
              <td :style="{ color: entry.snapshot.scholars < 0 ? '#fca5a5' : '' }">{{ entry.snapshot.scholars }}</td>
              <td :style="{ color: entry.snapshot.books < 0 ? '#fca5a5' : '' }">{{ entry.snapshot.books }}</td>
              <td>{{ entry.snapshot.bowl1 }}/{{ entry.snapshot.bowl2 }}/{{ entry.snapshot.bowl3 }}</td>
              <td>
                <button class="btn btn-sm" @click="removeStep(entry.stepId)">✕</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="muted" style="margin: 0">
        Adicione ações acima para simular a viabilidade da sua rodada passo a passo.
      </p>
    </div>
  </div>
</template>
