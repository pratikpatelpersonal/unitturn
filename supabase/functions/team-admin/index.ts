// Manager-only team administration: add a member with a temporary password, or set a
// member's password. Runs with the service key on the server; the caller must be an
// approved, active Property Manager, and can only touch people on their own team.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const ROLES = ['maintenance', 'leasing', 'manager', 'assistant'];
const okPassword = (p: unknown) => typeof p === 'string' && p.length >= 8 && /[A-Za-z]/.test(p) && /[0-9]/.test(p);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: { user } } = await caller.auth.getUser();
    if (!user) return reply(401, { error: 'Please sign in again.' });

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: me } = await admin.from('profiles').select('team_id, role, approved, active').eq('id', user.id).single();
    if (!me || me.role !== 'manager' || !me.approved || !me.active || !me.team_id) {
      return reply(403, { error: 'Only the property manager can do this.' });
    }

    const body = await req.json();
    if (body.action === 'create_member') {
      const name = String(body.name ?? '').trim();
      const email = String(body.email ?? '').trim().toLowerCase();
      const role = String(body.role ?? '');
      if (!name) return reply(400, { error: 'Enter a name.' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400, { error: 'Enter a valid email address.' });
      if (!ROLES.includes(role)) return reply(400, { error: 'Choose a role.' });
      if (!okPassword(body.password)) return reply(400, { error: 'Use 8+ characters with at least one letter and one number.' });
      const { data, error } = await admin.auth.admin.createUser({
        email, password: body.password, email_confirm: true, user_metadata: { name, role },
      });
      if (error) return reply(400, { error: /registered|exists/i.test(error.message) ? 'That email already has an account.' : error.message });
      const { error: e2 } = await admin.from('profiles').update({
        team_id: me.team_id, approved: true, active: true, role, name, title: String(body.title ?? '').trim(),
      }).eq('id', data.user.id);
      if (e2) return reply(500, { error: e2.message });
      return reply(200, { id: data.user.id });
    }

    if (body.action === 'set_password') {
      if (!okPassword(body.password)) return reply(400, { error: 'Use 8+ characters with at least one letter and one number.' });
      const { data: target } = await admin.from('profiles').select('team_id').eq('id', body.user_id).single();
      if (!target || target.team_id !== me.team_id) return reply(404, { error: 'Person not found on your team.' });
      const { error } = await admin.auth.admin.updateUserById(body.user_id, { password: body.password });
      if (error) return reply(400, { error: error.message });
      return reply(200, { ok: true });
    }

    return reply(400, { error: 'Unknown action.' });
  } catch (e) {
    return reply(500, { error: e instanceof Error ? e.message : 'Server error' });
  }
});
