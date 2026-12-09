import React, { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { shareText } from '../share';
import { fmtDate, fmtTime, timeAgo } from '../format';
import { residentName } from '../settings';
import { AddProof, MediaStrip, MediaTile, useViewer } from '../media';
import { useStore } from '../store';
import { colors, radius } from '../theme';
import { AuditEntry, Media, Message, Nav, Role, ROLE_LABEL, Turn } from '../types';
import { Avatar, Body, Btn, Card, Check, Chip, Empty, Header, Label, Pill, Progress, RolePill, Screen, Segmented, Sheet, useDesktop } from '../ui';
import {
  canDoItem, canReopen, canSeeAudit, finalStageItems, ISSUE_STATUS_LABEL, isComplete, lockReason, progress, proofLabel, proofMet, proofOk, ruleOf, STAGES, stageDone,
  stageItems, statusLabel, TYPE_LABEL, unverifiedIssues,
} from '../workflow';

type Tab = 'checklist' | 'issues' | 'proof' | 'thread' | 'audit';
/** Last tab open per unit, so coming back from an issue or the report lands where you were. */
const lastTabFor: Record<string, Tab> = {};

export function TurnScreen({ id, initialTab, nav }: { id: string; initialTab?: Tab; nav: Nav }) {
  const store = useStore();
  const { data, markRead } = store;
  const turn = data.turns.find((t) => t.id === id);
  const desk = useDesktop(); // computer: the thread sits beside the checklist instead of in a tab
  const [tabState, setTab] = useState<Tab>(initialTab ?? lastTabFor[id] ?? 'checklist');
  useEffect(() => { lastTabFor[id] = tabState; }, [id, tabState]);
  const tab: Tab = desk && tabState === 'thread' ? 'checklist' : tabState; // the thread is docked beside the checklist on a computer
  const threadScroll = React.useRef<any>(null);
  const [openItem, setOpenItem] = useState<string | null>(null);
  const [reopening, setReopening] = useState(false);
  const [reopenWhy, setReopenWhy] = useState('');

  useEffect(() => {
    if (tab === 'thread' || desk) {
      markRead(id);
      store.recordView(id); // audit trail: this person viewed the thread
    }
  }, [tab, desk, turn?.messages.length]);

  if (!turn) return null;
  const p = progress(turn);
  const done = isComplete(turn);
  const issuesOpen = unverifiedIssues(turn).length;
  const sentReport = [...data.reports].reverse().find((r) => r.turnId === turn.id && r.to.length > 0); // emailed/shared, not just previewed
  const canReport = !!store.role && store.role !== 'maintenance';

  const content = (
      <>
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: colors.muted, fontSize: 13 }}>{turn.type === 'move_out' ? 'Outgoing' : 'Incoming'} · {residentName(turn.person, data.settings, store.role === 'manager')}</Text>
            <Text style={{ color: colors.muted, fontSize: 13 }}>{turn.plan}</Text>
          </View>
          <Progress pct={done ? 100 : p.pct} tone={done ? 'done' : 'teal'} />
          <Text style={{ color: colors.navy, fontSize: 13 }}>{p.done} of {p.total} tasks done{issuesOpen ? ` · ${issuesOpen} issue${issuesOpen > 1 ? 's' : ''} to close out` : ''}</Text>
          <Stepper turn={turn} />
        </Card>

        {done ? (
          <Card style={{ backgroundColor: colors.doneSoft, borderColor: colors.doneSoft, gap: 8 }}>
            <Text style={{ color: colors.done, fontWeight: '700' }}>{sentReport ? `Report sent ${timeAgo(sentReport.at)}` : 'Complete. The completion report is ready.'}</Text>
            <Text style={{ color: colors.navy, fontSize: 13, lineHeight: 18 }}>
              {sentReport ? `PDF went to ${sentReport.to.length} teammate${sentReport.to.length === 1 ? '' : 's'}. You can send it again or to someone else.` : 'A PDF of every task, proof photo, issue and sign-off, ready to email to the team.'}
            </Text>
            {canReport ? <Btn label={sentReport ? 'Open report' : 'Review & email report'} small onPress={() => nav.push({ name: 'report', turnId: turn.id })} /> : <Text style={{ color: colors.muted, fontSize: 12 }}>Leasing and management send the report.</Text>}
            {store.role && canReopen(store.role) ? (
              reopening ? (
                <View style={{ gap: 8 }}>
                  <Text style={{ color: colors.navy, fontSize: 13 }}>Reopens the final sign-off ({finalStageItems(turn).length} task{finalStageItems(turn).length === 1 ? '' : 's'}). Everything else stays done.</Text>
                  <TextInput value={reopenWhy} onChangeText={setReopenWhy} placeholder="Why are you reopening it?" placeholderTextColor={colors.faint} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, padding: 10, color: colors.navy, backgroundColor: '#fff' }} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Btn label="Reopen unit" small kind="secondary" onPress={() => { const e = store.reopenTurn(turn.id, reopenWhy); if (e) Alert.alert('Can’t reopen', e); else { setReopening(false); setReopenWhy(''); } }} />
                    <Btn label="Cancel" small kind="ghost" onPress={() => { setReopening(false); setReopenWhy(''); }} />
                  </View>
                </View>
              ) : <Btn label="Reopen unit" small kind="ghost" onPress={() => setReopening(true)} />
            ) : null}
          </Card>
        ) : null}

        <View style={desk ? { maxWidth: 640 } : undefined}><Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'checklist', label: 'Tasks' },
            { value: 'issues', label: `Issues${turn.issues.length ? ` ${turn.issues.length}` : ''}` },
            { value: 'proof', label: 'Proof' },
            ...(desk ? [] : [{ value: 'thread' as Tab, label: 'Thread' }]),
            ...(store.role && canSeeAudit(store.role) ? [{ value: 'audit' as Tab, label: 'Audit' }] : []),
          ]}
        /></View>

        {tab === 'checklist' && (
          <View style={{ gap: 14 }}>
            <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17 }}>Tasks can be done in any order. Start wherever the unit allows.</Text>
            {STAGES[turn.type].map((st, idx) => {
              const items = stageItems(turn, st.key);
              const sd = items.filter((i) => i.done).length;
              return (
                <View key={st.key} style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Label style={{ flex: 1 } as any}>{st.label}</Label>
                    <RolePill role={st.owner} />
                    <Text style={{ color: colors.muted, fontSize: 12 }}>{sd}/{items.length}</Text>
                  </View>
                  <Card style={{ padding: 0 }}>
                    {items.map((it, i) => {
                      const lock = lockReason(turn, it);
                      const rule = ruleOf(data.settings, turn, it);
                      return (
                        <Pressable key={it.id} onPress={() => setOpenItem(it.id)} style={({ pressed }) => ({ padding: 13, flexDirection: 'row', gap: 12, alignItems: 'center', borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, opacity: pressed ? 0.7 : 1 })}>
                          <Check done={it.done} locked={!!lock} />
                          <View style={{ flex: 1, gap: 4 }}>
                            <Text style={{ color: it.done ? colors.muted : colors.navy, fontSize: 14, lineHeight: 19 }}>{it.text}</Text>
                            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                              {it.owner !== st.owner ? <Pill label={ROLE_LABEL[it.owner]} tone="teal" /> : null}
                              {rule.essential === false ? <Pill label="Optional" tone="neutral" /> : null}
                              {rule.proof !== 'none' ? <Pill label={it.done || it.media.length ? `${it.media.length} proof` : proofLabel(rule)} tone={it.done ? 'done' : it.media.length ? 'teal' : rule.required ? 'progress' : 'neutral'} /> : null}
                              {it.done && it.doneBy ? <Text style={{ color: colors.faint, fontSize: 11 }}>{store.nameOf(it.doneBy).split(' ')[0]} · {timeAgo(it.doneAt!)}</Text> : null}
                            </View>
                          </View>
                          <Text style={{ color: colors.faint, fontSize: 20 }}>›</Text>
                        </Pressable>
                      );
                    })}
                  </Card>
                </View>
              );
            })}
          </View>
        )}

        {tab === 'issues' && (
          <View style={{ gap: 12 }}>
            <Btn label="+ Report an issue" onPress={() => nav.push({ name: 'newIssue', turnId: turn.id })} />
            {turn.issues.length === 0 ? <Empty title="No issues logged" body="Anything broken, damaged or dirty gets a photo and goes here, so it’s fixed and verified before the unit moves on." /> : null}
            {turn.issues.map((i) => (
              <Card key={i.id} onPress={() => nav.push({ name: 'issue', turnId: turn.id, issueId: i.id })} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Text style={{ flex: 1, color: colors.navy, fontSize: 16 }} numberOfLines={2}>{i.title}</Text>
                  <IssuePill status={i.status} />
                </View>
                <Text style={{ color: colors.muted, fontSize: 12 }}>{i.room} · {i.priority === 'urgent' ? 'URGENT · ' : ''}reported {timeAgo(i.createdAt)} by {store.nameOf(i.createdBy).split(' ')[0]}</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {i.before.slice(0, 2).map((m) => <MediaTile key={m.id} m={m} size={52} />)}
                  {i.after.slice(0, 2).map((m) => <MediaTile key={m.id} m={m} size={52} />)}
                </View>
              </Card>
            ))}
          </View>
        )}

        {tab === 'proof' && <ProofTab turn={turn} />}
        {tab === 'thread' && !desk && <ThreadTab turn={turn} scrollRef={threadScroll} />}
        {tab === 'audit' && store.role && canSeeAudit(store.role) && <AuditTab turn={turn} />}
      </>
  );

  return (
    <Screen>
      <Header title={`Unit ${turn.unit}`} subtitle={`${TYPE_LABEL[turn.type]} · ${fmtDate(turn.date)}`} onBack={nav.pop} right={<Pill label={statusLabel(turn)} tone={done ? 'done' : 'navy'} />} />
      {desk ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ flex: 1 }}><Body full>{content}</Body></View>
          <View style={{ width: 440, backgroundColor: colors.white, borderLeftWidth: 1, borderLeftColor: colors.border }}>
            <View style={{ paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Text style={{ color: colors.navy, fontSize: 17, fontWeight: '600' }}>Thread</Text>
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>Everyone on the unit sees this conversation</Text>
            </View>
            <ScrollView ref={threadScroll} contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled"><ThreadTab turn={turn} scrollRef={threadScroll} /></ScrollView>
          </View>
        </View>
      ) : <Body scrollRef={tab === 'thread' ? threadScroll : undefined}>{content}</Body>}

      <ItemSheet turn={turn} itemId={openItem} onClose={() => setOpenItem(null)} />
    </Screen>
  );
}

export function IssuePill({ status }: { status: keyof typeof ISSUE_STATUS_LABEL }) {
  const tone = status === 'open' ? 'open' : status === 'in_progress' ? 'progress' : status === 'resolved' ? 'teal' : 'done';
  return <Pill label={ISSUE_STATUS_LABEL[status]} tone={tone} />;
}

function Stepper({ turn }: { turn: Turn }) {
  const stages = STAGES[turn.type];
  const curIdx = -1;
  return (
    <View style={{ flexDirection: 'row', marginTop: 4 }}>
      {stages.map((s, i) => {
        const state = stageDone(turn, s.key) ? 'done' : stageItems(turn, s.key).some((x) => x.done) ? 'cur' : 'todo';
        return (
          <View key={s.key} style={{ flex: 1, alignItems: 'center', gap: 5 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
              <View style={{ flex: 1, height: 2, backgroundColor: i === 0 ? 'transparent' : state !== 'todo' ? colors.teal : colors.border }} />
              <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: state === 'done' ? colors.teal : state === 'cur' ? colors.navy : colors.white, borderWidth: 1.5, borderColor: state === 'todo' ? colors.border : state === 'cur' ? colors.navy : colors.teal }}>
                <Text style={{ color: state === 'todo' ? colors.faint : colors.white, fontSize: 11, fontWeight: '700' }}>{state === 'done' ? '✓' : i + 1}</Text>
              </View>
              <View style={{ flex: 1, height: 2, backgroundColor: i === stages.length - 1 ? 'transparent' : state === 'done' ? colors.teal : colors.border }} />
            </View>
            <Text style={{ color: state === 'cur' ? colors.navy : colors.muted, fontSize: 10, textAlign: 'center', fontWeight: state === 'cur' ? '700' : '400' }} numberOfLines={2}>{s.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

// ── Task detail / proof sheet ──
function ItemSheet({ turn, itemId, onClose }: { turn: Turn; itemId: string | null; onClose: () => void }) {
  const s = useStore();
  const [note, setNote] = useState('');
  const item = turn.items.find((i) => i.id === itemId);
  useEffect(() => setNote(''), [itemId]);
  const role = s.role as Role;
  const sheetTitle = item?.text ?? '';
  const lock = item ? lockReason(turn, item) : null;
  const mine = item ? canDoItem(role, item) : false;
  const rule = item ? ruleOf(s.data.settings, turn, item) : { proof: 'none' as const, required: false };
  const sampleKind = rule.proof === 'video' ? 'video' : 'photo';

  const complete = () => {
    if (!item) return;
    const err = s.completeItem(turn.id, item.id, note);
    if (err) Alert.alert('Can’t complete yet', err);
    else onClose();
  };

  return (
    <Sheet visible={!!item} onClose={onClose} title={sheetTitle}>
      {item ? (
        <>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <RolePill role={item.owner} />
            <Pill label={proofLabel(rule)} tone={rule.required && rule.proof !== 'none' ? 'progress' : 'neutral'} />
            {item.done ? <Pill label="Done" tone="done" /> : null}
          </View>

          {item.done ? (
            <Card style={{ backgroundColor: colors.doneSoft, borderColor: colors.doneSoft }}>
              <Text style={{ color: colors.done, fontWeight: '600' }}>Completed by {s.nameOf(item.doneBy!)}</Text>
              <Text style={{ color: colors.done, fontSize: 12, marginTop: 2 }}>{fmtTime(item.doneAt!)}{item.doneAs && item.doneAs !== 'manager' ? ` · as ${ROLE_LABEL[item.doneAs]}` : ''}</Text>
              {item.note ? <Text style={{ color: colors.navy, marginTop: 8 }}>“{item.note}”</Text> : null}
            </Card>
          ) : null}

          {lock && !item.done ? (
            <Card style={{ backgroundColor: colors.progressSoft, borderColor: colors.progressSoft }}>
              <Text style={{ color: colors.progress, fontSize: 13 }}>🔒 {lock}.</Text>
            </Card>
          ) : null}

          {rule.proof !== 'none' || item.media.length ? (
            <View style={{ gap: 8 }}>
              <Label>Proof ({item.media.length})</Label>
              <MediaStrip items={item.media} onRemove={!item.done && mine && !lock ? (mid) => s.removeItemMedia(turn.id, item.id, mid) : undefined} />
              {!item.done && mine && !lock ? <AddProof onAdd={(m) => s.addItemMedia(turn.id, item.id, m)} sample={sampleKind === 'video' ? 'Sample video' : 'Sample photo'} sampleKind={sampleKind} /> : null}
              {!item.done && !proofMet(item, rule) ? <Text style={{ color: colors.muted, fontSize: 12 }}>{rule.required ? `${proofLabel(rule)} before this task can be marked complete.` : `${proofLabel(rule)}. You can complete without it; that is logged in the audit trail.`}</Text> : null}
            </View>
          ) : null}

          {!item.done && mine && !lock ? (
            <>
              <TextInput value={note} onChangeText={setNote} placeholder="Add a note (optional)" placeholderTextColor={colors.faint} multiline style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, padding: 12, minHeight: 64, color: colors.navy, textAlignVertical: 'top' }} />
              <Btn label={!proofMet(item, rule) && !rule.required && rule.proof !== 'none' ? 'Complete without proof' : 'Mark complete'} onPress={complete} disabled={!proofOk(item, rule)} />
            </>
          ) : null}

          {!item.done && !mine ? <Text style={{ color: colors.muted, fontSize: 13 }}>This task belongs to {ROLE_LABEL[item.owner]}. You can follow along here and in the thread.</Text> : null}
          {item.done && canReopen(role) ? (
            <>
              <TextInput value={note} onChangeText={setNote} placeholder="Reason for reopening (optional)" placeholderTextColor={colors.faint} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, padding: 10, color: colors.navy }} />
              <Btn label="Reopen task" kind="secondary" small onPress={() => { const e = s.reopenItem(turn.id, item.id, note); if (e) Alert.alert('Can’t reopen', e); else { setNote(''); onClose(); } }} />
            </>
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}

// ── Proof gallery + shareable report ──
function ProofTab({ turn }: { turn: Turn }) {
  const s = useStore();
  const viewer = useViewer();
  type Entry = { key: string; m: Media[]; title: string; sub: string; at: number };
  const entries: Entry[] = [];
  turn.items.forEach((i) => i.media.length && entries.push({ key: i.id, m: i.media, title: i.text, sub: `Task · ${i.doneBy ? 'done by ' + s.nameOf(i.doneBy) : 'in progress'}`, at: i.doneAt ?? i.media[0].at }));
  turn.issues.forEach((i) => {
    if (i.before.length) entries.push({ key: i.id + 'b', m: i.before, title: `${i.title}`, sub: `Issue · BEFORE · ${s.nameOf(i.createdBy)}`, at: i.before[0].at });
    if (i.after.length) entries.push({ key: i.id + 'a', m: i.after, title: `${i.title}`, sub: `Issue · AFTER · ${s.nameOf(i.resolvedBy ?? i.after[0].by)}`, at: i.after[0].at });
  });
  turn.messages.forEach((m) => m.media.length && entries.push({ key: m.id, m: m.media, title: m.text || 'Shared in thread', sub: `Thread · ${s.nameOf(m.by)}`, at: m.at }));
  entries.sort((a, b) => b.at - a.at);
  const photos = entries.reduce((n, e) => n + e.m.filter((x) => x.kind === 'photo').length, 0);
  const videos = entries.reduce((n, e) => n + e.m.filter((x) => x.kind === 'video').length, 0);

  const share = () => {
    const lines: string[] = [];
    lines.push(`TURNIP CREW · PROOF REPORT`, `Unit ${turn.unit} · ${TYPE_LABEL[turn.type]} · ${fmtDate(turn.date)}`, `Status: ${statusLabel(turn)} · ${progress(turn).done}/${progress(turn).total} tasks`, '');
    STAGES[turn.type].forEach((st) => {
      lines.push(st.label.toUpperCase());
      stageItems(turn, st.key).forEach((i) => lines.push(`  ${i.done ? '[x]' : '[ ]'} ${i.text}${i.done ? ` — ${s.nameOf(i.doneBy!)}, ${fmtTime(i.doneAt!)}, ${i.media.length} proof` : ''}`));
      lines.push('');
    });
    if (turn.issues.length) {
      lines.push('ISSUES');
      turn.issues.forEach((i) => lines.push(`  • ${i.title} (${i.room}) — ${ISSUE_STATUS_LABEL[i.status]}; ${i.before.length} before / ${i.after.length} after${i.verifiedAt ? `; verified by ${s.nameOf(i.verifiedBy!)} ${fmtTime(i.verifiedAt)}` : ''}`));
    }
    shareText(lines.join('\n'), `Unit ${turn.unit} proof report`);
  };

  return (
    <View style={{ gap: 12 }}>
      <Card style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
        <Count n={photos} l="Photos" />
        <Count n={videos} l="Videos" />
        <Count n={turn.items.filter((i) => i.done).length} l="Tasks proven" />
      </Card>
      <Btn label="Share proof report" kind="secondary" onPress={share} />
      {entries.length === 0 ? <Empty title="No proof yet" body="Photos and videos attached to tasks, issues and the thread collect here with who captured them and when." /> : null}
      {entries.map((e) => (
        <Card key={e.key} style={{ gap: 10 }}>
          <View>
            <Text style={{ color: colors.navy, fontSize: 14 }} numberOfLines={2}>{e.title}</Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{e.sub} · {fmtTime(e.at)}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {e.m.map((m, i) => <MediaTile key={m.id} m={m} onPress={() => viewer.open(e.m, i)} />)}
          </View>
        </Card>
      ))}
    </View>
  );
}

function Count({ n, l }: { n: number; l: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ color: colors.navy, fontSize: 26, fontWeight: '300' }}>{n}</Text>
      <Text style={{ color: colors.muted, fontSize: 11 }}>{l}</Text>
    </View>
  );
}

// ── Thread ──
export function ThreadTab({ turn, scrollRef }: { turn: Turn; scrollRef?: React.RefObject<any> }) {
  const s = useStore();
  // Chat opens at the newest message and follows new ones, instead of starting at the oldest.
  useEffect(() => { const h = setTimeout(() => scrollRef?.current?.scrollToEnd({ animated: true }), 120); return () => clearTimeout(h); }, [turn.id, turn.messages.length]);
  const [text, setText] = useState('');
  const [mentions, setMentions] = useState<Role[]>([]);
  const [media, setMedia] = useState<import('../types').DraftMedia[]>([]);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [openComments, setOpenComments] = useState<string | null>(null);
  const [openReceipts, setOpenReceipts] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const roles: Role[] = ['maintenance', 'leasing', 'manager', 'assistant'];

  // When each person last read this thread: thread views in the audit trail, plus their read marker.
  const lastRead: Record<string, number> = {};
  turn.audit.forEach((a) => { if (a.kind === 'view') lastRead[a.by] = Math.max(lastRead[a.by] ?? 0, a.at); });
  Object.entries(s.data.reads).forEach(([k, v]) => { const [u, tid] = k.split(':'); if (tid === turn.id) lastRead[u] = Math.max(lastRead[u] ?? 0, v); });
  const team = s.data.users.filter((u) => u.active && u.hash);
  const recipients = (m: Message) => team.filter((u) => u.id !== m.by);
  const readers = (m: Message) => recipients(m).filter((u) => (lastRead[u.id] ?? 0) >= m.at);

  const send = () => {
    s.postMessage(turn.id, text, mentions, media, replyTo?.id);
    setText(''); setMentions([]); setMedia([]); setReplyTo(null);
  };
  const byId = (id?: string) => turn.messages.find((m) => m.id === id);
  const first = (id: string) => s.nameOf(id).split(' ')[0];

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: colors.faint, fontSize: 11, textAlign: 'center' }}>✓ sent · ✓✓ read by some · <Text style={{ color: colors.read }}>✓✓</Text> read by everyone</Text>
      {turn.messages.length === 0 ? <Empty title="No messages yet" body="Use the thread to coordinate. Tag a role to flag the message for them in the Inbox." /> : null}
      {turn.messages.map((m) => {
        if (m.system) {
          return (
            <View key={m.id} style={{ alignItems: 'center', paddingHorizontal: 12, paddingVertical: 2 }}>
              <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>{m.text}</Text>
              <Text style={{ color: colors.faint, fontSize: 10, marginTop: 1 }}>{timeAgo(m.at)}</Text>
            </View>
          );
        }
        const mine = m.by === s.me?.id;
        const r = readers(m);
        const all = recipients(m).length > 0 && r.length === recipients(m).length;
        const quoted = byId(m.replyTo);
        const likes = m.likes ?? [];
        const iLiked = !!s.me && likes.includes(s.me.id);
        const comments = m.comments ?? [];
        return (
          <View key={m.id} style={{ flexDirection: mine ? 'row-reverse' : 'row', gap: 8, alignItems: 'flex-start' }}>
            <Avatar name={s.nameOf(m.by)} size={30} />
            <View style={{ maxWidth: '80%', gap: 4, alignItems: mine ? 'flex-end' : 'flex-start' }}>
              <Text style={{ color: colors.muted, fontSize: 11 }}>{s.nameOf(m.by)} · {timeAgo(m.at)}</Text>
              <View style={{ backgroundColor: mine ? colors.navy : colors.white, borderWidth: mine ? 0 : 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 13, paddingVertical: 9, gap: 6 }}>
                {quoted ? (
                  <View style={{ borderLeftWidth: 3, borderLeftColor: colors.teal, backgroundColor: mine ? 'rgba(255,255,255,0.1)' : colors.tealSoft, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 5 }}>
                    <Text style={{ color: mine ? '#9FD0D9' : colors.teal, fontSize: 11, fontWeight: '700' }}>{quoted.system ? 'Update' : first(quoted.by)}</Text>
                    <Text style={{ color: mine ? 'rgba(255,255,255,0.8)' : colors.muted, fontSize: 12 }} numberOfLines={2}>{quoted.text || 'Attachment'}</Text>
                  </View>
                ) : null}
                {m.mentions.length ? <Text style={{ color: mine ? '#9FD0D9' : colors.teal, fontSize: 12, fontWeight: '600' }}>{m.mentions.map((x) => '@' + ROLE_LABEL[x]).join(' ')}</Text> : null}
                {m.text ? <Text style={{ color: mine ? colors.white : colors.navy, fontSize: 14, lineHeight: 19 }}>{m.text}</Text> : null}
                {m.media.length ? <MediaStrip items={m.media} size={64} /> : null}
                {mine ? (
                  <Pressable onPress={() => setOpenReceipts(openReceipts === m.id ? null : m.id)} hitSlop={8} style={{ alignSelf: 'flex-end' }}>
                    <Text style={{ color: all ? '#7FD3E3' : 'rgba(255,255,255,0.6)', fontSize: 15, fontWeight: '700', letterSpacing: -3 }}>{r.length ? '✓✓' : '✓'}</Text>
                  </Pressable>
                ) : null}
              </View>
              {openReceipts === m.id ? (
                <Text style={{ color: colors.muted, fontSize: 11 }}>
                  {r.length ? `Read by ${r.map((u) => u.name.split(' ')[0]).join(', ')}` : 'Not read yet'}
                  {recipients(m).length > r.length ? ` · not yet: ${recipients(m).filter((u) => !r.includes(u)).map((u) => u.name.split(' ')[0]).join(', ')}` : ''}
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
                <Pressable onPress={() => s.toggleLike(turn.id, m.id)} hitSlop={6}>
                  <Text style={{ color: iLiked ? colors.teal : colors.muted, fontSize: 12, fontWeight: iLiked ? '700' : '500' }}>👍 {likes.length ? likes.length : 'Like'}</Text>
                </Pressable>
                <Pressable onPress={() => setReplyTo(m)} hitSlop={6}><Text style={{ color: colors.muted, fontSize: 12 }}>↩ Reply</Text></Pressable>
                <Pressable onPress={() => { setOpenComments(openComments === m.id ? null : m.id); setComment(''); }} hitSlop={6}>
                  <Text style={{ color: comments.length ? colors.teal : colors.muted, fontSize: 12 }}>💬 {comments.length ? `${comments.length} comment${comments.length > 1 ? 's' : ''}` : 'Comment'}</Text>
                </Pressable>
              </View>
              {likes.length ? <Text style={{ color: colors.faint, fontSize: 10 }}>Liked by {likes.map(first).join(', ')}</Text> : null}
              {openComments === m.id ? (
                <View style={{ alignSelf: 'stretch', minWidth: 240, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 10, gap: 8 }}>
                  {comments.map((c) => (
                    <View key={c.id} style={{ flexDirection: 'row', gap: 8 }}>
                      <Avatar name={s.nameOf(c.by)} size={22} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.navy, fontSize: 13 }}><Text style={{ fontWeight: '700' }}>{first(c.by)} </Text>{c.text}</Text>
                        <Text style={{ color: colors.faint, fontSize: 10 }}>{timeAgo(c.at)}</Text>
                      </View>
                    </View>
                  ))}
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <TextInput value={comment} onChangeText={setComment} placeholder="Write a comment…" placeholderTextColor={colors.faint} style={{ flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, color: colors.navy, fontSize: 13 }} />
                    <Btn label="Post" small onPress={() => { s.commentOnMessage(turn.id, m.id, comment); setComment(''); }} disabled={!comment.trim()} />
                  </View>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}

      <Card style={{ gap: 10, marginTop: 6 }}>
        {replyTo ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderLeftWidth: 3, borderLeftColor: colors.teal, backgroundColor: colors.tealSoft, borderRadius: 6, padding: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.teal, fontSize: 11, fontWeight: '700' }}>Replying to {first(replyTo.by)}</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{replyTo.text || 'Attachment'}</Text>
            </View>
            <Pressable onPress={() => setReplyTo(null)} hitSlop={8}><Text style={{ color: colors.muted }}>✕</Text></Pressable>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {roles.map((x) => (
            <Chip key={x} label={'@' + ROLE_LABEL[x]} on={mentions.includes(x)} onPress={() => setMentions(mentions.includes(x) ? mentions.filter((y) => y !== x) : [...mentions, x])} />
          ))}
        </View>
        <TextInput value={text} onChangeText={setText} placeholder={replyTo ? 'Write your reply…' : 'Message the team…'} placeholderTextColor={colors.faint} multiline onKeyPress={(e) => { const ne: any = e.nativeEvent; if (Platform.OS === 'web' && ne.key === 'Enter' && !ne.shiftKey) { (e as any).preventDefault?.(); if (text.trim() || media.length) send(); } }} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, padding: 12, minHeight: 60, color: colors.navy, textAlignVertical: 'top' }} />
        {media.length ? <Text style={{ color: colors.teal, fontSize: 12 }}>{media.length} attachment{media.length > 1 ? 's' : ''} ready</Text> : null}
        <AddProof onAdd={(x) => setMedia([...media, ...x])} />
        <Btn label={replyTo ? 'Send reply' : 'Send'} onPress={send} disabled={!text.trim() && media.length === 0} />
      </Card>
    </View>
  );
}

// ── Audit trail (everyone on the team) ──
function AuditTab({ turn }: { turn: Turn }) {
  const s = useStore();
  const [f, setF] = useState<'all' | 'view' | 'update'>('all');
  const list = [...turn.audit].reverse().filter((a) => f === 'all' || a.kind === f);
  const lastUpdate = [...turn.audit].reverse().find((a) => a.kind === 'update');
  const latestView: Record<string, AuditEntry> = {};
  turn.audit.forEach((a) => { if (a.kind === 'view') latestView[a.by] = a; });
  const viewers = Object.values(latestView).sort((a, b) => b.at - a.at);

  const share = () => {
    const lines = [`UNIT ${turn.unit} · AUDIT TRAIL`, `${TYPE_LABEL[turn.type]} · exported ${fmtTime(Date.now())}`, ''];
    [...turn.audit].reverse().forEach((a) => lines.push(`${fmtTime(a.at)} · ${s.nameOf(a.by)} (${ROLE_LABEL[a.as]}) · ${a.kind === 'view' ? 'VIEW' : 'UPDATE'} · ${a.action}${a.detail ? ` — ${a.detail}` : ''}`));
    shareText(lines.join('\n'), `Unit ${turn.unit} audit trail`);
  };

  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 8 }}>
        <Label>Record</Label>
        <Text style={{ color: colors.navy, fontSize: 14 }}>
          {lastUpdate ? `Last updated by ${s.nameOf(lastUpdate.by)} · ${fmtTime(lastUpdate.at)}` : 'No updates yet'}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 12 }}>{turn.audit.length} events · {turn.audit.filter((a) => a.kind === 'view').length} thread views · {turn.audit.filter((a) => a.kind === 'update').length} changes</Text>
      </Card>
      <Card style={{ gap: 8 }}>
        <Label>Who has seen the thread</Label>
        {viewers.length === 0 ? <Text style={{ color: colors.muted, fontSize: 13 }}>No one yet.</Text> : null}
        {viewers.map((v) => (
          <View key={v.by} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar name={s.nameOf(v.by)} size={28} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.navy, fontSize: 14 }}>{s.nameOf(v.by)}</Text>
              <Text style={{ color: colors.muted, fontSize: 11 }}>{ROLE_LABEL[v.as]}</Text>
            </View>
            <Text style={{ color: colors.muted, fontSize: 12 }}>{timeAgo(v.at)}</Text>
          </View>
        ))}
      </Card>
      <Segmented<'all' | 'view' | 'update'> value={f} onChange={setF} options={[{ value: 'all', label: 'All' }, { value: 'view', label: 'Views' }, { value: 'update', label: 'Changes' }]} />
      <Card style={{ padding: 0 }}>
        {list.map((a, i) => (
          <View key={a.id} style={{ padding: 13, gap: 3, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pill label={a.kind === 'view' ? 'VIEW' : 'CHANGE'} tone={a.kind === 'view' ? 'neutral' : 'teal'} />
              <Text style={{ color: colors.navy, fontSize: 14, flex: 1 }} numberOfLines={1}>{a.action}</Text>
            </View>
            {a.detail ? <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={2}>{a.detail}</Text> : null}
            <Text style={{ color: colors.faint, fontSize: 11 }}>{s.nameOf(a.by)} · {ROLE_LABEL[a.as]} · {fmtTime(a.at)}</Text>
          </View>
        ))}
        {list.length === 0 ? <Text style={{ padding: 14, color: colors.muted }}>Nothing recorded.</Text> : null}
      </Card>
      <Btn label="Share audit trail" kind="secondary" onPress={share} />
    </View>
  );
}
