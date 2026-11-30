import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import type { LatLng } from './api';

let cached: LatLng | null = null;

/** The phone's current position, or null if permission is refused or it takes too long. */
export async function getHere(): Promise<LatLng | null> {
  if (cached) return cached;
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return null;
    const last = await Location.getLastKnownPositionAsync().catch(() => null);
    const pos =
      last ??
      (await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        new Promise<null>((r) => setTimeout(() => r(null), 6000)),
      ]));
    if (!pos) return null;
    cached = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    return cached;
  } catch {
    return null;
  }
}

export function useHere() {
  const [here, setHere] = useState<LatLng | null>(cached);
  useEffect(() => {
    let live = true;
    getHere().then((p) => live && setHere(p));
    return () => {
      live = false;
    };
  }, []);
  return here;
}
