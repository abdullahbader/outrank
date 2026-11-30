// Phones: LiveKit needs WebRTC set up once, and the phone's audio switched to "call" mode while in voice.
import { AudioSession, registerGlobals } from '@livekit/react-native';

let ready = false;
export function prepareVoice() {
  if (ready) return;
  registerGlobals();
  ready = true;
}
export const startVoiceAudio = () => AudioSession.startAudioSession();
export const stopVoiceAudio = () => AudioSession.stopAudioSession();
/** Phones play the other players' voices by themselves. */
export const playRemoteAudio = (_track: { attach: () => unknown }) => () => {};
