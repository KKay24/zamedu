import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export interface PushRegistrationInfo {
  platform: 'IOS' | 'ANDROID' | 'WEB';
  expoPushToken: string;
}

export async function requestExpoPushToken(): Promise<PushRegistrationInfo | null> {
  const platform: 'IOS' | 'ANDROID' | 'WEB' =
    Platform.OS === 'ios' ? 'IOS' : Platform.OS === 'android' ? 'ANDROID' : 'WEB';

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('zamedu-default', {
      name: 'ZAMEDU School Alerts',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  if (!Device.isDevice) {
    // Emulators / simulators cannot receive APNs/FCM tokens; return a clearly tagged dev token
    return {
      platform,
      expoPushToken: `ExponentPushToken[simulator-${platform.toLowerCase()}]`,
    };
  }

  const existing = await Notifications.getPermissionsAsync();
  let finalStatus = existing.status;
  if (finalStatus !== 'granted') {
    const requested = await Notifications.requestPermissionsAsync();
    finalStatus = requested.status;
  }

  if (finalStatus !== 'granted') {
    return null;
  }

  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const tokenResponse = projectId
    ? await Notifications.getExpoPushTokenAsync({ projectId })
    : await Notifications.getExpoPushTokenAsync();

  return {
    platform,
    expoPushToken: tokenResponse.data,
  };
}
