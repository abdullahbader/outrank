import type { GameEvent } from '@outrank/shared';
import type { LiveView } from '../useGame';

/** Web: no second screen to cast to (the TV link is used instead). See Cast.native.tsx. */
export function Cast(_: { view: LiveView; events: { id: number; events: GameEvent[] } }) {
  return null;
}
