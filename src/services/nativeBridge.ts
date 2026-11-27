import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isNativeMobile(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function initNativeShell(): Promise<void> {
  if (!isNativeMobile()) return;
  try {
    await StatusBar.setStyle({ style: Style.Dark });
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: '#12100e' });
    }
  } catch {
    // Ignore unsupported status bar operations
  }
}

export function triggerHaptic(heavy = false): void {
  if (!isNativeMobile()) return;
  void Haptics.impact({
    style: heavy ? ImpactStyle.Medium : ImpactStyle.Light,
  }).catch(() => undefined);
}
