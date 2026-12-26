/**
 * Renders an HTML document to a PDF and opens the share sheet for it.
 *
 * `Print.printToFileAsync` always writes to a random name inside the print
 * cache, so the file is moved to `fileName` before it is shared — that name is
 * what the share target offers and what the doctor keeps. The names themselves
 * are built in `exportFileName.ts`.
 */
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export async function sharePdf(html: string, fileName: string, dialogTitle: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html });
  const shareUri = await renameInCache(uri, fileName);

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }
  await Sharing.shareAsync(shareUri, {
    UTI: '.pdf',
    mimeType: 'application/pdf',
    dialogTitle,
  });
}

/**
 * Moves `uri` to `fileName` in the cache directory and returns the new path,
 * falling back to the original: a failed rename costs a good file name, and
 * must not cost the doctor the document.
 */
async function renameInCache(uri: string, fileName: string): Promise<string> {
  const directory = FileSystem.cacheDirectory;
  if (!directory) return uri;

  const target = directory + fileName;
  try {
    // A second export on the same day would otherwise collide.
    await FileSystem.deleteAsync(target, { idempotent: true });
    await FileSystem.moveAsync({ from: uri, to: target });
    return target;
  } catch {
    return uri;
  }
}
