// ============================================================
//  STRESS TEST (LOCAL DEVELOPMENT ONLY)
//  Sends many requests at the same time to the busiest parts of the
//  portal and prints how fast they answer and how many fail.
//
//  How to run:
//    1) Terminal 1:  cd Backend   then   DISABLE_EMAILS=true node server.js
//       (DISABLE_EMAILS stops hundreds of real emails from being sent during the test)
//    2) Terminal 2:  cd Backend   then   node stress-test.js
//
//  Logins (change them if yours are different):
//    GW_EMAIL=... GW_PASSWORD=... ORSP_EMAIL=... ORSP_PASSWORD=... node stress-test.js
//  How many users at once (default 1, 10, 50):
//    LEVELS=1,10,50,100 node stress-test.js
//
//  Everything it creates goes in the project "STRESS TEST" and is deleted at the end.
// ============================================================

const BASE = process.env.BASE || 'http://localhost:3000';
const GW = { email: process.env.GW_EMAIL || 'omar_sanchez@dusty.tamiu.edu', password: process.env.GW_PASSWORD || 'Test1234' };
const OFFICER = { email: process.env.ORSP_EMAIL || 'orsp.test@tamiu.edu', password: process.env.ORSP_PASSWORD || 'Test1234' };
const LEVELS = (process.env.LEVELS || '1,10,50').split(',').map(Number).filter((n) => n > 0);
const PROJECT = 'STRESS TEST';

if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE) && !process.env.FORCE) {
  console.error(`Refusing to stress test ${BASE}. Only run this against your own local server.`);
  process.exit(1);
}

const created = [];

async function request(method, url, { token, body, raw } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const start = performance.now();
  try {
    const res = await fetch(BASE + url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = raw ? await res.arrayBuffer() : await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, ms: performance.now() - start, data };
  } catch (error) {
    return { ok: false, status: 0, ms: performance.now() - start, data: { error: error.message } };
  }
}

async function login(account) {
  const r = await request('POST', '/api/auth/login', { body: account });
  if (!r.ok) throw new Error(`Login failed for ${account.email}: ${r.data?.error || r.status}`);
  return r.data.token;
}

const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];

// Run `total` requests with `concurrency` running at the same time
async function runLoad(task, concurrency, total) {
  const times = [];
  const errors = {};
  let next = 0;
  const started = performance.now();
  async function worker() {
    while (next < total) {
      const i = next++;
      const r = await task(i);
      times.push(r.ms);
      if (!r.ok) {
        const key = `${r.status} ${String(r.data?.error || '').slice(0, 60)}`;
        errors[key] = (errors[key] || 0) + 1;
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  const seconds = (performance.now() - started) / 1000;
  times.sort((a, b) => a - b);
  return {
    count: times.length,
    perSecond: times.length / seconds,
    avg: times.reduce((a, b) => a + b, 0) / times.length,
    p50: pct(times, 50),
    p95: pct(times, 95),
    max: times[times.length - 1],
    errors
  };
}

// While a heavy test runs, ask for a tiny page every 50 ms.
// If the tiny page gets slow, the heavy work is blocking the whole server.
function startProbe() {
  const times = [];
  let running = true;
  (async () => {
    while (running) {
      const r = await request('GET', '/api/documents/templates');
      times.push(r.ms);
      await new Promise((ok) => setTimeout(ok, 50));
    }
  })();
  return () => {
    running = false;
    times.sort((a, b) => a - b);
    return times.length ? { p50: pct(times, 50), max: times[times.length - 1] } : null;
  };
}

const fmt = (n) => (n >= 100 ? Math.round(n).toString() : n.toFixed(1));

(async () => {
  console.log(`Stress test against ${BASE}  (users at once: ${LEVELS.join(', ')})\n`);
  const gwToken = await login(GW);
  const orspToken = await login(OFFICER);

  // One submission to review, edit and preview during the test
  const seed = await request('POST', '/api/documents/submit/nsf-facilities', {
    token: gwToken,
    body: { project: PROJECT, title: 'Stress seed', piName: 'Dr. Stress Test', sponsorDeadline: '2030-01-01' }
  });
  if (!seed.ok) throw new Error(`Could not create a test submission: ${seed.data?.error}`);
  const seedId = seed.data.submissionId;
  created.push(seedId);

  const scenarios = [
    ['Login (password check)', () => request('POST', '/api/auth/login', { body: GW })],
    ['Template list', () => request('GET', '/api/documents/template-fields')],
    ['Preview NSF Facilities', () => request('POST', '/api/documents/preview/nsf-facilities', { body: { piName: 'Dr. Load' } })],
    ['Preview Demographics', () => request('POST', '/api/documents/preview/demographics-webb-county', { body: {} })],
    ['Download Word (generate)', () => request('POST', '/api/documents/generate/nasa-biosketch', { body: { piName: 'Dr. Load' }, raw: true })],
    ['Submit to ORSP', async (i) => {
      const r = await request('POST', '/api/documents/submit/nasa-biosketch', {
        token: gwToken, body: { project: PROJECT, title: `Stress ${i}`, piName: 'Dr. Load', sponsorDeadline: '2030-01-01' }
      });
      if (r.ok) created.push(r.data.submissionId);
      return r;
    }],
    ['Grant Writer History list', () => request('GET', '/api/documents/my-submissions', { token: gwToken })],
    ['ORSP submissions list', () => request('GET', '/api/documents/orsp/all', { token: orspToken })],
    ['ORSP review preview', () => request('GET', `/api/documents/review-preview/${seedId}`, { token: orspToken })],
    ['Revision history', () => request('GET', `/api/documents/${seedId}/revisions`, { token: orspToken })],
    ['ORSP edit field (regenerates .docx)', (i) => request('PATCH', `/api/documents/orsp-edit/${seedId}`, {
      token: orspToken, body: { formData: { department: `Engineering ${i}` } }
    })],
    ['Project ZIP export', () => request('GET', `/api/documents/export-project-zip?project=${encodeURIComponent(PROJECT)}`, { token: orspToken, raw: true })]
  ];

  const rows = [];
  for (const [name, task] of scenarios) {
    for (const users of LEVELS) {
      const total = Math.max(20, users * 4);
      const stopProbe = startProbe();
      const result = await runLoad(task, users, total);
      const probe = stopProbe();
      const errorCount = Object.values(result.errors).reduce((a, b) => a + b, 0);
      rows.push({ name, users, ...result, errorCount, probeMax: probe?.max });
      console.log(
        `${name.padEnd(38)} users ${String(users).padStart(3)} | ${String(result.count).padStart(4)} req | ` +
        `${fmt(result.perSecond).padStart(6)} req/s | avg ${fmt(result.avg).padStart(6)} ms | p95 ${fmt(result.p95).padStart(6)} ms | ` +
        `max ${fmt(result.max).padStart(6)} ms | errors ${errorCount}` +
        (probe ? ` | small page waited up to ${fmt(probe.max)} ms` : '')
      );
      Object.entries(result.errors).forEach(([k, v]) => console.log(`      ${v}x ${k}`));
    }
  }

  // Clean up
  let deleted = 0;
  for (const id of created) {
    const r = await request('DELETE', `/api/documents/${id}`, { token: orspToken });
    if (r.ok) deleted++;
  }
  console.log(`\nCleaned up ${deleted} of ${created.length} test submissions.`);

  if (process.env.JSON_OUT) require('fs').writeFileSync(process.env.JSON_OUT, JSON.stringify(rows, null, 2));
})().catch((error) => {
  console.error('Stress test stopped:', error.message);
  process.exit(1);
});
