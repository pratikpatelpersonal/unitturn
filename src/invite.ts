import { Linking, Platform } from 'react-native';
import { ROLE_LABEL, User } from './types';

export const APP_NAME = 'Turnip Crew';

export function inviteEmail(team: string, inviter: string, u: User) {
  const subject = `${inviter} invited you to ${team} on ${APP_NAME}`;
  const body = [
    `Hi ${u.name.split(' ')[0]},`,
    '',
    `${inviter} added you to the ${team} team on ${APP_NAME} as ${u.title} (${ROLE_LABEL[u.role]}).`,
    '',
    'To join:',
    `1. Install ${APP_NAME} and open it.`,
    '2. Tap "Join with invite".',
    `3. Enter this email (${u.email}) and your invite code: ${u.inviteCode}`,
    '4. Choose your own password.',
    '',
    'The code works once. If it doesn’t, ask your property manager to resend the invite.',
  ].join('\n');
  return { subject, body };
}

/**
 * Phone: opens the mail app addressed to the invitee with the invite filled in.
 * Web demo: can't send mail, so the screen shows the email instead.
 * Production: the server sends this automatically (Microsoft Graph sendMail) the moment the PM taps Invite.
 */
export async function sendInvite(to: string, subject: string, body: string): Promise<'opened' | 'demo'> {
  if (Platform.OS === 'web') return 'demo';
  try {
    const MailComposer = await import('expo-mail-composer');
    if (await MailComposer.isAvailableAsync()) {
      await MailComposer.composeAsync({ recipients: [to], subject, body });
      return 'opened';
    }
  } catch {}
  await Linking.openURL(`mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
  return 'opened';
}
