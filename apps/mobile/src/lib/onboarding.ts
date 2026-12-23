import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'twinme.onboarded.v1';

export async function hasOnboarded(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEY)) === '1';
  } catch {
    return false;
  }
}

export async function markOnboarded(): Promise<void> {
  await AsyncStorage.setItem(KEY, '1');
}
