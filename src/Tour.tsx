import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from './theme';
import { useStore } from './store';
import { Nav, ROLE_LABEL } from './types';

export interface TourStep {
  title: string;
  body: string;
  run: (n: Nav) => void;
}

export const TOUR: TourStep[] = [
  {
    title: 'Welcome: Today',
    body: 'Each person lands on what is waiting on them. {role} Tap Next to walk through a move-out.',
    run: (n) => n.goTab('home'),
  },
  {
    title: 'Units in motion',
    body: 'Every move-in and move-out is a “turn” with a stage, progress bar and open-issue count. Unit C-437 is mid make-ready.',
    run: (n) => n.goTab('turns'),
  },
  {
    title: 'Tasks, owners and proof',
    body: 'Tasks can be done in any order, so the crew jumps around as the unit allows. Each has an owner. Tap “Check under-sink plumbing…”, attach a photo, and mark it complete.',
    run: (n) => { n.goTab('turns'); n.push({ name: 'turn', id: 't_c437', tab: 'checklist' }); },
  },
  {
    title: 'Issues: before and after',
    body: 'Problems get a photo or video, then Maintenance fixes them and adds an “after” photo, then Leasing verifies. Open “Stained carpet” and tap Verify the fix.',
    run: (n) => { n.goTab('turns'); n.push({ name: 'turn', id: 't_c437', tab: 'issues' }); },
  },
  {
    title: 'Proof you can hand over',
    body: 'Every photo and video lands here with who captured it and when. Share proof report exports it as text.',
    run: (n) => { n.goTab('turns'); n.push({ name: 'turn', id: 't_c437', tab: 'proof' }); },
  },
  {
    title: 'One thread per unit',
    body: 'Chat like WhatsApp: ✓ sent, ✓✓ read, blue ✓✓ read by everyone (tap ticks to see who). Like, reply to quote a message, or comment under it. Tag a role to flag it for them in the Inbox.',
    run: (n) => { n.goTab('turns'); n.push({ name: 'turn', id: 't_c437', tab: 'thread' }); },
  },
  {
    title: 'Audit trail',
    body: 'Each unit keeps a record of who viewed its thread and who changed the record, with role and time. Open the Audit tab. Everyone on the team can see it.',
    run: (n) => { n.goTab('turns'); n.push({ name: 'turn', id: 't_c437', tab: 'audit' }); },
  },
  {
    title: 'Sign-off rules you control',
    body: 'The Property Manager decides what a unit needs before sign-off: which tasks are required vs optional, whether issues must be verified, and per task whether a photo or video is required or just recommended.',
    run: (n) => { n.goTab('more'); n.push({ name: 'proofRules' }); },
  },
  {
    title: 'PDF report when a unit is done',
    body: 'Unit A-122 is complete. Review the report, pick teammates, and email the PDF. Resident names stay out of the PDF by default. In the demo, review it and tap Preview to see the PDF.',
    run: (n) => { n.goTab('turns'); n.push({ name: 'report', turnId: 't_a122' }); },
  },
  {
    title: 'Security, storage and Entrata',
    body: 'Auto-lock, sessions and name masking live here. Storage & integrations shows the SharePoint plan for photos and videos, and Entrata, which is planned for later.',
    run: (n) => { n.goTab('more'); n.push({ name: 'security' }); },
  },
  {
    title: 'Logins and roles',
    body: 'The Property Manager starts the team and invites each person with a role and designation; they get an email with a one-time code. Use “Preview the app as” to see what each role sees.',
    run: (n) => n.goTab('more'),
  },
];

export function TourCard({ step, nav, onStep, onClose, raised }: { step: number; nav: Nav; onStep: (i: number) => void; onClose: () => void; raised: boolean }) {
  const insets = useSafeAreaInsets();
  const role = useStore().role;
  const s = TOUR[step];
  const who = role === 'manager'
    ? 'You are signed in as the Property Manager, so you see everything.'
    : `You are signed in as ${role ? ROLE_LABEL[role] : 'a team member'}; your tasks and the issues you can act on come first.`;
  const last = step === TOUR.length - 1;
  const go = (i: number) => { onStep(i); TOUR[i].run(nav); };
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: raised ? insets.bottom + 62 : insets.bottom + 10, paddingHorizontal: 12, zIndex: 50, alignItems: 'center' }}>
      <View pointerEvents="box-none" style={{ width: '100%', maxWidth: 560 }}>
      <View style={{ backgroundColor: colors.navyDeep, borderRadius: 16, padding: 16, gap: 8, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12, elevation: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ color: '#9FD0D9', fontSize: 11, fontWeight: '700', letterSpacing: 1.5, flex: 1 }}>GUIDED TOUR · {step + 1}/{TOUR.length}</Text>
          <Pressable onPress={onClose} hitSlop={10}><Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 12 }}>Skip ✕</Text></Pressable>
        </View>
        <Text style={{ color: '#fff', fontSize: 17, fontWeight: '300' }}>{s.title}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.82)', fontSize: 13, lineHeight: 19 }}>{s.body.replace('{role}', who)}</Text>
        <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
          {step > 0 ? (
            <Pressable onPress={() => go(step - 1)} style={{ paddingVertical: 9, paddingHorizontal: 14 }}><Text style={{ color: '#fff', fontSize: 12, fontWeight: '700', letterSpacing: 1 }}>BACK</Text></Pressable>
          ) : null}
          <Pressable onPress={() => (last ? onClose() : go(step + 1))} style={{ backgroundColor: colors.teal, borderRadius: 8, paddingVertical: 9, paddingHorizontal: 18 }}>
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700', letterSpacing: 1 }}>{last ? 'DONE' : 'NEXT'}</Text>
          </Pressable>
        </View>
      </View>
      </View>
    </View>
  );
}
