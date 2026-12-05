// Web (browser / TV page): the browser has WebRTC built in; remote voices play through <audio> elements.
export function prepareVoice() {}
export const startVoiceAudio = async () => {};
export const stopVoiceAudio = async () => {};
/** Attach a remote voice to a hidden <audio> element; returns a function that removes it. */
export function playRemoteAudio(track: { attach: () => unknown; detach: () => unknown }) {
  const el = track.attach() as HTMLMediaElement;
  el.style.display = 'none';
  document.body.appendChild(el);
  return () => { track.detach(); el.remove(); };
}

// Microphone permission in the browser: asking is getUserMedia; a blocked mic can only be allowed from
// the browser's address bar, which a page cannot open.
export type MicPermission = 'granted' | 'ask' | 'blocked';
export async function checkMic(): Promise<MicPermission> {
  try {
    const s = await navigator.permissions?.query({ name: 'microphone' as PermissionName });
    return s?.state === 'granted' ? 'granted' : s?.state === 'denied' ? 'blocked' : 'ask';
  } catch { return 'ask'; }
}
export async function askMic(): Promise<MicPermission> {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    return 'granted';
  } catch { return 'blocked'; }
}
export const openMicSettings = (): boolean => false;
