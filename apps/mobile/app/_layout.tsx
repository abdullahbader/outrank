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
