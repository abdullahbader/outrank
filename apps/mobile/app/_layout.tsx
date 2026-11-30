import { IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold } from '@expo-google-fonts/ibm-plex-sans-arabic';
import { Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { Rubik_700Bold, Rubik_800ExtraBold, Rubik_900Black } from '@expo-google-fonts/rubik';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, DirectionRoot, useApp } from '@/app-context';
import { color } from '@/theme';
import { Loading } from '@/ui';
import { LogBox, Platform } from 'react-native';

// The web preview warns about the "direction" style, which the app uses on purpose to keep
// number rows left-to-right in Arabic (it works on phones and in browsers).
LogBox.ignoreLogs(['Invalid style property of "direction"']);
if (__DEV__ && Platform.OS === 'web') {
  const error = console.error;
  console.error = (...args: unknown[]) => { if (typeof args[0] === 'string' && args[0].startsWith('Invalid style property of "direction"')) return; error(...args); };
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold,
    IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold,
    Rubik_700Bold, Rubik_800ExtraBold, Rubik_900Black,
  });
  return (
    <SafeAreaProvider style={{ backgroundColor: color.bg }}>
      <StatusBar style="dark" />
      <AppProvider>
        {fontsLoaded ? <Root /> : <Loading />}
      </AppProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const { ready } = useApp();
  // No internet is fine: Home says so, and one-phone games run on the phone (src/offline.ts).
  if (!ready) return <Loading />;
  return (
    <DirectionRoot>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg }, animation: 'fade' }} />
    </DirectionRoot>
  );
}
