import React, { useState } from 'react';
import { Alert, Text, TextInput, View } from 'react-native';
import { fmtTime, timeAgo } from '../format';
import { AddProof, MediaStrip } from '../media';
import { useStore } from '../store';
import { colors, radius } from '../theme';
import { DraftMedia, Nav, Priority } from '../types';
import { Avatar, Body, Btn, Card, Chip, Field, Header, Label, Pill, Screen, Segmented } from '../ui';
import { canFix, canVerify, ISSUE_STATUS_LABEL } from '../workflow';
import { IssuePill } from './TurnScreen';

const STEPS = ['open', 'in_progress', 'resolved', 'verified'] as const;
export const ROOMS = ['Kitchen', 'Living room', 'Bedroom', 'Bathroom', 'Entry', 'Closet', 'Balcony', 'Other'];

export function IssueScreen({ turnId, issueId, nav }: { turnId: string; issueId: string; nav: Nav }) {
  const s = useStore();
  const turn = s.data.turns.find((t) => t.id === turnId);
  const issue = turn?.issues.find((i) => i.id === issueId);
  const [comment, setComment] = useState('');
  const [why, setWhy] = useState('');
  if (!turn || !issue || !s.role) return null;
  const role = s.role;
  const fixer = canFix(role);
  const checker = canVerify(role);
  const stepIdx = STEPS.indexOf(issue.status);

  const act = (a: 'start' | 'resolve' | 'verify' | 'reopen') => {
    const err = s.issueAction(turnId, issueId, a, a === 'reopen' ? why : undefined);
    if (err) Alert.alert('Can’t do that yet', err);
    else if (a === 'reopen') setWhy('');
  };
  const whyBox = <TextInput value={why} onChangeText={setWhy} placeholder="What still needs fixing? (optional)" placeholderTextColor={colors.faint} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, padding: 10, color: colors.navy }} />;

  return (
    <Screen>
      <Header title={issue.title} subtitle={`Unit ${turn.unit} · ${issue.room}`} onBack={nav.pop} />
      <Body>
        <Card style={{ gap: 12 }}>
          <Text style={{ color: colors.navy, fontSize: 17, lineHeight: 23 }}>{issue.title}</Text>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <IssuePill status={issue.status} />
            <Pill label={issue.priority === 'urgent' ? 'Urgent' : issue.priority === 'low' ? 'Low priority' : 'Normal'} tone={issue.priority === 'urgent' ? 'open' : 'neutral'} />
            <Text style={{ color: colors.muted, fontSize: 12, marginLeft: 'auto' }}>{timeAgo(issue.createdAt)}</Text>
          </View>
          {issue.description ? <Text style={{ color: colors.navy, fontSize: 14, lineHeight: 20 }}>{issue.description}</Text> : null}
          <View style={{ flexDirection: 'row', marginTop: 2 }}>
            {STEPS.map((st, i) => (
              <View key={st} style={{ flex: 1, gap: 6 }}>
                <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= stepIdx ? (stepIdx === 3 ? colors.done : colors.teal) : colors.border, marginRight: i < 3 ? 4 : 0 }} />
                <Text style={{ fontSize: 10, color: i <= stepIdx ? colors.navy : colors.faint, fontWeight: i === stepIdx ? '700' : '400' }}>{ISSUE_STATUS_LABEL[st].replace(' · needs verify', '')}</Text>
              </View>
            ))}
          </View>
          <Text style={{ color: colors.muted, fontSize: 12 }}>
            Reported by {s.nameOf(issue.createdBy)}
            {issue.startedBy ? ` · started by ${s.nameOf(issue.startedBy)}` : ''}
            {issue.resolvedAt ? ` · fixed ${fmtTime(issue.resolvedAt)}` : ''}
            {issue.verifiedBy ? ` · verified by ${s.nameOf(issue.verifiedBy)}` : ''}
          </Text>
        </Card>

        <View style={{ gap: 8 }}>
          <Label>Before ({issue.before.length})</Label>
          <MediaStrip items={issue.before} size={96} />
        </View>

        <View style={{ gap: 8 }}>
          <Label>After · proof of fix ({issue.after.length})</Label>
          <MediaStrip items={issue.after} size={96} />
          {issue.after.length === 0 ? <Text style={{ color: colors.muted, fontSize: 12 }}>The maintenance crew attaches a photo or video of the finished repair before it can be marked fixed.</Text> : null}
          {fixer && issue.status !== 'verified' ? <AddProof onAdd={(m) => s.addIssueMedia(turnId, issueId, 'after', m)} sample="Sample photo" /> : null}
        </View>

        {issue.status === 'open' && fixer ? <Btn label="Start work" onPress={() => act('start')} /> : null}
        {(issue.status === 'in_progress' || issue.status === 'open') && fixer ? <Btn label="Mark fixed" kind={issue.status === 'open' ? 'secondary' : 'primary'} onPress={() => act('resolve')} disabled={issue.after.length === 0} /> : null}
        {issue.status === 'resolved' && checker ? (
          <View style={{ gap: 8 }}>
            <Btn label="Verify the fix" onPress={() => act('verify')} />
            {whyBox}
            <Btn label="Send back" kind="secondary" onPress={() => act('reopen')} />
          </View>
        ) : null}
        {issue.status === 'verified' && checker ? (
          <View style={{ gap: 8 }}>
            {whyBox}
            <Btn label="Reopen issue" kind="secondary" onPress={() => act('reopen')} />
          </View>
        ) : null}
        {issue.status === 'resolved' && !checker ? <Text style={{ color: colors.muted, fontSize: 13 }}>Waiting on a leasing agent, assistant PM or property manager to verify the fix.</Text> : null}
        {issue.status === 'open' && !fixer ? <Text style={{ color: colors.muted, fontSize: 13 }}>Waiting on the maintenance crew to pick this up.</Text> : null}

        <View style={{ gap: 8 }}>
          <Label>Comments</Label>
          {issue.comments.map((c) => (
            <View key={c.id} style={{ flexDirection: 'row', gap: 10 }}>
              <Avatar name={s.nameOf(c.by)} size={28} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.muted, fontSize: 11 }}>{s.nameOf(c.by)} · {timeAgo(c.at)}</Text>
                <Text style={{ color: colors.navy, fontSize: 14, lineHeight: 19 }}>{c.text}</Text>
              </View>
            </View>
          ))}
          <TextInput value={comment} onChangeText={setComment} placeholder="Add a comment" placeholderTextColor={colors.faint} style={{ borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, borderRadius: radius.sm, padding: 12, color: colors.navy }} />
          <Btn label="Post comment" kind="secondary" small disabled={!comment.trim()} onPress={() => { s.addComment(turnId, issueId, comment); setComment(''); }} />
        </View>
      </Body>
    </Screen>
  );
}

export function NewIssueScreen({ turnId, nav }: { turnId: string; nav: Nav }) {
  const s = useStore();
  const turn = s.data.turns.find((t) => t.id === turnId);
  const [title, setTitle] = useState('');
  const [room, setRoom] = useState(ROOMS[0]);
  const [priority, setPriority] = useState<Priority>('normal');
  const [description, setDescription] = useState('');
  const [media, setMedia] = useState<DraftMedia[]>([]);
  const [error, setError] = useState<string | null>(null);
  if (!turn) return null;

  const submit = () => {
    const r = s.createIssue(turnId, { title, room, priority, description, media });
    if (r.error) setError(r.error);
    else nav.pop();
  };

  return (
    <Screen>
      <Header title="Report an issue" subtitle={`Unit ${turn.unit}`} onBack={nav.pop} />
      <Body>
        <Field label="What’s wrong?" value={title} onChangeText={setTitle} placeholder="e.g. Cracked tile near tub" />
        <View style={{ gap: 8 }}>
          <Label>Room</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {ROOMS.map((r) => <Chip key={r} label={r} on={room === r} onPress={() => setRoom(r)} />)}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Label>Priority</Label>
          <Segmented<Priority> value={priority} onChange={setPriority} options={[{ value: 'low', label: 'Low' }, { value: 'normal', label: 'Normal' }, { value: 'urgent', label: 'Urgent' }]} />
        </View>
        <Field label="Details (optional)" value={description} onChangeText={setDescription} multiline placeholder="Anything maintenance should know" />
        <View style={{ gap: 8 }}>
          <Label>Photo or video of the problem (required)</Label>
          <MediaStrip items={media.map((m, i) => ({ ...m, id: 'd' + i, by: s.me!.id, at: Date.now() }))} />
          <AddProof onAdd={(m) => setMedia([...media, ...m])} />
        </View>
        {error ? <Text style={{ color: colors.open }}>{error}</Text> : null}
        <Btn label="Submit issue" onPress={submit} />
        <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>It’s posted to the unit thread, tagged for the maintenance crew.</Text>
      </Body>
    </Screen>
  );
}
