import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DataProvider, SelectionProvider } from '../lib/store';

export default function Racine() {
  return (
    <SafeAreaProvider>
      <DataProvider>
        <SelectionProvider>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false }} />
        </SelectionProvider>
      </DataProvider>
    </SafeAreaProvider>
  );
}
