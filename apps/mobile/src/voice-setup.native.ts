// Phones: LiveKit needs WebRTC set up once, and the phone's audio switched to "call" mode while in voice.
// In Expo Go (quick testing over Wi-Fi) LiveKit's native part is missing, so voice is simply off there.
import Constants, { ExecutionEnvironment } from 'expo-constants';

type LiveKit = typeof import('@livekit/react-native');
let lk: LiveKit | null = null;
if (Constants.executionEnvironment !== ExecutionEnvironment.StoreClient) {
  try { lk = require('@livekit/react-native'); } catch { lk = null; }
}

let ready = false;
export function prepareVoice() {
  if (ready || !lk) return;
  lk.registerGlobals();
  ready = true;
}
export const startVoiceAudio = async () => { await lk?.AudioSession.startAudioSession(); };
export const stopVoiceAudio = async () => { await lk?.AudioSession.stopAudioSession(); };
/** Phones play the other players' voices by themselves. */
export const playRemoteAudio = (_track: { attach: () => unknown }) => () => {};

// Microphone permission: ask with the phone's own prompt; once the phone stops asking ("don't ask
// again" / denied on iPhone), the only way is the app's page in Settings, which we open directly.
import { Linking } from 'react-native';
import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
export type MicPermission = 'granted' | 'ask' | 'blocked';
const read = (r: { granted: boolean; canAskAgain: boolean }): MicPermission => (r.granted ? 'granted' : r.canAskAgain ? 'ask' : 'blocked');
export const checkMic = async (): Promise<MicPermission> => read(await getRecordingPermissionsAsync());
export const askMic = async (): Promise<MicPermission> => read(await requestRecordingPermissionsAsync());
/** Opens this app's page in the phone's Settings. */
export const openMicSettings = (): boolean => { Linking.openSettings().catch(() => {}); return true; };
