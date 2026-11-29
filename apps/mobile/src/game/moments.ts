import type { GameEvent } from '@outrank/shared';
import type { LiveView } from '../useGame';
import { people } from './helpers';
import { sfx, SUSPENSE_MS } from './sound';
import type { SuspenseMoment } from './Suspense';

/** What just happened that every screen reacts to (phones and the TV alike). */
export interface Moments {
  /** Wild or Streak played: the power-up burst. */
  burst: { card: 'wild' | 'streak'; playerId: string; name: string; mult: number } | null;
  /** Answer #10, #11 or #12: the 7-second suspense moment (key filled in by the screen). */
  high: Omit<SuspenseMoment, 'key'> | null;
  /** Any other correct answer (#1-#9) / a wrong answer: who gave it. */
  correct: string | null;
  wrong: string | null;
}

type Ev = GameEvent & Record<string, any>;

export function readMoments(events: GameEvent[], view: LiveView): Moments {
  const p = people(view);
  const find = (type: string) => events.find((e) => e.type === type) as Ev | undefined;
  const played = events.find((e) => e.type === 'card_activated' && ((e as Ev).card === 'wild' || (e as Ev).card === 'streak')) as Ev | undefined;
  const confirmed = find('answer_confirmed');
  const high = confirmed && confirmed.rank >= 10 ? confirmed : undefined;
  const combo = find('combo_11_12');
  const positive = !!combo || (high?.points ?? 0) > 0;
  return {
    burst: played ? { card: played.card, playerId: played.playerId, name: p.name(played.playerId), mult: view.wildMultiplier } : null,
    high: high ? {
      playerId: high.playerId, name: p.name(high.playerId), tint: p.tint(high.playerId), emoji: p.emoji(high.playerId) ?? undefined,
      rank: high.rank, points: combo ? combo.points : high.points, positive, combo: !!combo,
      // for the result screen: the answer, the score after it, and who plays next
      answer: view.round?.slots.find((x) => x.rank === high.rank)?.text ?? null,
      scoreAfter: view.leaderboard.find((r) => r.id === high.playerId)?.score ?? 0,
      gained: (high.points ?? 0) + (combo ? combo.points : 0),
      nextName: view.round?.turn && view.round.turn.playerId !== high.playerId ? p.name(view.round.turn.playerId) : null,
    } : null,
    correct: confirmed && !high ? confirmed.playerId : null,
    wrong: find('answer_rejected')?.playerId ?? null,
  };
}

/** The sounds for these moments. `loud(playerId)` says whether this screen should make noise. */
export function playMoments(m: Moments, loud: (playerId?: string) => boolean) {
  if (m.burst?.card === 'wild' && loud(m.burst.playerId)) sfx('wild', 0.85);
  if (m.high) {
    if (loud(m.high.playerId)) {
      sfx('suspense', 0.85);
      const end = m.high.positive ? 'win' : 'fail';
      setTimeout(() => sfx(end, 0.85), SUSPENSE_MS);
    }
    return;
  }
  if (m.correct && loud(m.correct)) sfx('correct', 0.8);
  else if (m.wrong && loud(m.wrong)) sfx('wrong', 0.8);
}
