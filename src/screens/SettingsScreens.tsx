import React, { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { mediaPath } from '../integrations/storage';
import { useStore } from '../store';
import { colors } from '../theme';
import { Nav, Proof, Role, ROLE_LABEL, ROLES, TurnType } from '../types';
import { Body, Btn, Card, Chip, Field, Header, Label, Pill, Screen, Segmented } from '../ui';
import { defaultRule, proofLabel, STAGES, TEMPLATES, TYPE_LABEL } from '../workflow';

const Toggle = ({ label, sub, value, onChange, disabled }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6, opacity: disabled ? 0.5 : 1 }}>
    <View style={{ flex: 1 }}>
      <Text style={{ color: colors.navy, fontSize: 14 }}>{label}</Text>
      {sub ? <Text style={{ color: colors.muted, fontSize: 12, marginTop: 1, lineHeight: 17 }}>{sub}</Text> : null}
    </View>
    <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: colors.teal, false: colors.border }} />
  </View>
);

// ── Task proof rules (Property Manager) ──
export function ProofRulesScreen({ nav }: { nav: Nav }) {
  const s = useStore();
  const [type, setType] = useState<TurnType>('move_out');
  const rules = s.data.settings.proofRules;
  const custom = Object.keys(rules).length;
  const rule = (idx: number) => rules[`${type}:${idx}`] ?? defaultRule(type, idx);

  const requireAll = () => {
    (['move_out', 'move_in'] as TurnType[]).forEach((ty) =>
      TEMPLATES[ty].forEach((_, i) => {
        const r = rules[`${ty}:${i}`] ?? defaultRule(ty, i);
        if (r.proof !== 'none') s.setProofRule(ty, i, { ...r, required: true });
      }),
    );
  };

  return (
    <Screen>
      <Header title="Task rules & sign-off" onBack={nav.pop} />
      <Body>
        <Card style={{ gap: 6 }}>
          <Text style={{ color: colors.navy, fontSize: 14, lineHeight: 20 }}>
            For each task choose what proof is expected and whether it is <Text style={{ fontWeight: '700' }}>required</Text> (the task can’t be completed without it) or <Text style={{ fontWeight: '700' }}>recommended</Text> (it can, and the audit trail notes that proof was skipped).
          </Text>
          <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17 }}>Changes apply right away to every unit, including ones already in progress. Tasks already completed keep their record.</Text>
        </Card>
        <Label>Final sign-off rules</Label>
        <Card style={{ gap: 4 }}>
          <Text style={{ color: colors.navy, fontSize: 14, lineHeight: 20 }}>A unit is signed off (Ready to lease / Move-in complete) when every task marked <Text style={{ fontWeight: '700' }}>Needed for sign-off</Text> is done. Optional tasks can stay open. Set this to match your property’s rules.</Text>
          <Toggle label="All issues fixed and verified first" sub="If off, open issues don’t block sign-off; they stay on the unit and in the report." value={s.data.settings.signoff.requireIssuesVerified} onChange={(v) => s.updateSettings((x) => ({ ...x, signoff: { ...x.signoff, requireIssuesVerified: v } }))} />
          <Text style={{ color: colors.muted, fontSize: 12 }}>{(['move_out', 'move_in'] as TurnType[]).map((ty) => `${TYPE_LABEL[ty]}: ${TEMPLATES[ty].filter((_, i) => (rules[`${ty}:${i}`] ?? defaultRule(ty, i)).essential !== false).length} of ${TEMPLATES[ty].length} tasks needed`).join(' · ')}</Text>
        </Card>
        <Label>Proof per task</Label>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Btn label="Require proof everywhere" kind="secondary" small onPress={requireAll} /></View>
          <View style={{ flex: 1 }}><Btn label={custom ? `Reset ${custom} to defaults` : 'All defaults'} kind="ghost" small disabled={!custom} onPress={() => s.updateSettings((x) => ({ ...x, proofRules: {} }))} /></View>
        </View>
        <Segmented<TurnType> value={type} onChange={setType} options={[{ value: 'move_out', label: 'Move-out tasks' }, { value: 'move_in', label: 'Move-in tasks' }]} />

        {STAGES[type].map((st) => (
          <View key={st.key} style={{ gap: 8 }}>
            <Label>{st.label}</Label>
            <Card style={{ padding: 0 }}>
              {TEMPLATES[type].map((t, idx) => ({ t, idx })).filter((x) => x.t.stage === st.key).map(({ t, idx }, n) => {
                const r = rule(idx);
                const isCustom = !!rules[`${type}:${idx}`];
                return (
                  <View key={idx} style={{ padding: 13, gap: 8, borderTopWidth: n ? 1 : 0, borderTopColor: colors.border }}>
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                      <Text style={{ flex: 1, color: colors.navy, fontSize: 14, lineHeight: 19 }}>{t.text}</Text>
                      {isCustom ? <Pressable onPress={() => s.setProofRule(type, idx, null)}><Text style={{ color: colors.teal, fontSize: 12 }}>Reset</Text></Pressable> : null}
                    </View>
                    <Segmented<Proof>
                      value={r.proof}
                      onChange={(p) => s.setProofRule(type, idx, { ...r, proof: p, required: p === 'none' ? false : r.proof === 'none' ? true : r.required })}
                      options={[{ value: 'none', label: 'None' }, { value: 'photo', label: 'Photo' }, { value: 'video', label: 'Video' }, { value: 'either', label: 'Either' }]}
                    />
                    <Toggle label="Needed for sign-off" sub={r.essential === false ? 'Optional: can be left open when the unit is signed off' : 'Must be done before the unit is signed off'} value={r.essential !== false} onChange={(v) => s.setProofRule(type, idx, { ...r, essential: v })} />
                    {r.proof !== 'none' ? <Toggle label={r.required ? 'Required' : 'Recommended only'} sub={r.required ? 'Blocks completion until proof is attached' : 'Can be completed without it; skip is logged'} value={r.required} onChange={(v) => s.setProofRule(type, idx, { ...r, required: v })} /> : null}
                  </View>
                );
              })}
            </Card>
          </View>
        ))}
      </Body>
    </Screen>
  );
}

// ── Completion report settings ──
export function ReportSettingsScreen({ nav }: { nav: Nav }) {
  const s = useStore();
  const cfg = s.data.settings.report;
  const set = (patch: Partial<typeof cfg>) => s.updateSettings((x) => ({ ...x, report: { ...x.report, ...patch } }));
  const toggleRole = (r: Role) => set({ recipientRoles: cfg.recipientRoles.includes(r) ? cfg.recipientRoles.filter((x) => x !== r) : [...cfg.recipientRoles, r] });
  const [draft, setDraft] = useState('');
  return (
    <Screen>
      <Header title="Completion reports" onBack={nav.pop} />
      <Body>
        <Card><Text style={{ color: colors.navy, fontSize: 14, lineHeight: 20 }}>When a move-in or move-out is complete, the team gets a PDF with every task, proof and sign-off. Pick who is pre-selected on the report screen.</Text></Card>
        <Label>Default recipients (by role)</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {ROLES.map((r) => <Chip key={r} label={ROLE_LABEL[r]} on={cfg.recipientRoles.includes(r)} onPress={() => toggleRole(r)} />)}
        </View>
        <Label>Always include these emails</Label>
        <Card style={{ gap: 6 }}>
          {cfg.extraEmails.length === 0 ? <Text style={{ color: colors.muted, fontSize: 13 }}>None. Example: a shared leasing mailbox or the owner’s group.</Text> : null}
          {cfg.extraEmails.map((e) => (
            <View key={e} style={{ flexDirection: 'row', gap: 8 }}>
              <Text style={{ flex: 1, color: colors.navy }}>{e}</Text>
              <Pressable onPress={() => set({ extraEmails: cfg.extraEmails.filter((x) => x !== e) })}><Text style={{ color: colors.open, fontSize: 12 }}>Remove</Text></Pressable>
            </View>
          ))}
        </Card>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}><Field label="Add email" value={draft} onChangeText={setDraft} autoCapitalize="none" keyboardType="email-address" placeholder="team@company.com" /></View>
          <Btn label="Add" kind="secondary" small onPress={() => { if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.trim())) { set({ extraEmails: [...new Set([...cfg.extraEmails, draft.trim().toLowerCase()])] }); setDraft(''); } }} />
        </View>
        <Card style={{ gap: 2 }}>
          <Toggle label="Remind the team when a turn completes" sub="Shows a “send report” card on the unit and Today screen" value={cfg.prompt} onChange={(v) => set({ prompt: v })} />
          <Toggle label="Include proof photos by default" value={cfg.includePhotos} onChange={(v) => set({ includePhotos: v })} />
          <Toggle label="Include resident name by default" sub="Recommended off. Resident data stays in your property system." value={cfg.includeResident} onChange={(v) => set({ includeResident: v })} />
        </Card>
        <Card style={{ backgroundColor: colors.tealSoft, borderColor: colors.tealSoft }}>
          <Text style={{ color: colors.navy, fontSize: 12, lineHeight: 18 }}>Today the PDF opens in the sender’s mail app with the report attached. Planned: the server sends it automatically from a shared mailbox the moment a turn completes.</Text>
        </Card>
      </Body>
    </Screen>
  );
}

// ── Security & privacy ──
export function SecurityScreen({ nav }: { nav: Nav }) {
  const s = useStore();
  const sec = s.data.settings.security;
  const set = (patch: Partial<typeof sec>) => s.updateSettings((x) => ({ ...x, security: { ...x.security, ...patch } }));
  const Row = ({ t, sub, tag }: { t: string; sub: string; tag: 'On now' | 'Backend phase' | 'Before resident data' }) => (
    <View style={{ gap: 3, paddingVertical: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Text style={{ flex: 1, color: colors.navy, fontSize: 14 }}>{t}</Text>
        <Pill label={tag} tone={tag === 'On now' ? 'done' : tag === 'Backend phase' ? 'progress' : 'neutral'} />
      </View>
      <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17 }}>{sub}</Text>
    </View>
  );
  return (
    <Screen>
      <Header title="Security & privacy" onBack={nav.pop} />
      <Body>
        <Card><Text style={{ color: colors.navy, fontSize: 14, lineHeight: 20 }}>Version one holds no resident data beyond an optional name, but the controls are built in now so adding leases, contacts or ID photos later doesn’t mean redoing security.</Text></Card>

        <Label>Controls you can change</Label>
        <Card style={{ gap: 6 }}>
          <Text style={{ color: colors.navy, fontSize: 14 }}>Auto-lock after inactivity</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[[5, '5 min'], [15, '15 min'], [30, '30 min'], [0, 'Never']].map(([m, l]) => <Chip key={m} label={l as string} on={sec.autoLockMinutes === m} onPress={() => set({ autoLockMinutes: m as number })} />)}
          </View>
          <Toggle label="Mask resident names" sub="Crew, leasing and assistant see initials (J. D.). The Property Manager sees full names." value={sec.maskResidents} onChange={(v) => set({ maskResidents: v })} />
        </Card>

        <Label>What protects the data</Label>
        <Card style={{ paddingVertical: 4 }}>
          <Row t="Role-based access" sub="Every action is limited to the person’s role. Only the property manager can invite people or change settings." tag="On now" />
          <Row t="Unit audit trail" sub="Who viewed and who changed each record, with role and time, including likes, comments and report sends (with a SHA-256 fingerprint). Visible to the Property Manager, Assistant PM and Leasing Agents." tag="On now" />
          <Row t="Invite-only team" sub="No open sign-up. People join only with a one-time code from the property manager." tag="On now" />
          <Row t="Secure sign-in" sub="Passwords are checked by the sign-in service and never stored in the app or readable by anyone, including the property manager." tag="On now" />
          <Row t="Keychain/Keystore session, 12-hour expiry" sub="The sign-in token lives in the phone’s secure store, not plain storage, and expires." tag="On now" />
          <Row t="Auto-lock and name masking" sub="Controlled above." tag="On now" />
          <Row t="Data minimisation" sub="Reports exclude resident names by default; no resident contact or ID fields exist yet." tag="On now" />
          <Row t="Single sign-on with MFA (Microsoft Entra ID)" sub="Staff sign in with their work account and multi-factor; leavers are cut off centrally." tag="Backend phase" />
          <Row t="Encrypted, private media storage" sub="Private storage, short-lived signed links, no public URLs. Filing copies to SharePoint is planned." tag="On now" />
          <Row t="Server-side audit log that can’t be edited" sub="Append-only, time-stamped by the server, so no phone can alter history." tag="On now" />
          <Row t="Row-level security per team and role" sub="The database itself refuses reads a role shouldn’t have; teams never see each other’s data." tag="On now" />
          <Row t="Field-level encryption and retention rules" sub="For any resident PII: encrypt sensitive fields, purge on schedule, log every access." tag="Before resident data" />
        </Card>
      </Body>
    </Screen>
  );
}

// ── Storage & integrations ──
export function IntegrationsScreen({ nav }: { nav: Nav }) {
  const s = useStore();
  const st = s.data.settings.storage;
  const ent = s.data.settings.integrations.entrata;
  const setStorage = (patch: Partial<typeof st>) => s.updateSettings((x) => ({ ...x, storage: { ...x.storage, ...patch } }));
  const year = String(new Date().getFullYear());
  return (
    <Screen>
      <Header title="Storage & integrations" onBack={nav.pop} />
      <Body>
        <Label>Photos and videos</Label>
        <Card style={{ gap: 10 }}>
          <Segmented<'device' | 'sharepoint'> value={st.provider} onChange={(v) => setStorage({ provider: v })} options={[{ value: 'device', label: 'Turnip Crew cloud' }, { value: 'sharepoint', label: 'SharePoint (planned)' }]} />
          {st.provider === 'device' ? (
            <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>Photos and videos upload to private cloud storage that only your team can see, opened through short-lived links.</Text>
          ) : (
            <>
              <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>Saved for later: connection isn’t live yet. Your IT admin would approve one app permission limited to a single SharePoint site (Microsoft Graph, “Sites.Selected”).</Text>
              <Field label="SharePoint site" value={st.site} onChangeText={(v) => setStorage({ site: v })} autoCapitalize="none" placeholder="https://company.sharepoint.com/sites/Modera" />
              <Field label="Document library" value={st.library} onChangeText={(v) => setStorage({ library: v })} />
              <View style={{ backgroundColor: colors.tealSoft, borderRadius: 10, padding: 12, gap: 4 }}>
                <Text style={{ color: colors.teal, fontWeight: '700', fontSize: 11, letterSpacing: 1.5 }}>FOLDER LAYOUT</Text>
                <Text style={{ color: colors.navy, fontSize: 12, lineHeight: 18 }}>{st.library || 'Library'}/{mediaPath(year, 'C-437', 'Move-out', `${year}-01-12`, 'Tasks', 'kitchen.jpg')}</Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>Also Issues/ (before + after), Thread/ and Reports/ (the PDF).</Text>
              </View>
            </>
          )}
        </Card>

        <Label>Entrata</Label>
        <Card style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Text style={{ flex: 1, color: colors.navy, fontSize: 16 }}>Entrata integration</Text>
            <Pill label="Planned" tone="progress" />
          </View>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>Not in the first release. The app is wired for it so it can be switched on later without redesign:</Text>
          {['Upcoming move-outs and move-ins create turns automatically (unit, floor plan, date).', 'Unit and floor-plan details are pulled in, so nobody types them.', 'When a turn completes, the unit is marked make-ready complete in Entrata.', 'The completion PDF is attached to the unit or work order.', 'Resident details stay in Entrata. The app stores an opaque reference, not names.'].map((l) => (
            <Text key={l} style={{ color: colors.navy, fontSize: 13, lineHeight: 19 }}>• {l}</Text>
          ))}
          <Field label="Entrata property ID (saved for later)" value={ent.propertyId} onChangeText={(v) => s.updateSettings((x) => ({ ...x, integrations: { entrata: { ...x.integrations.entrata, propertyId: v } } }))} placeholder="e.g. 123456" />
          <Toggle label="Enable Entrata sync" sub="Unavailable until the backend and API credentials exist" value={false} onChange={() => {}} disabled />
        </Card>
      </Body>
    </Screen>
  );
}
