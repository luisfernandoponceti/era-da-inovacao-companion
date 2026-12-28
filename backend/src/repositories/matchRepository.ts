import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { FACTIONS, PALACES, TERRAINS } from '../domain/gameCatalog.js';
import type {
  ComboStatEntry,
  GroupStatEntry,
  MatchRecord,
  MatchStats,
} from '../domain/types.js';
import { buildEmptyRoundPlans, createSeedMatches } from './seedData.js';

export type CreateMatchInput = Omit<MatchRecord, 'id' | 'createdAt' | 'updatedAt' | 'roundPlans'> & {
  roundPlans?: MatchRecord['roundPlans'];
};

export type UpdateMatchInput = Partial<CreateMatchInput>;

export interface MatchRepository {
  init(): Promise<void>;
  list(filters?: { status?: string; mode?: string }): Promise<MatchRecord[]>;
  getById(id: string): Promise<MatchRecord | null>;
  create(input: CreateMatchInput): Promise<MatchRecord>;
  update(id: string, input: UpdateMatchInput): Promise<MatchRecord | null>;
  delete(id: string): Promise<boolean>;
  getStats(): Promise<MatchStats>;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function computeMatchStats(matches: MatchRecord[]): MatchStats {
  const activeCount = matches.filter((m) => m.status === 'active').length;
  const completed = matches.filter((m) => m.status === 'completed');
  const completedCount = completed.length;
  const winsCount = completed.filter((m) => m.placement === 1).length;
  const winRate = completedCount > 0 ? round1((winsCount / completedCount) * 100) : 0;

  const vps = completed.map((m) => m.finalVp).filter((v): v is number => typeof v === 'number');
  const avgVp = vps.length > 0 ? round1(vps.reduce((a, b) => a + b, 0) / vps.length) : 0;
  const bestVp = vps.length > 0 ? Math.max(...vps) : 0;

  const summarizeMode = (mode: 'async' | 'realtime') => {
    const subset = completed.filter((m) => m.mode === mode);
    const wins = subset.filter((m) => m.placement === 1).length;
    const subVps = subset.map((m) => m.finalVp).filter((v): v is number => typeof v === 'number');
    return {
      matches: subset.length,
      wins,
      winRate: subset.length > 0 ? round1((wins / subset.length) * 100) : 0,
      avgVp: subVps.length > 0 ? round1(subVps.reduce((a, b) => a + b, 0) / subVps.length) : 0,
    };
  };

  const groupBy = (
    keyFn: (m: MatchRecord) => string,
    nameFn: (id: string) => string
  ): GroupStatEntry[] => {
    const map = new Map<string, MatchRecord[]>();
    for (const m of completed) {
      const k = keyFn(m);
      const list = map.get(k) ?? [];
      list.push(m);
      map.set(k, list);
    }
    return [...map.entries()]
      .map(([id, list]) => {
        const wins = list.filter((m) => m.placement === 1).length;
        const lvps = list.map((m) => m.finalVp).filter((v): v is number => typeof v === 'number');
        return {
          id,
          name: nameFn(id),
          matches: list.length,
          wins,
          winRate: round1((wins / list.length) * 100),
          avgVp: lvps.length > 0 ? round1(lvps.reduce((a, b) => a + b, 0) / lvps.length) : 0,
          bestVp: lvps.length > 0 ? Math.max(...lvps) : 0,
        };
      })
      .sort((a, b) => b.avgVp - a.avgVp || b.winRate - a.winRate);
  };

  const comboMap = new Map<string, MatchRecord[]>();
  for (const m of completed) {
    const key = `${m.factionId}|${m.terrainId}|${m.palaceId}`;
    const list = comboMap.get(key) ?? [];
    list.push(m);
    comboMap.set(key, list);
  }
  const topCombos: ComboStatEntry[] = [...comboMap.entries()]
    .map(([key, list]) => {
      const m0 = list[0];
      const wins = list.filter((m) => m.placement === 1).length;
      const lvps = list.map((m) => m.finalVp).filter((v): v is number => typeof v === 'number');
      const fName = FACTIONS.find((f) => f.id === m0.factionId)?.namePt ?? m0.factionId;
      const tName = TERRAINS.find((t) => t.id === m0.terrainId)?.namePt ?? m0.terrainId;
      const pName = PALACES.find((p) => p.id === m0.palaceId)?.namePt ?? m0.palaceId;
      return {
        key,
        factionId: m0.factionId,
        terrainId: m0.terrainId,
        palaceId: m0.palaceId,
        label: `${fName} + ${tName} + ${pName.split('—')[0].trim()}`,
        matches: list.length,
        wins,
        winRate: round1((wins / list.length) * 100),
        avgVp: lvps.length > 0 ? round1(lvps.reduce((a, b) => a + b, 0) / lvps.length) : 0,
      };
    })
    .sort((a, b) => b.avgVp - a.avgVp)
    .slice(0, 8);

  return {
    totalMatches: matches.length,
    activeCount,
    completedCount,
    winsCount,
    winRate,
    avgVp,
    bestVp,
    byMode: {
      async: summarizeMode('async'),
      realtime: summarizeMode('realtime'),
    },
    byFaction: groupBy(
      (m) => m.factionId,
      (id) => FACTIONS.find((f) => f.id === id)?.namePt ?? id
    ),
    byTerrain: groupBy(
      (m) => m.terrainId,
      (id) => TERRAINS.find((t) => t.id === id)?.namePt ?? id
    ),
    byPalace: groupBy(
      (m) => m.palaceId,
      (id) => PALACES.find((p) => p.id === id)?.namePt ?? id
    ),
    topCombos,
  };
}

function applyFilters(matches: MatchRecord[], filters?: { status?: string; mode?: string }): MatchRecord[] {
  return [...matches]
    .filter((m) => (filters?.status ? m.status === filters.status : true))
    .filter((m) => (filters?.mode ? m.mode === filters.mode : true))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export class InMemoryMatchRepository implements MatchRepository {
  private items: MatchRecord[] = [];
  private readonly seed: boolean;

  constructor(seed = true) {
    this.seed = seed;
  }

  async init(): Promise<void> {
    this.items = this.seed ? createSeedMatches() : [];
  }

  async list(filters?: { status?: string; mode?: string }): Promise<MatchRecord[]> {
    return applyFilters(this.items, filters);
  }

  async getById(id: string): Promise<MatchRecord | null> {
    return this.items.find((m) => m.id === id) ?? null;
  }

  async create(input: CreateMatchInput): Promise<MatchRecord> {
    const now = new Date().toISOString();
    const record: MatchRecord = {
      ...input,
      id: crypto.randomUUID(),
      roundPlans: input.roundPlans && input.roundPlans.length > 0 ? input.roundPlans : buildEmptyRoundPlans(),
      createdAt: now,
      updatedAt: now,
    };
    this.items.push(record);
    return record;
  }

  async update(id: string, input: UpdateMatchInput): Promise<MatchRecord | null> {
    const idx = this.items.findIndex((m) => m.id === id);
    if (idx === -1) return null;
    const current = this.items[idx];
    const updated: MatchRecord = {
      ...current,
      ...input,
      id: current.id,
      roundPlans: input.roundPlans ?? current.roundPlans,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };
    this.items[idx] = updated;
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    const initialLen = this.items.length;
    this.items = this.items.filter((m) => m.id !== id);
    return this.items.length < initialLen;
  }

  async getStats(): Promise<MatchStats> {
    return computeMatchStats(this.items);
  }
}

export class JsonFileMatchRepository extends InMemoryMatchRepository {
  private readonly filePath: string;

  constructor(filePath: string) {
    super(false);
    this.filePath = filePath;
  }

  override async init(): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as MatchRecord[];
      if (Array.isArray(parsed)) {
        (this as unknown as { items: MatchRecord[] }).items = parsed;
        return;
      }
    } catch {
      // Seed file if it doesn't exist yet
    }
    const seeded = createSeedMatches();
    (this as unknown as { items: MatchRecord[] }).items = seeded;
    await this.persist();
  }

  private async persist(): Promise<void> {
    const items = (this as unknown as { items: MatchRecord[] }).items;
    await fs.writeFile(this.filePath, JSON.stringify(items, null, 2), 'utf-8');
  }

  override async create(input: CreateMatchInput): Promise<MatchRecord> {
    const created = await super.create(input);
    await this.persist();
    return created;
  }

  override async update(id: string, input: UpdateMatchInput): Promise<MatchRecord | null> {
    const updated = await super.update(id, input);
    if (updated) await this.persist();
    return updated;
  }

  override async delete(id: string): Promise<boolean> {
    const ok = await super.delete(id);
    if (ok) await this.persist();
    return ok;
  }
}

const { Pool } = pg;

interface MatchRow {
  id: string;
  title: string;
  bga_table_id: string;
  mode: 'async' | 'realtime';
  status: 'active' | 'completed';
  player_count: number;
  current_round: number;
  faction_id: string;
  terrain_id: string;
  palace_id: string;
  round_scoring_ids: string[];
  target_innovation_ids: string[];
  round_plans: MatchRecord['roundPlans'];
  general_notes: string;
  endgame_snapshot: MatchRecord['endgameSnapshot'];
  live_state: MatchRecord['liveState'];
  final_vp: number | null;
  placement: number | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function rowToRecord(row: MatchRow): MatchRecord {
  return {
    id: row.id,
    title: row.title,
    bgaTableId: row.bga_table_id,
    mode: row.mode,
    status: row.status,
    playerCount: row.player_count,
    currentRound: row.current_round,
    factionId: row.faction_id,
    terrainId: row.terrain_id,
    palaceId: row.palace_id,
    roundScoringIds: row.round_scoring_ids ?? [],
    targetInnovationIds: row.target_innovation_ids ?? [],
    roundPlans: row.round_plans ?? buildEmptyRoundPlans(),
    generalNotes: row.general_notes ?? '',
    endgameSnapshot: row.endgame_snapshot ?? null,
    liveState: row.live_state ?? null,
    finalVp: row.final_vp,
    placement: row.placement,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export class PostgresMatchRepository implements MatchRepository {
  private readonly pool: pg.Pool;

  constructor(databaseUrl: string) {
    this.pool = new Pool({ connectionString: databaseUrl });
  }

  async init(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS matches (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        bga_table_id TEXT NOT NULL DEFAULT '',
        mode TEXT NOT NULL DEFAULT 'async',
        status TEXT NOT NULL DEFAULT 'active',
        player_count INTEGER NOT NULL DEFAULT 4,
        current_round INTEGER NOT NULL DEFAULT 1,
        faction_id TEXT NOT NULL,
        terrain_id TEXT NOT NULL,
        palace_id TEXT NOT NULL,
        round_scoring_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        target_innovation_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        round_plans JSONB NOT NULL DEFAULT '[]'::jsonb,
        general_notes TEXT NOT NULL DEFAULT '',
        endgame_snapshot JSONB,
        live_state JSONB,
        final_vp INTEGER,
        placement INTEGER,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await this.pool.query(`ALTER TABLE matches ADD COLUMN IF NOT EXISTS live_state JSONB;`);

    const countRes = await this.pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM matches');
    if (Number(countRes.rows[0]?.count ?? 0) === 0) {
      const seeds = createSeedMatches();
      for (const m of seeds) {
        await this.insertRecord(m);
      }
    }
  }

  private async insertRecord(m: MatchRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO matches (
        id, title, bga_table_id, mode, status, player_count, current_round,
        faction_id, terrain_id, palace_id, round_scoring_ids, target_innovation_ids,
        round_plans, general_notes, endgame_snapshot, live_state, final_vp, placement, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11::jsonb, $12::jsonb,
        $13::jsonb, $14, $15::jsonb, $16::jsonb, $17, $18, $19, $20
      )`,
      [
        m.id,
        m.title,
        m.bgaTableId,
        m.mode,
        m.status,
        m.playerCount,
        m.currentRound,
        m.factionId,
        m.terrainId,
        m.palaceId,
        JSON.stringify(m.roundScoringIds),
        JSON.stringify(m.targetInnovationIds),
        JSON.stringify(m.roundPlans),
        m.generalNotes,
        m.endgameSnapshot ? JSON.stringify(m.endgameSnapshot) : null,
        m.liveState ? JSON.stringify(m.liveState) : null,
        m.finalVp,
        m.placement,
        m.createdAt,
        m.updatedAt,
      ]
    );
  }

  async list(filters?: { status?: string; mode?: string }): Promise<MatchRecord[]> {
    const res = await this.pool.query<MatchRow>('SELECT * FROM matches ORDER BY updated_at DESC');
    return applyFilters(res.rows.map(rowToRecord), filters);
  }

  async getById(id: string): Promise<MatchRecord | null> {
    const res = await this.pool.query<MatchRow>('SELECT * FROM matches WHERE id = $1', [id]);
    if (res.rows.length === 0) return null;
    return rowToRecord(res.rows[0]);
  }

  async create(input: CreateMatchInput): Promise<MatchRecord> {
    const now = new Date().toISOString();
    const record: MatchRecord = {
      ...input,
      id: crypto.randomUUID(),
      roundPlans: input.roundPlans && input.roundPlans.length > 0 ? input.roundPlans : buildEmptyRoundPlans(),
      createdAt: now,
      updatedAt: now,
    };
    await this.insertRecord(record);
    return record;
  }

  async update(id: string, input: UpdateMatchInput): Promise<MatchRecord | null> {
    const current = await this.getById(id);
    if (!current) return null;
    const updated: MatchRecord = {
      ...current,
      ...input,
      id: current.id,
      roundPlans: input.roundPlans ?? current.roundPlans,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };
    await this.pool.query(
      `UPDATE matches SET
        title = $2, bga_table_id = $3, mode = $4, status = $5,
        player_count = $6, current_round = $7, faction_id = $8, terrain_id = $9,
        palace_id = $10, round_scoring_ids = $11::jsonb, target_innovation_ids = $12::jsonb,
        round_plans = $13::jsonb, general_notes = $14, endgame_snapshot = $15::jsonb,
        live_state = $16::jsonb, final_vp = $17, placement = $18, updated_at = $19
      WHERE id = $1`,
      [
        updated.id,
        updated.title,
        updated.bgaTableId,
        updated.mode,
        updated.status,
        updated.playerCount,
        updated.currentRound,
        updated.factionId,
        updated.terrainId,
        updated.palaceId,
        JSON.stringify(updated.roundScoringIds),
        JSON.stringify(updated.targetInnovationIds),
        JSON.stringify(updated.roundPlans),
        updated.generalNotes,
        updated.endgameSnapshot ? JSON.stringify(updated.endgameSnapshot) : null,
        updated.liveState ? JSON.stringify(updated.liveState) : null,
        updated.finalVp,
        updated.placement,
        updated.updatedAt,
      ]
    );
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    const res = await this.pool.query('DELETE FROM matches WHERE id = $1', [id]);
    return (res.rowCount ?? 0) > 0;
  }

  async getStats(): Promise<MatchStats> {
    const all = await this.list();
    return computeMatchStats(all);
  }
}
