import type { GameEvent } from '@outrank/shared';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import type { ComponentType } from 'react';
import { tvViewOf } from '../tv';
import type { LiveView } from '../useGame';
import { TvScreen } from './TvScreen';

// The casting package is native code: it is in the installed app (APK / App Store build) but not in
// Expo Go, so it is loaded only when it can be.
type Screens = Record<string, { width: number; height: number }>;
let ext: { default: ComponentType<{ screen?: string; style?: object; children?: React.ReactNode }>; useExternalDisplay: () => Screens } | null = null;
if (Constants.executionEnvironment !== ExecutionEnvironment.StoreClient) {
  try { ext = require('react-native-external-display'); } catch { ext = null; }
}

/**
 * Casting from the host's phone (AirPlay, HDMI, Miracast): when the phone has a second screen, the
 * TV gets its own picture (the same one as the TV link), not the host screen. Works offline.
 * Sounds come from the phone, which plays them anyway, so the TV picture stays silent.
 */
export function Cast(props: { view: LiveView; events: { id: number; events: GameEvent[] } }) {
  if (!ext || props.view.role !== 'host') return null;
  return <CastInner {...props} />;
}

function CastInner({ view, events }: { view: LiveView; events: { id: number; events: GameEvent[] } }) {
  const screens = ext!.useExternalDisplay();
  const id = Object.keys(screens)[0];
  if (!id) return null;
  const ExternalDisplay = ext!.default;
  const s = screens[id];
  return (
    <ExternalDisplay screen={id} style={{ flex: 1 }}>
      <TvScreen view={tvViewOf(view)} events={events} size={{ width: s.width, height: s.height }} silent />
    </ExternalDisplay>
  );
}
