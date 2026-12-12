import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { createEncryptedStorage, type KeyValueStore } from './encryptedStorage';

const secureStoreAdapter: KeyValueStore = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  removeItem: (key) => SecureStore.deleteItemAsync(key),
};

export const encryptedSessionStorage = createEncryptedStorage({
  secrets: secureStoreAdapter,
  data: AsyncStorage,
  randomBytes: (length) => Crypto.getRandomBytes(length),
});
