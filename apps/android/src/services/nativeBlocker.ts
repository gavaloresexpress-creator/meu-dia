import { NativeModules } from 'react-native';

export interface PermissionStatus {
  accessibility: boolean;
  overlay: boolean;
  usageStats: boolean;
  deviceAdmin: boolean;
}

export interface InstalledApp {
  name: string;
  packageName: string;
}

interface NativeBlockerInterface {
  syncStateToNative(stateJson: string): Promise<boolean>;
  setAntiTamperEnabled(enabled: boolean): Promise<boolean>;
  getLocalUsageAndEmergency(): Promise<{
    usageMapJson: string;
    emergencyStateJson: string;
    antiTamper: boolean;
  }>;
  getPermissionStatus(): Promise<PermissionStatus>;
  openAccessibilitySettings(): void;
  openOverlaySettings(): void;
  openUsageAccessSettings(): void;
  requestDeviceAdmin(): void;
  getInstalledApps(): Promise<InstalledApp[]>;
}

const nativeMod: NativeBlockerInterface | undefined =
  NativeModules.AppBlockerModule;

export const nativeBlocker = {
  isAvailable: Boolean(nativeMod),

  async syncState(payload: unknown): Promise<void> {
    if (!nativeMod) return;
    await nativeMod.syncStateToNative(JSON.stringify(payload));
  },

  async setAntiTamper(enabled: boolean): Promise<void> {
    if (!nativeMod) return;
    await nativeMod.setAntiTamperEnabled(enabled);
  },

  async getPermissionStatus(): Promise<PermissionStatus> {
    if (!nativeMod) {
      return {
        accessibility: false,
        overlay: false,
        usageStats: false,
        deviceAdmin: false,
      };
    }
    return nativeMod.getPermissionStatus();
  },

  async getInstalledApps(): Promise<InstalledApp[]> {
    if (!nativeMod) return [];
    return nativeMod.getInstalledApps();
  },

  openAccessibilitySettings: () => nativeMod?.openAccessibilitySettings(),
  openOverlaySettings: () => nativeMod?.openOverlaySettings(),
  openUsageAccessSettings: () => nativeMod?.openUsageAccessSettings(),
  requestDeviceAdmin: () => nativeMod?.requestDeviceAdmin(),
};
