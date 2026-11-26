// ============================================================
//  SEED TEST ACCOUNTS (LOCAL DEVELOPMENT ONLY)
//  Creates one ORSP Officer and one approved Grant Writer with
//  short, easy logins for testing the website by hand.
//
//  How to run:
//    1) Terminal 1:  cd Backend   then   node server.js
//    2) Terminal 2:  cd Backend   then   node seed-test-accounts.js
//
//  Safe to run again: accounts that already exist are left as they are.
//  These are TEST passwords. Never use them on a real server.
// ============================================================

const BASE = 'http://localhost:3000/api';

const TEST_PASSWORD = 'Test1234!';

const ORSP_ACCOUNT = {
  name: 'Test Officer',
  email: 'orsp@test.com',
  id: 'ORSP-TEST-001',
  phone: '9560000001',
  password: TEST_PASSWORD,
};

const GRANT_WRITER_ACCOUNT = {
  name: 'Test Grant Writer',
  email: 'grantwriter@test.com',
  phone: '9560000002',
  organization: 'TAMIU Test Department',
  password: TEST_PASSWORD,
};

// Sends a JSON request and returns { status, data }
async function json(method, url, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${url}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}

async function main() {
  try {
    await fetch(`${BASE}/ORSP/login`, { method: 'POST' });
  } catch {
    console.log('The server is not running. Start it with: node server.js');
    process.exit(1);
  }

  // ---------- ORSP Officer ----------
  let officerLogin = await json('POST', '/ORSP/login', { email: ORSP_ACCOUNT.email, password: TEST_PASSWORD });
  if (officerLogin.status !== 200) {
    const created = await json('POST', '/ORSP', ORSP_ACCOUNT);
    if (created.status !== 201) {
      console.log('Could not create the ORSP test account:', created.data);
      process.exit(1);
    }
    officerLogin = await json('POST', '/ORSP/login', { email: ORSP_ACCOUNT.email, password: TEST_PASSWORD });
    console.log('Created ORSP Officer:', ORSP_ACCOUNT.email);
  } else {
    console.log('ORSP Officer already exists:', ORSP_ACCOUNT.email);
  }
  const orspToken = officerLogin.data && officerLogin.data.token;
  if (!orspToken) {
    console.log('Could not log in as the ORSP test account:', officerLogin.data);
    process.exit(1);
  }

  // ---------- Grant Writer ----------
  let writerLogin = await json('POST', '/GrantWriter/login', { email: GRANT_WRITER_ACCOUNT.email, password: TEST_PASSWORD });
  if (writerLogin.status === 200) {
    console.log('Grant Writer already exists:', GRANT_WRITER_ACCOUNT.email);
  } else {
    // Create the account if it does not exist yet (new accounts start as "pending")
    const writers = await json('GET', '/GrantWriter', null, orspToken);
    let writer = Array.isArray(writers.data) && writers.data.find((w) => w.email === GRANT_WRITER_ACCOUNT.email);

    if (!writer) {
      const created = await json('POST', '/GrantWriter', GRANT_WRITER_ACCOUNT);
      if (created.status !== 201) {
        console.log('Could not create the Grant Writer test account:', created.data);
        process.exit(1);
      }
      writer = created.data;
      console.log('Created Grant Writer:', GRANT_WRITER_ACCOUNT.email);
    }

    // Approve it so it can log in
    const approved = await json('PATCH', `/GrantWriter/${writer._id}/status`, { status: 'approved' }, orspToken);
    if (approved.status !== 200) {
      console.log('Could not approve the Grant Writer test account:', approved.data);
      process.exit(1);
    }
    writerLogin = await json('POST', '/GrantWriter/login', { email: GRANT_WRITER_ACCOUNT.email, password: TEST_PASSWORD });
    if (writerLogin.status !== 200) {
      console.log('Grant Writer exists but cannot log in with the test password:', writerLogin.data);
      process.exit(1);
    }
    console.log('Approved Grant Writer:', GRANT_WRITER_ACCOUNT.email);
  }

  console.log('\nTest logins ready (password for both is in this file: TEST_PASSWORD).');
  console.log(`  ORSP Officer:  ${ORSP_ACCOUNT.email}`);
  console.log(`  Grant Writer:  ${GRANT_WRITER_ACCOUNT.email}`);
}

main();
