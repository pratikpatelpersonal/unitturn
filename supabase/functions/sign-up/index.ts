// Public sign-up: creates the account already confirmed (no email round-trip).
// Two paths only (teams are invite-only):
//  - start a new team: the person becomes its Property Manager (decided by the database trigger);
//  - accept an invite: email + one-time code from the Property Manager; the person joins that
//    team with the role and designation the manager chose, already approved.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const INVITE_DAYS = 14; // an invite code stops working after this
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  try {
    const b = await req.json();
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const okPw = (p: string) => p.length >= 8 && /[A-Za-z]/.test(p) && /[0-9]/.test(p);

    if (b.inviteCode) {
      const email = String(b.email ?? '').trim().toLowerCase();
      const raw = String(b.inviteCode ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const code = raw.length === 8 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw;
      const password = String(b.password ?? '');
      if (!okPw(password)) return reply(400, { error: 'Use 8+ characters with at least one letter and one number.' });
      const { data: inv } = await admin.from('invites').select('id, team_id, name, role, title, email, invited_at')
        .eq('email', email).eq('code', code).is('accepted_at', null).is('cancelled_at', null).maybeSingle();
      if (!inv) return reply(400, { error: 'That email and invite code do not match an open invite. Ask your property manager to resend it.' });
      if (Date.now() - Date.parse(inv.invited_at) > INVITE_DAYS * 86400000) return reply(400, { error: 'That invite code has expired. Ask your property manager to resend it.' });
      let userId: string;
      const { data, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { name: inv.name, role: inv.role, title: inv.title },
      });
      if (!error) userId = data.user.id;
      else if (/registered|exists/i.test(error.message)) {
        // The email already has a login (e.g. a deactivated account or a previous team): the password
        // they just typed must be that login's password; then the existing profile joins this team.
        const anon = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
        const { data: s, error: e1 } = await anon.auth.signInWithPassword({ email, password });
        if (e1 || !s.user) return reply(400, { error: 'That email already has a Turnip Crew login. Enter that login’s password to join (use Forgot password on the sign-in screen if you don’t remember it).' });
        userId = s.user.id;
        await anon.auth.signOut();
      } else return reply(400, { error: error.message });
      const { error: e2 } = await admin.from('profiles').update({
        team_id: inv.team_id, approved: true, active: true, role: inv.role, name: inv.name, title: inv.title,
      }).eq('id', userId);
      if (e2) return reply(500, { error: e2.message });
      await admin.from('invites').update({ accepted_at: new Date().toISOString() }).eq('id', inv.id);
      return reply(200, { ok: true, approved: true });
    }

    const name = String(b.name ?? '').trim().slice(0, 80);
    const email = String(b.email ?? '').trim().toLowerCase();
    const password = String(b.password ?? '');
    const newTeam = String(b.newTeam ?? '').trim().slice(0, 80);
    if (!name) return reply(400, { error: 'Enter your name.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400, { error: 'Enter a valid email address.' });
    if (!okPw(password)) return reply(400, { error: 'Use 8+ characters with at least one letter and one number.' });
    if (!newTeam) return reply(400, { error: 'Teams are invite-only. Ask your property manager for an invite, or start a new team.' });
    const meta = { name, role: 'manager', new_team: newTeam };
    const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: meta });
    if (error) {
      return reply(400, { error: /registered|exists/i.test(error.message) ? 'That email already has a profile. Sign in instead.' : error.message });
    }
    return reply(200, { ok: true, approved: true });
  } catch (e) {
    return reply(500, { error: e instanceof Error ? e.message : 'Server error' });
  }
});
