import type { CapacitorConfig } from '@capacitor/cli';

// Local assets only: never point server.url at a website requiring internet.
const config: CapacitorConfig = {
  appId: 'com.mysecretdiary.app',
  appName: 'My Secret Diary',
  webDir: 'native-dist',
};
export default config;