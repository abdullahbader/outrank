// Voice chat needs the microphone permission, and Google Play then assumes the phone must have a
// microphone (and a camera, for the QR scanner) and hides the app from devices without one. Both are
// optional here: the game works without them. This marks them as not required.
const { withAndroidManifest } = require('expo/config-plugins');

const OPTIONAL = ['android.hardware.microphone', 'android.hardware.camera', 'android.hardware.camera.autofocus'];

module.exports = function withOptionalHardware(config) {
  return withAndroidManifest(config, (c) => {
    const m = c.modResults.manifest;
    const list = (m['uses-feature'] = m['uses-feature'] ?? []);
    for (const name of OPTIONAL) {
      const found = list.find((f) => f.$['android:name'] === name);
      if (found) found.$['android:required'] = 'false';
      else list.push({ $: { 'android:name': name, 'android:required': 'false' } });
    }
    return c;
  });
};
