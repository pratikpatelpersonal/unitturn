// Loads the demo units into the live backend as the demo manager (one-time setup).
//   FORMAT=json npm run -s demo-sql > demo.json
//   DEMO_PW=… node scripts/load-demo.mjs demo.json
import { readFileSync } from 'fs';
import { createClient } from '@supabase/supabase-js';
const env = Object.fromEntries(readFileSync(new URL('../.env', import.meta.url), 'utf8').trim().split('\n').map((l) => l.split('=')));
const sb = createClient(env.EXPO_PUBLIC_SUPABASE_URL, env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
const data = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const { error: e1 } = await sb.auth.signInWithPassword({ email: 'ariff.mclaren@unitturn.test', password: process.env.DEMO_PW });
if (e1) throw e1;
const { data: people, error: e2 } = await sb.from('profiles').select('id,email');
if (e2) throw e2;
const real = new Map(data.users.map((u) => [u.old, people.find((p) => p.email === u.email)?.id]));
const swap = (s) => { for (const [a, b] of real) s = s.split(`"${a}"`).join(`"${b}"`); return s; };
const turns = JSON.parse(swap(JSON.stringify(data.turns)));
const audit = JSON.parse(swap(JSON.stringify(data.audit)));
const { data: res, error } = await sb.rpc('tmp_seed_load', { turns, audit });
if (error) throw error;
console.log('loaded:', res, '| unmatched ids:', [...real].filter(([, v]) => !v).map(([k]) => k));
