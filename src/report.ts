import * as Crypto from 'expo-crypto';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Linking, Platform } from 'react-native';
import { REMOTE_PREFIX, viewUrl } from './backend';
import { fmtDate, fmtTime } from './format';
import { residentName } from './settings';
import { Media, ReportLog, Role, ROLE_LABEL, Settings, Turn, User } from './types';
import { DONE_LABEL, isComplete, proofLabel, ruleOf, STAGES, TYPE_LABEL } from './workflow';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface Ctx {
  turn: Turn;
  settings: Settings;
  users: User[];
  property: string; // brand name shown in the header
  includePhotos: boolean;
  includeResident: boolean;
}

function mediaHtml(m: Media[], photos: boolean): string {
  if (!m.length) return '<span class="muted">none</span>';
  const imgs = photos
    ? m.filter((x) => x.kind === 'photo' && x.uri && /^(https?:|file:|data:)/.test(x.uri)).slice(0, 4).map((x) => `<img src="${esc(x.uri!)}" />`).join('')
    : '';
  const photoN = m.filter((x) => x.kind === 'photo').length;
  const videoN = m.filter((x) => x.kind === 'video').length;
  return `${photoN} photo${photoN === 1 ? '' : 's'}${videoN ? `, ${videoN} video${videoN === 1 ? '' : 's'}` : ''}${imgs ? `<div class="imgs">${imgs}</div>` : ''}`;
}

/** The completion report as a self-contained, print-ready HTML document (rendered to PDF by expo-print). */
export function buildReportHtml(c: Ctx): string {
  const { turn, settings, users } = c;
  const name = (id: string) => (id === 'system' ? 'System' : users.find((u) => u.id === id)?.name ?? 'Former member');
  const who = c.includeResident ? residentName(turn.person, { ...settings, security: { ...settings.security, maskResidents: false } }, true) : 'Not included';
  const sections = STAGES[turn.type].map((st) => {
    const rows = turn.items.filter((i) => i.stage === st.key).map((i) => {
      const rule = ruleOf(settings, turn, i);
      return `<tr><td>${esc(i.text)}<div class="muted">${esc(proofLabel(rule))}${rule.essential === false ? ' · optional' : ''}</div></td><td>${i.done ? esc(name(i.doneBy!)) : '—'}<div class="muted">${i.doneAs ? esc(ROLE_LABEL[i.doneAs]) : ''}</div></td><td>${i.done ? esc(fmtTime(i.doneAt!)) : '—'}</td><td>${mediaHtml(i.media, c.includePhotos)}</td></tr>`;
    }).join('');
    return `<h3>${esc(st.label)}</h3><table><tr><th>Task</th><th>Done by</th><th>When</th><th>Proof</th></tr>${rows}</table>`;
  }).join('');
  const issues = turn.issues.length
    ? turn.issues.map((i) => `<div class="issue"><b>${esc(i.title)}</b> <span class="muted">· ${esc(i.room)}${i.priority === 'urgent' ? ' · URGENT' : ''}</span>
      <div class="muted">Reported by ${esc(name(i.createdBy))} ${esc(fmtTime(i.createdAt))}${i.resolvedBy ? ` · fixed by ${esc(name(i.resolvedBy))} ${esc(fmtTime(i.resolvedAt!))}` : ''}${i.verifiedBy ? ` · verified by ${esc(name(i.verifiedBy))} ${esc(fmtTime(i.verifiedAt!))}` : ''}</div>
      <div><b>Before:</b> ${mediaHtml(i.before, c.includePhotos)}</div><div><b>After:</b> ${mediaHtml(i.after, c.includePhotos)}</div></div>`).join('')
    : '<p class="muted">No issues were logged.</p>';
  const updates = turn.audit.filter((a) => a.kind === 'update').length;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  body{font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#17324D;margin:28px;font-size:12px}
  h1{font-weight:300;font-size:26px;margin:0}h3{margin:22px 0 6px;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#3E8795}
  .brand{letter-spacing:4px;font-size:11px;color:#3E8795;margin-bottom:10px}.muted{color:#6A7E8C;font-size:10px}
  table{width:100%;border-collapse:collapse}th{text-align:left;font-size:10px;color:#6A7E8C;border-bottom:1px solid #E1E8EC;padding:4px}
  td{padding:6px 4px;border-bottom:1px solid #EEF2F4;vertical-align:top}.issue{border:1px solid #E1E8EC;border-radius:8px;padding:10px;margin:8px 0}
  .imgs img{width:70px;height:70px;object-fit:cover;border-radius:6px;margin:4px 4px 0 0}.pill{display:inline-block;background:#E3F2EB;color:#2F7D5B;border-radius:99px;padding:3px 10px;font-weight:700}
  .kv{display:flex;gap:28px;margin:12px 0}.kv div{min-width:90px}.kv b{display:block;font-size:14px}
  </style></head><body>
  <div class="brand">${esc(c.property.toUpperCase())}</div>
  <h1>Unit ${esc(turn.unit)} · ${esc(TYPE_LABEL[turn.type])} completion report</h1>
  <p><span class="pill">${esc(DONE_LABEL[turn.type])}</span> <span class="muted">${isComplete(turn) ? 'All tasks done, all issues verified.' : 'DRAFT: this turn is not complete yet.'}</span></p>
  <div class="kv"><div><span class="muted">Date</span><b>${esc(fmtDate(turn.date))}</b></div><div><span class="muted">Floor plan</span><b>${esc(turn.plan)}</b></div>
  <div><span class="muted">${turn.type === 'move_out' ? 'Outgoing' : 'Incoming'} resident</span><b>${esc(who)}</b></div><div><span class="muted">Tasks</span><b>${turn.items.filter((i) => i.done).length}/${turn.items.length}</b></div><div><span class="muted">Issues</span><b>${turn.issues.length}</b></div></div>
  ${sections}<h3>Issues: before and after</h3>${issues}
  <h3>Record</h3><p class="muted">${updates} recorded changes in this unit's audit trail. Generated ${esc(fmtTime(Date.now()))}. Photo and video evidence is stored in the unit record.</p>
  </body></html>`;
}

/** Swap stored-photo references (sb://) for short-lived viewing links so the PDF can show them. */
export async function viewableTurn(turn: Turn): Promise<Turn> {
  const fix = (ms: Media[]) => Promise.all(ms.map(async (m) => (m.uri?.startsWith(REMOTE_PREFIX) ? { ...m, uri: await viewUrl(m.uri).catch(() => m.uri) } : m)));
  return {
    ...turn,
    items: await Promise.all(turn.items.map(async (i) => ({ ...i, media: await fix(i.media) }))),
    issues: await Promise.all(turn.issues.map(async (x) => ({ ...x, before: await fix(x.before), after: await fix(x.after) }))),
  };
}

export async function reportHash(html: string): Promise<string> {
  try {
    return await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, html);
  } catch {
    return 'unhashed';
  }
}

export interface SendResult { method: ReportLog['method']; note: string; /** false when the person cancelled, so nothing is logged as sent */ sent?: boolean }

/**
 * Renders the PDF and hands it to the OS mail app with the PDF attached (phones).
 * The web demo can't attach files or send mail, so it records the send in "demo" mode.
 * Production: this call moves to a server function that sends from a shared mailbox
 * (Microsoft Graph sendMail) so delivery doesn't depend on the user's phone.
 */
export async function sendReport(html: string, to: string[], subject: string, body: string): Promise<SendResult> {
  if (Platform.OS === 'web') {
    // Browsers can't attach files to an email, so: save the PDF (print dialog → Save as PDF),
    // then open the email app addressed and filled in, ready for the PDF to be attached.
    await savePdf(html);
    try { window.location.href = `mailto:${to.join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`; } catch {}
    return { method: 'mail', note: 'Saved the PDF and opened your email app. Attach the saved PDF before sending.' };
  }
  const { uri } = await Print.printToFileAsync({ html });
  try {
    const MailComposer = await import('expo-mail-composer');
    if (await MailComposer.isAvailableAsync()) {
      const r = await MailComposer.composeAsync({ recipients: to, subject, body, attachments: [uri] });
      if (r.status === 'sent' || r.status === 'saved' || (r.status as string) === 'undetermined') return { method: 'mail', note: 'Opened in your mail app with the PDF attached.' };
      return { method: 'mail', note: 'Mail was cancelled. Nothing was sent.', sent: false };
    }
  } catch {}
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    return { method: 'share', note: 'No mail app is set up, so the PDF was shared instead.' };
  }
  try { await Linking.openURL(`mailto:${to.join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`); }
  catch { return { method: 'mail', note: 'No mail app is set up on this phone, so nothing was sent. Use “Preview / save PDF” and share it another way.', sent: false }; }
  return { method: 'mail', note: 'Opened a blank email. Attach the PDF from the share sheet.' };
}

export async function savePdf(html: string): Promise<'ok' | 'fail'> {
  try {
    if (Platform.OS === 'web') {
      // expo-print on web prints the app page itself, so print the report from a hidden frame instead.
      const f = document.createElement('iframe');
      f.setAttribute('data-report', '1');
      f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
      f.srcdoc = html;
      document.body.appendChild(f);
      await new Promise((r) => (f.onload = r));
      f.contentWindow?.focus();
      f.contentWindow?.print();
      setTimeout(() => f.remove(), 60000);
      return 'ok';
    }
    const { uri } = await Print.printToFileAsync({ html });
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    return 'ok';
  } catch {
    return 'fail';
  }
}

export function defaultRecipients(users: User[], roles: Role[]): User[] {
  return users.filter((u) => u.active && roles.includes(u.role));
}
