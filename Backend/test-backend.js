// ============================================================
//  BACKEND TEST: Files (upload/download) + Submissions (template)
//  Runs the whole flow automatically and prints PASS / FAIL.
//
//  How to run:
//    1) Put this file in the Backend folder
//    2) Terminal 1:  cd ~/project/ORSP/Backend   then   node server.js
//    3) Terminal 2:  cd ~/project/ORSP/Backend   then   node test-backend.js
//
//  It creates its own test users (with unique emails) every run,
//  so you can run it as many times as you want.
// ============================================================

const PizZip = require('pizzip'); // already installed (used to read the .docx)

const BASE = 'http://localhost:3000/api';
const stamp = Date.now(); // makes every test user unique

let passed = 0;
let failed = 0;

// Prints the result of one check
function check(name, condition, details) {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}`);
    if (details !== undefined) console.log('        got:', details);
  }
}

// Sends a JSON request and returns { status, data }
async function json(method, url, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}

// Reads the plain text inside a .docx (a .docx is a zip with word/document.xml)
function docxText(buffer) {
  const zip = new PizZip(buffer);
  const xml = zip.file('word/document.xml').asText();
  return xml.replace(/<[^>]+>/g, ''); // remove the XML tags, keep the text
}

async function main() {
  // ---------- 0. Is the server running? ----------
  try {
    await fetch(`${BASE}/files`);
  } catch {
    console.log('The server is not running. Start it with: node server.js');
    process.exit(1);
  }

  // ============================================================
  console.log('\n=== 1. SETUP: officer + grant writer ===');
  // ============================================================

  // Create an ORSP officer
  const officer = await json('POST', `${BASE}/ORSP`, {
    name: 'Test Officer',
    email: `officer${stamp}@tamiu.edu`,
    id: `ORSP-${stamp}`,
    phone: `867${stamp}`,
    password: 'test123',
  });
  check('Create ORSP officer', officer.status === 201 || officer.status === 200, officer.data);

  // Officer logs in
  const officerLogin = await json('POST', `${BASE}/ORSP/login`, {
    email: `officer${stamp}@tamiu.edu`,
    password: 'test123',
  });
  const orspToken = officerLogin.data && officerLogin.data.token;
  check('Officer login gives a token', !!orspToken, officerLogin.data);

  // Create a grant writer (starts as "pending")
  const writer = await json('POST', `${BASE}/GrantWriter`, {
    name: 'Test Writer',
    email: `writer${stamp}@tamiu.edu`,
    phone: `956${stamp}`,
    organization: `Test Org ${stamp}`,
    password: 'test123',
  });
  const writerId = writer.data && writer.data._id;
  check('Create grant writer', !!writerId, writer.data);

  // Pending writer should NOT be able to log in
  const earlyLogin = await json('POST', `${BASE}/GrantWriter/login`, {
    email: `writer${stamp}@tamiu.edu`,
    password: 'test123',
  });
  check('Pending writer cannot log in', !(earlyLogin.data && earlyLogin.data.token), earlyLogin.data);

  // Officer approves the writer
  const approve = await json('PATCH', `${BASE}/GrantWriter/${writerId}/status`, { status: 'approved' }, orspToken);
  check('Officer approves writer', approve.data && ((approve.data.grantWriter || approve.data).status === 'approved'), approve.data);

  // Writer logs in
  const writerLogin = await json('POST', `${BASE}/GrantWriter/login`, {
    email: `writer${stamp}@tamiu.edu`,
    password: 'test123',
  });
  const token = writerLogin.data && writerLogin.data.token;
  check('Approved writer login gives a token', !!token, writerLogin.data);

  // ============================================================
  console.log('\n=== 2. FILES: upload, list, download, update, delete ===');
  // ============================================================

  // A small fake PDF made right here (the filter only checks the extension)
  const pdfContent = `%PDF-1.4 ORSP test file ${stamp}`;

  // Upload a PDF
  const form = new FormData();
  form.append('file', new Blob([pdfContent], { type: 'application/pdf' }), 'test.pdf');
  form.append('category', 'Equipment');
  form.append('description', 'Automatic test upload');
  const upRes = await fetch(`${BASE}/files`, { method: 'POST', headers: { Authorization: `Bearer ${orspToken}` }, body: form });
  const uploaded = await upRes.json();
  const fileId = uploaded._id;
  check('Upload PDF (201)', upRes.status === 201 && !!fileId, uploaded);

  // Upload a .txt (should be rejected)
  const badForm = new FormData();
  badForm.append('file', new Blob(['hello'], { type: 'text/plain' }), 'test.txt');
  badForm.append('category', 'Equipment');
  const badRes = await fetch(`${BASE}/files`, { method: 'POST', headers: { Authorization: `Bearer ${orspToken}` }, body: badForm });
  check('Upload .txt is rejected (400)', badRes.status === 400, await badRes.json());

  // Upload without category (required field, should fail)
  const noCatForm = new FormData();
  noCatForm.append('file', new Blob([pdfContent], { type: 'application/pdf' }), 'nocat.pdf');
  const noCatRes = await fetch(`${BASE}/files`, { method: 'POST', headers: { Authorization: `Bearer ${orspToken}` }, body: noCatForm });
  check('Upload without category is rejected', noCatRes.status >= 400, noCatRes.status);

  // Who may do what (Grant Writers: list/download only; no login: nothing)
  const noLoginList = await json('GET', `${BASE}/files`);
  check('List files without login is rejected (401)', noLoginList.status === 401, noLoginList.status);

  const gwForm = new FormData();
  gwForm.append('file', new Blob([pdfContent], { type: 'application/pdf' }), 'gw.pdf');
  gwForm.append('category', 'Equipment');
  const gwUp = await fetch(`${BASE}/files`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: gwForm });
  check('Grant Writer cannot upload (403)', gwUp.status === 403, gwUp.status);

  const gwDel = await json('DELETE', `${BASE}/files/${fileId}`, null, token);
  check('Grant Writer cannot delete (403)', gwDel.status === 403, gwDel.data);

  const gwList = await json('GET', `${BASE}/files`, null, token);
  check('Grant Writer can list files', Array.isArray(gwList.data) && gwList.data.some((f) => f._id === fileId));

  const gwDl = await fetch(`${BASE}/files/${fileId}/download`, { headers: { Authorization: `Bearer ${token}` } });
  check('Grant Writer can download', gwDl.status === 200 && (await gwDl.text()) === pdfContent, gwDl.status);

  check('Upload records the ORSP officer as uploader', !!uploaded.uploadedBy, uploaded);

  // List files
  const list = await json('GET', `${BASE}/files`, null, orspToken);
  check('List files includes the upload', Array.isArray(list.data) && list.data.some((f) => f._id === fileId));

  // Filter by category
  const filtered = await json('GET', `${BASE}/files?category=Equipment`, null, orspToken);
  check('Filter by category works', Array.isArray(filtered.data) && filtered.data.every((f) => f.category === 'Equipment'));

  // Download and compare with the original
  const dlRes = await fetch(`${BASE}/files/${fileId}/download`, { headers: { Authorization: `Bearer ${orspToken}` } });
  const dlText = await dlRes.text();
  check('Download returns the same file', dlRes.status === 200 && dlText === pdfContent, dlText.slice(0, 80));

  // Update the description
  const upd = await json('PUT', `${BASE}/files/${fileId}`, { description: 'Updated by test' }, orspToken);
  check('Update description', upd.data && upd.data.description === 'Updated by test', upd.data);

  // Update with a category that is not allowed (enum check)
  const badUpd = await json('PUT', `${BASE}/files/${fileId}`, { category: 'Food' }, orspToken);
  check('Update with invalid category is rejected', badUpd.status >= 400, badUpd.data);

  // Delete
  const del = await json('DELETE', `${BASE}/files/${fileId}`, null, orspToken);
  check('Delete file', del.data && del.data.message === 'File deleted successfully', del.data);

  // Download after delete (should be 404)
  const gone = await fetch(`${BASE}/files/${fileId}/download`, { headers: { Authorization: `Bearer ${orspToken}` } });
  check('Download after delete gives 404', gone.status === 404, gone.status);

  // Invalid ID
  const badId = await json('GET', `${BASE}/files/not-a-real-id/download`, null, orspToken);
  check('Invalid file ID gives 400', badId.status === 400, badId.data);

  // ============================================================
  console.log('\n=== 3. SUBMISSIONS: fill the template (the red parts) ===');
  // ============================================================

  const myData = {
    piName: 'Omar Sanchez',
    department: 'Department of Engineering',
    buildingName: 'Western Hemispheric Trade Center',
    fieldOfStudy: 'computer engineering',
    majorLabEquipment: '3D printers and oscilloscopes',
  };

  // Generate the Word file with our values (Andres's route: /api/documents/generate/:templateType)
  const genRes = await fetch(`${BASE}/documents/generate/nsf-facilities`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(myData),
  });
  const genType = genRes.headers.get('content-type') || '';
  check('Generate returns a Word file', genRes.status === 200 && genType.includes('wordprocessingml'), genRes.status);

  if (genRes.status === 200) {
    const buffer = Buffer.from(await genRes.arrayBuffer());
    const text = docxText(buffer);

    // Every value we sent should be inside the document
    for (const [field, value] of Object.entries(myData)) {
      check(`Document contains our ${field}`, text.includes(value));
    }

    // No {placeholder} should be left without a value
    const leftover = text.match(/\{[^}]+\}/g);
    check('No empty {placeholders} left', !leftover, leftover);

    // Save it so you can open it in Word
    require('fs').writeFileSync('test-generated.docx', buffer);
    console.log('        (saved as Backend/test-generated.docx, open it in Word to look)');
  }

  // Generate with nothing sent (should use the defaults)
  const defRes = await fetch(`${BASE}/documents/generate/nsf-facilities`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: '{}',
  });
  if (defRes.status === 200) {
    const defText = docxText(Buffer.from(await defRes.arrayBuffer()));
    check('Empty request uses default values', defText.includes('Lamar Bruni Vergara'));
  } else {
    check('Empty request uses default values', false, defRes.status);
  }

  // Unknown template type
  const badType = await json('POST', `${BASE}/documents/generate/not-a-template`, myData);
  check('Unknown template type is rejected (400)', badType.status === 400, badType.data);

  // Submit to ORSP
  const sub = await json('POST', `${BASE}/documents/submit/nsf-facilities`, myData, token);
  const submission = sub.data && sub.data.submission;
  check('Submit to ORSP (201)', sub.status === 201, sub.data);
  check('Submission status is "SUBMITTED_TO_ORSP"', submission && submission.status === 'SUBMITTED_TO_ORSP', submission);
  check('Submission is linked to the writer', submission && submission.submittedBy === writerId);
  check('Submission saves the form answers', submission && submission.formData && submission.formData.piName === myData.piName);

  // The writer sees it in "my submissions"
  const mine = await json('GET', `${BASE}/documents/my-submissions`, null, token);
  const mineList = Array.isArray(mine.data) ? mine.data : (mine.data && (mine.data.submissions || mine.data.data)) || [];
  check('Writer sees it in my-submissions', mineList.some((x) => x._id === (submission && submission._id)), mine.data);

  // ORSP sees it in the list of all submissions
  const all = await json('GET', `${BASE}/documents/orsp/all`, null, orspToken);
  const allList = Array.isArray(all.data) ? all.data : (all.data && (all.data.submissions || all.data.data)) || [];
  check('ORSP sees it in all submissions', allList.some((x) => x._id === (submission && submission._id)), all.status);

  // No token (should be rejected)
  const noTok = await json('POST', `${BASE}/documents/submit/nsf-facilities`, myData);
  check('Submit without token is rejected', noTok.status === 401 || noTok.status === 403, noTok);

  // Fake token (should be rejected)
  const fakeTok = await json('POST', `${BASE}/documents/submit/nsf-facilities`, myData, 'fake.token.here');
  check('Submit with fake token is rejected', fakeTok.status === 401 || fakeTok.status === 403, fakeTok);

  // ORSP token can't submit as a Grant Writer
  const orspSub = await json('POST', `${BASE}/documents/submit/nsf-facilities`, myData, orspToken);
  check('ORSP cannot submit as a Grant Writer (403)', orspSub.status === 403, orspSub.status);

  // Clean up the test submission (ORSP can delete)
  if (submission && submission._id) {
    const delSub = await json('DELETE', `${BASE}/documents/${submission._id}`, null, orspToken);
    check('ORSP can delete the test submission', delSub.status < 400, delSub.data);
  }

  // ============================================================
  console.log('\n=== 4. CLEANUP ===');
  // ============================================================
  const delWriter = await json('DELETE', `${BASE}/GrantWriter/${writerId}`, null, orspToken);
  console.log(`  Test writer deleted: ${delWriter.status < 400 ? 'yes' : 'no (' + delWriter.status + ')'}`);

  // Delete the test officer too, so test accounts don't pile up in the database
  const officerId = officer.data && officer.data._id;
  const delOfficer = officerId
    ? await json('DELETE', `${BASE}/ORSP/${officerId}`, null, orspToken)
    : { status: 'no id' };
  console.log(`  Test officer deleted: ${delOfficer.status < 400 ? 'yes' : 'no (' + delOfficer.status + ')'}`);

  // ------------------------------------------------------------
  console.log(`\n=== RESULT: ${passed} passed, ${failed} failed ===\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.log('\nThe test stopped because of an error:');
  console.log(err);
  process.exit(1);
});
