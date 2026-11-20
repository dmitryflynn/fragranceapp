import { useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

const QUERY = '(prefers-reduced-motion: reduce)';
const noopSubscribe = () => () => {};
const webSnapshot = () => typeof window !== 'undefined' && !!window.matchMedia?.(QUERY).matches;
const webSubscribe = (notify: () => void) => {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const query = window.matchMedia(QUERY);
  query.addEventListener?.('change', notify);
  return () => query.removeEventListener?.('change', notify);
};

// Reads the operating-system preference. The in-app "Reduce motion" switch is
// separate and is combined by the surfaces that also need it (the 3D viewer).
export function useSystemReducedMotion() {
  const webReduced = useSyncExternalStore(
    Platform.OS === 'web' ? webSubscribe : noopSubscribe,
    Platform.OS === 'web' ? webSnapshot : () => false,
    () => false,
  );
  const [nativeReduced, setNativeReduced] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setNativeReduced(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setNativeReduced);
    return () => { active = false; subscription.remove(); };
  }, []);
  return Platform.OS === 'web' ? webReduced : nativeReduced;
}
