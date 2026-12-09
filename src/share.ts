import { Alert, Platform, Share } from 'react-native';

/** Share plain text: the share sheet on phones; on a computer the browser's share dialog if it has one,
 *  otherwise the text is copied to the clipboard. */
export async function shareText(message: string, title: string): Promise<void> {
  if (Platform.OS === 'web') {
    const nav: any = typeof navigator !== 'undefined' ? navigator : null;
    try {
      if (nav?.share) { await nav.share({ title, text: message }); return; }
    } catch (e: any) { if (e?.name === 'AbortError') return; }
    try { await nav.clipboard.writeText(message); Alert.alert('Copied', `${title} was copied. Paste it into an email or message.`); }
    catch { Alert.alert('Could not share', 'Select the text on screen and copy it instead.'); }
    return;
  }
  try { await Share.share({ message, title }); }
  catch { Alert.alert('Could not open the share sheet'); }
}
