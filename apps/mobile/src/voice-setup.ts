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
