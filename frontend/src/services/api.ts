import type {
  DraftAnalysisResult,
  DraftCandidate,
  GameCatalog,
  MatchRecord,
  MatchStats,
} from '../types/game';

const BASE = '/api';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: `Erro HTTP ${res.status}` }));
    throw new Error(errBody.error || `Erro HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  getCatalog(): Promise<GameCatalog> {
    return request<GameCatalog>('/catalog');
  },
  listMatches(params?: { status?: string; mode?: string }): Promise<MatchRecord[]> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.mode) qs.set('mode', params.mode);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<MatchRecord[]>(`/matches${suffix}`);
  },
  createMatch(payload: Partial<MatchRecord>): Promise<MatchRecord> {
    return request<MatchRecord>('/matches', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateMatch(id: string, payload: Partial<MatchRecord>): Promise<MatchRecord> {
    return request<MatchRecord>(`/matches/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  deleteMatch(id: string): Promise<void> {
    return request<void>(`/matches/${id}`, { method: 'DELETE' });
  },
  getStats(): Promise<MatchStats> {
    return request<MatchStats>('/matches/stats');
  },
  analyzeDraft(payload: {
    candidates: DraftCandidate[];
    roundScoringIds: string[];
    availableInnovationIds: string[];
    opponentTerrainIds: string[];
    playerCount: number;
  }): Promise<DraftAnalysisResult> {
    return request<DraftAnalysisResult>('/tools/draft-analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
