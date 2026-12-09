import { Linking, Platform } from 'react-native';
import { ROLE_LABEL, User } from './types';

export const APP_NAME = 'Turnip Crew';
/** Web version of the app (EAS Hosting, same backend as the phone apps). */
export const WEB_URL = 'https://unitturn--app.expo.app';

export function inviteEmail(team: string, inviter: string, u: User) {
  const subject = `${inviter} invited you to ${team} on ${APP_NAME}`;
  const body = [
    `Hi ${u.name.split(' ')[0]},`,
    '',
    `${inviter} added you to the ${team} team on ${APP_NAME} as ${u.title} (${ROLE_LABEL[u.role]}).`,
    '',
    'To join:',
    `1. Install ${APP_NAME} on your phone and open it, or on a computer go to ${WEB_URL}`,
    '2. Tap "Join with invite".',
    `3. Enter this email (${u.email}) and your invite code: ${u.inviteCode}`,
    '4. Choose your own password.',
    '',
    'The code works once and expires in 14 days. If it doesn’t work, ask your property manager to resend the invite.',
  ].join('\n');
  return { subject, body };
}

/**
 * Phone: opens the mail app addressed to the invitee with the invite filled in.
 * Web demo: can't send mail, so the screen shows the email instead.
 * Production: the server sends this automatically (Microsoft Graph sendMail) the moment the PM taps Invite.
 */
export async function sendInvite(to: string, subject: string, body: string): Promise<'opened' | 'web' | 'failed'> {
  if (Platform.OS === 'web') {
    // Opens the computer's email app (Outlook, Mail, or Gmail if set as the mailto handler).
    try { window.location.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`; } catch {}
    return 'web';
  }
  try {
    const MailComposer = await import('expo-mail-composer');
    if (await MailComposer.isAvailableAsync()) {
      await MailComposer.composeAsync({ recipients: [to], subject, body });
      return 'opened';
    }
  } catch {}
  try { await Linking.openURL(`mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`); return 'opened'; }
  catch { return 'failed'; } // no mail app on this phone
}
