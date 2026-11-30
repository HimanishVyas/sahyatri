import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TripMapProps } from '../lib/mapview';
import { TripMap } from './TripMap';
import { FloatButton, Sheet, s } from './ui';

/**
 * The ride-hailing layout: map fills the screen, a back button floats top-left,
 * and the content sits in a rounded sheet at the bottom. `footer` stays pinned
 * under the scrolling part of the sheet (for the main action button).
 */
export function MapScreen({ map, children, footer, back = true, onBack, sheetMax = 0.62, top }: { map: TripMapProps; children: ReactNode; footer?: ReactNode; back?: boolean; onBack?: () => void; sheetMax?: number; top?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [sheetH, setSheetH] = useState(height * 0.45);
  return (
    <View style={s.screen}>
      <TripMap {...map} padding={{ top: insets.top + 80, bottom: sheetH + 30, ...map.padding }} />
      <View style={{ position: 'absolute', top: insets.top + 12, left: 16, right: 16, flexDirection: 'row', gap: 12, alignItems: 'center' }} pointerEvents="box-none">
        {back ? <FloatButton label="←" a11y="Back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} /> : null}
        <View style={{ flex: 1 }} pointerEvents="box-none">
          {top}
        </View>
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }} onLayout={(e) => setSheetH(e.nativeEvent.layout.height)}>
        <Sheet style={{ paddingBottom: insets.bottom + 16 }}>
          <ScrollView style={{ maxHeight: height * sheetMax }} contentContainerStyle={{ gap: 14 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
          {footer}
        </Sheet>
      </View>
    </View>
  );
}
