# Era da Inovação — BGA Companion (Full-Stack)

Aplicação web full-stack para auxiliar partidas de **Terra Mystica: Era da Inovação** (*Age of Innovation*) no **Board Game Arena**, tanto em **Tempo Real** quanto em **Assíncrono / por turnos**.

## Módulos

1. **Partidas Ativas:** Controle múltiplas mesas do BGA simultaneamente com link direto para a mesa, checklist de metas por rodada (R1–R6), peças de pontuação de rodada, inovações-alvo e anotações.
2. **Simulador de Rodada & Poder:** Simulação das 3 tigelas de Poder (ganho passivo com custo de PV e queima II→III), Roda de Terraformação dos 7 terrenos e sequenciador de ações com **solucionador automático de conversões livres**.
3. **Assistente de Draft & Catálogo:** Avaliador de sinergia entre Facção, Terreno, Palácio, Pontuações de Rodada (R1–R6), Inovações disponíveis e disputa de vizinhos na Roda de Terrenos — além de catálogo pesquisável das **12 Facções**, **17 Palácios** e **18 Inovações**.
4. **Projeção de Pontuação Final:** Cálculo oficial em tempo real de maiorias nas **4 Trilhas de Ciência (`8/4/2`)**, **Maior Rede (`18/12/6`)**, empates, exclusão de nível 0, sobras (`1 PV / 5 moedas eq.`) e **Consultor de Swing Final**.
5. **Diário & Estatísticas:** Histórico de partidas concluídas, taxa de vitória, média/recorde de PV, comparativo Assíncrono vs Tempo Real, desempenho por Facção/Terreno/Palácio e exportação de backup em JSON.

## Stack

- **Frontend:** Vue 3 + TypeScript + Pinia + Vite (`5175` dev / `8084` Docker)
- **Backend:** Node.js + Express + TypeScript + Zod + Vitest (`4300`)
- **Banco de Dados:** PostgreSQL 16 via Docker (`5435`) — com fallback automático em JSON local (`backend/data/matches.json`) quando `DATABASE_URL` não está definida no modo dev local.

## Como Executar

### Opção 1 — Docker Compose (PostgreSQL + API + Web)

```bash
docker-compose up --build
```

- Frontend: `http://localhost:8084`
- Backend API: `http://localhost:4300/api/health`
- PostgreSQL: `localhost:5435`

### Opção 2 — Desenvolvimento Local (sem precisar subir Postgres)

Terminal 1 (Backend):
```bash
cd backend
npm install
npm run dev
```

Terminal 2 (Frontend):
```bash
cd frontend
npm install
npm run dev
```

Acesse `http://localhost:5175`.

## Testes & Build

```bash
cd backend
npm run typecheck
npm test
npm run build

cd ../frontend
npm run build
```
