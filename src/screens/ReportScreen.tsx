import React, { useState } from 'react';
import { Platform, Pressable, Switch, Text, View } from 'react-native';
import { fmtTime } from '../format';
import { buildReportHtml, defaultRecipients, reportHash, savePdf, sendReport, viewableTurn } from '../report';
import { validEmail } from '../auth';
import { useStore } from '../store';
import { colors } from '../theme';
import { Nav, ROLE_LABEL } from '../types';
import { Body, Btn, Card, Check, Field, Header, Label, Screen } from '../ui';
import { DONE_LABEL, isComplete, TYPE_LABEL } from '../workflow';

const BRAND = 'Turnip Crew';

export function ReportScreen({ turnId, nav }: { turnId: string; nav: Nav }) {
  const s = useStore();
  const turn = s.data.turns.find((t) => t.id === turnId);
  const cfg = s.data.settings.report;
  const people = s.data.users.filter((u) => u.active && u.hash); // joined teammates only (not pending invites)
  const [picked, setPicked] = useState<string[]>(() => defaultRecipients(people, cfg.recipientRoles).map((u) => u.id));
  const [extra, setExtra] = useState<string[]>(cfg.extraEmails);
  const [draft, setDraft] = useState('');
  const [photos, setPhotos] = useState(cfg.includePhotos);
  const [resident, setResident] = useState(cfg.includeResident);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  if (!turn) return null;

  const emails = [...people.filter((u) => picked.includes(u.id)).map((u) => u.email), ...extra];
  const history = s.data.reports.filter((r) => r.turnId === turn.id).reverse();
  const html = async () => buildReportHtml({ turn: photos ? await viewableTurn(turn) : turn, settings: s.data.settings, users: s.data.users, property: s.data.settings.team.name || BRAND, includePhotos: photos, includeResident: resident });
  const addExtra = () => {
    if (!validEmail(draft)) return setErr('Enter a valid email address.');
    setErr(null); setExtra((e) => [...new Set([...e, draft.trim().toLowerCase()])]); setDraft('');
  };

  const send = async () => {
    if (!emails.length) return setErr('Pick at least one recipient.');
    setBusy(true); setErr(null); setNote(null);
    try {
      const h = await html();
      const hash = await reportHash(h);
      const r = await sendReport(h, emails, `Unit ${turn.unit} ${TYPE_LABEL[turn.type]} report: ${DONE_LABEL[turn.type]}`, `Attached is the completion report for Unit ${turn.unit} (${TYPE_LABEL[turn.type]}). Every task, proof photo, issue and sign-off is in the PDF.\n\nSent from ${BRAND}.`);
      if (r.sent !== false) s.logReport(turn.id, emails, r.method, hash);
      setNote(r.note);
    } catch {
      setErr('Could not build the PDF. Try again.');
    }
    setBusy(false);
  };

  const preview = async () => {
    setBusy(true);
    const h = await html();
    const ok = await savePdf(h);
    if (ok === 'ok') s.logReport(turn.id, [], 'print', await reportHash(h));
    else setErr('Could not create the PDF here.');
    setBusy(false);
  };

  const Toggle = ({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.navy, fontSize: 14 }}>{label}</Text>
        {sub ? <Text style={{ color: colors.muted, fontSize: 12, marginTop: 1 }}>{sub}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.teal, false: colors.border }} />
    </View>
  );

  return (
    <Screen>
      <Header title="Completion report" subtitle={`Unit ${turn.unit} · ${TYPE_LABEL[turn.type]}`} onBack={nav.pop} />
      <Body>
        {!isComplete(turn) ? (
          <Card style={{ backgroundColor: colors.progressSoft, borderColor: colors.progressSoft }}>
            <Text style={{ color: colors.progress, fontSize: 13 }}>This turn isn’t complete yet, so the PDF will be marked DRAFT.</Text>
          </Card>
        ) : null}

        <Card style={{ gap: 4 }}>
          <Text style={{ color: colors.navy, fontSize: 15 }}>What’s in the PDF</Text>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>
            Every task with who did it, when and how much proof; each issue with before and after evidence and who verified it; and the unit’s record summary. A fingerprint (SHA-256) is saved so the sent copy can be matched to the record later.
          </Text>
        </Card>

        <Label>Send to</Label>
        <Card style={{ padding: 0 }}>
          {people.map((u, i) => {
            const on = picked.includes(u.id);
            return (
              <Pressable key={u.id} onPress={() => setPicked((p) => (on ? p.filter((x) => x !== u.id) : [...p, u.id]))} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                <Check done={on} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.navy, fontSize: 14 }}>{u.name}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>{ROLE_LABEL[u.role]} · {u.email}</Text>
                </View>
              </Pressable>
            );
          })}
          {extra.map((e) => (
            <View key={e} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderTopWidth: 1, borderTopColor: colors.border }}>
              <Text style={{ flex: 1, color: colors.navy, fontSize: 14 }}>{e}</Text>
              <Pressable onPress={() => setExtra((x) => x.filter((y) => y !== e))}><Text style={{ color: colors.open, fontSize: 12 }}>Remove</Text></Pressable>
            </View>
          ))}
        </Card>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}><Field label="Add another email" value={draft} onChangeText={setDraft} autoCapitalize="none" keyboardType="email-address" placeholder="name@company.com" /></View>
          <Btn label="Add" kind="secondary" small onPress={addExtra} />
        </View>

        <Card style={{ gap: 4 }}>
          <Toggle label="Include photos" sub="Thumbnails of proof photos in the PDF" value={photos} onChange={setPhotos} />
          <Toggle label="Include resident name" sub="Off by default. Resident data stays out of emailed PDFs." value={resident} onChange={setResident} />
        </Card>

        {err ? <Text style={{ color: colors.open }}>{err}</Text> : null}
        {note ? <Card style={{ backgroundColor: colors.tealSoft, borderColor: colors.tealSoft }}><Text style={{ color: colors.navy, fontSize: 13, lineHeight: 19 }}>{note}</Text></Card> : null}
        <Btn label={busy ? 'Working…' : `Email report to ${emails.length} ${emails.length === 1 ? 'person' : 'people'}`} onPress={send} disabled={busy} />
        <Btn label="Preview / save PDF" kind="secondary" onPress={preview} disabled={busy} />

        {history.length ? (
          <>
            <Label>Sent history</Label>
            <Card style={{ gap: 8 }}>
              {history.map((r) => (
                <View key={r.id}>
                  <Text style={{ color: colors.navy, fontSize: 13 }}>{fmtTime(r.at)} · {s.nameOf(r.by)}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>{r.method === 'print' ? 'PDF opened / saved' : `${r.to.length} recipient${r.to.length === 1 ? '' : 's'}${r.method === 'demo' ? ' (demo, not delivered)' : ''}`} · fingerprint {r.hash.slice(0, 10)}</Text>
                </View>
              ))}
            </Card>
          </>
        ) : null}
        <Text style={{ color: colors.faint, fontSize: 11, lineHeight: 16 }}>
          {Platform.OS === 'web' ? 'On a computer the PDF is saved first (choose “Save as PDF” in the print dialog), then your email app opens with the recipients filled in. Attach the saved PDF before sending.' : 'Opens your mail app with the PDF attached. Nothing is sent until you tap Send there.'}
        </Text>
      </Body>
    </Screen>
  );
}
