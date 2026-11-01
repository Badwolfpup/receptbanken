import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'local.receptbanken.app',
  appName: 'Receptbanken',
  webDir: 'dist-mobile',
  android: {
    path: 'mobile/android',
  },
  plugins: {
    // fetch goes through Android's own http stack, so http to the PC is not
    // blocked as mixed content inside the https WebView.
    CapacitorHttp: { enabled: true },
  },
}

export default config
