// Public sign-up: creates the account already confirmed (no email round-trip), so people
// can start using Turnip Crew right away. Either starts a new team (becomes its Property
// Manager) or joins an existing team with its code (waits for the manager's approval).
// Team membership and approval are decided by the database trigger, not by this function.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const ROLES = ['maintenance', 'leasing', 'manager', 'assistant'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  try {
    const b = await req.json();
    const name = String(b.name ?? '').trim().slice(0, 80);
    const email = String(b.email ?? '').trim().toLowerCase();
    const password = String(b.password ?? '');
    const role = String(b.role ?? 'maintenance');
    const newTeam = String(b.newTeam ?? '').trim().slice(0, 80);
    const teamCode = String(b.teamCode ?? '').trim().toUpperCase();
    if (!name) return reply(400, { error: 'Enter your name.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400, { error: 'Enter a valid email address.' });
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      return reply(400, { error: 'Use 8+ characters with at least one letter and one number.' });
    }
    if (!newTeam && !ROLES.includes(role)) return reply(400, { error: 'Choose your role.' });
    if (!newTeam && !teamCode) return reply(400, { error: 'Enter the team code from your property manager, or start a new team.' });

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    if (!newTeam) {
      const { data: t } = await admin.from('teams').select('id').eq('join_code', teamCode).maybeSingle();
      if (!t) return reply(400, { error: 'That team code was not found. Check it with your property manager.' });
    }
    const meta = newTeam ? { name, role: 'manager', new_team: newTeam } : { name, role, team_code: teamCode };
    const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: meta });
    if (error) {
      return reply(400, { error: /registered|exists/i.test(error.message) ? 'That email already has a profile. Sign in instead.' : error.message });
    }
    return reply(200, { ok: true, approved: !!newTeam });
  } catch (e) {
    return reply(500, { error: e instanceof Error ? e.message : 'Server error' });
  }
});
