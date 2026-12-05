import { BOARD_GROUPS, LEADERBOARD_SCOPES, LeaderboardError, rankEntries,
  type BoardGroup, type LeaderboardScope, type LeaderboardTransport, type RankedLeaderboardEntry } from './leaderboard.ts';

export interface LeaderboardState {
  phase: 'disabled' | 'idle' | 'loading' | 'ready' | 'error';
  entries: RankedLeaderboardEntry[];
  message: string;
  generation: number;
}

/** Requests commit independently; a superseded response cannot mutate either scope. */
export class LeaderboardStore {
  readonly states: Record<LeaderboardScope, Record<BoardGroup, LeaderboardState>>;
  private readonly transport: LeaderboardTransport | null;
  constructor(transport: LeaderboardTransport | null) {
    this.transport = transport;
    const state = (): LeaderboardState => ({ phase: transport ? 'idle' : 'disabled', entries: [], message: '', generation: 0 });
    this.states = { national: { protector: state(), manipulator: state() }, hafs: { protector: state(), manipulator: state() } };
  }
  async refresh(changed: () => void): Promise<void> {
    const transport = this.transport;
    if (!transport) return;
    await Promise.allSettled(LEADERBOARD_SCOPES.flatMap(scope => BOARD_GROUPS.map(async boardGroup => {
      const state = this.states[scope][boardGroup];
      const generation = ++state.generation;
      state.phase = 'loading'; state.message = ''; changed();
      try {
        const entries = await transport.list({ scope, boardGroup });
        if (generation !== state.generation) return;
        state.entries = rankEntries(entries);
        state.phase = 'ready';
      } catch (error) {
        if (generation !== state.generation) return;
        state.phase = 'error';
        state.message = error instanceof LeaderboardError ? error.message : '기록판을 불러오지 못했어요. 다시 시도해 주세요.';
      }
      changed();
    })));
  }
}

export function leaderboardStateText(state: LeaderboardState): string {
  if (state.phase === 'disabled') return '공개 기록판에 연결할 수 없어요. 내 최고 기록은 이 브라우저에 저장해요.';
  if (state.phase === 'idle') return '기록판을 준비하고 있어요.';
  if (state.phase === 'loading') return state.entries.length ? '새 기록을 불러올 때까지 이전 결과를 보여 줘요.' : '기록판을 불러오고 있어요.';
  if (state.phase === 'error') return state.message + (state.entries.length ? ' 이전 결과를 표시해요.' : '');
  return '';
}
