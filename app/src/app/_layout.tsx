import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors } from '../components/ui';
import { SessionProvider } from '../lib/session';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
          <Stack.Screen name="index" options={{ title: 'Sahyatri' }} />
          <Stack.Screen name="plan" options={{ title: 'Plan your trip', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="rides" options={{ title: 'Choose a ride' }} />
          <Stack.Screen name="offer" options={{ title: 'Offer a ride' }} />
          <Stack.Screen name="request/[id]" options={{ title: 'Your ride' }} />
          <Stack.Screen name="trip/[id]" options={{ title: 'Your trip' }} />
          <Stack.Screen name="contacts" options={{ title: 'Emergency contacts' }} />
          <Stack.Screen name="activity" options={{ title: 'Your rides' }} />
        </Stack>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
