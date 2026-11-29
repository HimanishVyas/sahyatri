import { Stack } from 'expo-router';
import { SessionProvider } from '../lib/session';

export default function RootLayout() {
  return (
    <SessionProvider>
      <Stack screenOptions={{ headerTintColor: '#0B7A5B' }}>
        <Stack.Screen name="index" options={{ title: 'Sahyatri' }} />
        <Stack.Screen name="post-trip" options={{ title: 'Offer a ride' }} />
        <Stack.Screen name="find" options={{ title: 'Find a ride' }} />
        <Stack.Screen name="my-trips" options={{ title: 'My trips' }} />
        <Stack.Screen name="my-requests" options={{ title: 'My requests' }} />
      </Stack>
    </SessionProvider>
  );
}
