import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
export async function exportFile(content: string, name = 'scent-library-backup.json') {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  } else {
    const file = new File(Paths.cache, name); file.create({ overwrite: true }); file.write(content);
    if (!await Sharing.isAvailableAsync()) throw new Error('File sharing is unavailable on this device.');
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your library backup' });
  }
}
export async function importFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ['application/json','text/plain'], copyToCacheDirectory: true });
  if (result.canceled) return null;
  return Platform.OS === 'web' ? await (await fetch(result.assets[0].uri)).text() : await new File(result.assets[0].uri).text();
}
