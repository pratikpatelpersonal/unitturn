/**
 * Generates SQL that loads the demo property into a fresh Turnip Crew database:
 * one team, Ariff McLaren (Property Manager) plus four teammates, and the sample units.
 *
 *   DEMO_PW='…' npm run demo-sql > /some/private/place/demo.sql
 *
 * The password is read from the environment and never written into the repo.
 */
import { randomBytes, randomUUID } from 'crypto';
import { buildSeed } from '../src/seed';

const pw = process.env.DEMO_PW;
if (!pw) { console.error('Set DEMO_PW'); process.exit(1); }

const q = (v: unknown) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);

(async () => {
  const seed = await buildSeed();
  const team = randomUUID();
  const idMap = new Map(seed.users.map((u) => [u.id, randomUUID()]));
  const remap = (s: string) => { for (const [a, b] of idMap) s = s.split(`"${a}"`).join(`"${b}"`); return s; };

  // The audit table stamps server time on insert; switch that off while loading the demo history.
  const out: string[] = ['begin;', 'alter table public.audit disable trigger audit_stamp;', `insert into public.teams (id, name) values (${q(team)}, 'Demo Property');`];
  for (const u of seed.users) {
    const id = idMap.get(u.id)!;
    const pass = u.id === 'u_demo' ? pw : randomBytes(24).toString('base64url'); // teammates: placeholder logins nobody knows
    const meta = JSON.stringify({ name: u.name, role: u.role });
    out.push(
      `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
       values ('00000000-0000-0000-0000-000000000000', ${q(id)}, 'authenticated', 'authenticated', ${q(u.email)}, crypt(${q(pass)}, gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', ${q(meta)}, now(), now(), '', '', '', '');`,
      `insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
       values (gen_random_uuid(), ${q(id)}, ${q(id)}, ${q(JSON.stringify({ sub: id, email: u.email, email_verified: true }))}, 'email', now(), now(), now());`,
      `update public.profiles set team_id = ${q(team)}, name = ${q(u.name)}, role = ${q(u.role)}, title = ${q(u.title)}, approved = true, active = true where id = ${q(id)};`,
    );
  }
  for (const t of seed.turns) {
    const { audit, ...doc } = t;
    out.push(`insert into public.turns (id, team_id, doc, created_by) values (${q(t.id)}, ${q(team)}, ${q(remap(JSON.stringify(doc)))}::jsonb, ${q(idMap.get(t.createdBy) ?? idMap.get('u_demo'))});`);
    for (const a of audit) {
      out.push(`insert into public.audit (id, team_id, turn_id, at, by, as_role, kind, action, detail) values (${q(a.id)}, ${q(team)}, ${q(t.id)}, to_timestamp(${a.at / 1000}), ${q(idMap.get(a.by) ?? idMap.get('u_demo'))}, ${q(a.as)}, ${q(a.kind)}, ${q(a.action)}, ${q(a.detail)});`);
    }
  }
  out.push('alter table public.audit enable trigger audit_stamp;', 'commit;');
  if (process.env.FORMAT === 'json') {
    // Same data as JSON (team-less), for loading through the app's own API.
    // Ids here are the seed's placeholders (u_demo, u_marcus…); the loader swaps in real account ids by email.
    const uid = (x: string) => x;
    console.log(JSON.stringify({
      users: seed.users.map((u) => ({ old: u.id, email: u.email })),
      turns: seed.turns.map((t) => { const { audit, ...doc } = t; return { id: t.id, created_by: uid(t.createdBy), doc }; }),
      audit: seed.turns.flatMap((t) => t.audit.map((a) => ({ id: a.id, turn_id: t.id, at: a.at, by: uid(a.by), as: a.as, kind: a.kind, action: a.action, detail: a.detail ?? null }))),
    }));
    return;
  }
  console.log(out.join('\n'));
})();
