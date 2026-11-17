// Back button
// Every "Back" button without its own id goes to the previous page
document.querySelectorAll('.back-btn:not([id])').forEach((button) => {
  button.addEventListener('click', () => {
    window.history.back();
  });
});

// Dashboard menu toggle
const menuBtn = document.getElementById("menu-btn");
const sideMenu = document.getElementById("side-menu");

menuBtn?.addEventListener("click", () => {
  if (sideMenu.style.left === "0px") {
    sideMenu.style.left = "-250px"; // hide
  } else {
    sideMenu.style.left = "0px"; // show
  }
});
const backSidebar = document.querySelector(".back-sidebar");

backSidebar?.addEventListener("click", () => {
  sideMenu.style.left = "-250px"; // hide sidebar
});
// Create Account form
const createAccountForm = document.getElementById("create-account-form");

createAccountForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = document.getElementById("full-name").value.trim();
  const email = document.getElementById("email").value.trim();
  const phone = document.getElementById("phone").value.trim();
  const organization = document.getElementById("organization").value.trim();
  const role = document.getElementById("role").value;
  const password = document.getElementById("password").value;
  const confirmPassword = document.getElementById("confirm-password").value;

  // Make sure passwords match
  if (password !== confirmPassword) {
    alert("Passwords do not match.");
    return;
  }

  // Grant Writers and ORSP Officers are saved by different backend routes
  const isOrsp = role === "ORSP Officer";
  const orspId = document.getElementById("orsp-id").value.trim();

  if (isOrsp && !orspId) {
    alert("Please enter your ORSP Officer ID.");
    return;
  }

  const accountData = isOrsp
    ? { name, email, phone, id: orspId, password }
    : { name, email, phone, organization, password };

  try {
    const response = await fetch(`http://localhost:3000/api/${isOrsp ? "ORSP" : "GrantWriter"}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(accountData)
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to create account.");
    }

    // Save the name and role so the pending page can display them
    localStorage.setItem("pendingAccountName", name);
    localStorage.setItem("pendingAccountRole", role);
    localStorage.setItem("selectedRole", role);

    // The very first ORSP Officer is approved right away; everyone else waits
    if (data.status === "approved") {
      alert("Your account is ready. You can log in now.");
      window.location.href = "login.html";
      return;
    }

    window.location.href = "pending-approval.html";

  } catch (error) {
    console.error("Account creation error:", error);
    alert(error.message);
  }
});
// Create Account: show "ORSP Officer ID" or "Organization" depending on the role
const roleSelect = document.getElementById("role");
const organizationField = document.getElementById("organization-field");
const orspIdField = document.getElementById("orsp-id-field");

function updateRoleFields() {
  const isOrsp = roleSelect.value === "ORSP Officer";
  organizationField.hidden = isOrsp;
  document.getElementById("organization").required = !isOrsp;
  orspIdField.hidden = !isOrsp;
  document.getElementById("orsp-id").required = isOrsp;
}

if (roleSelect && orspIdField) {
  // Start with the role picked on the welcome page
  const pickedRole = localStorage.getItem("selectedRole");
  if (pickedRole) roleSelect.value = pickedRole;
  updateRoleFields();
  roleSelect.addEventListener("change", updateRoleFields);
}

// Show the account role on the Pending Approval page
const pendingAccountRole = document.getElementById("pending-account-role");
if (pendingAccountRole && localStorage.getItem("pendingAccountRole")) {
  pendingAccountRole.textContent = localStorage.getItem("pendingAccountRole");
}

// Display the Grant Writer's name on the Pending Approval page
const pendingAccountName = document.getElementById("pending-account-name");

if (pendingAccountName) {
  const savedName = localStorage.getItem("pendingAccountName");

  if (savedName) {
    pendingAccountName.textContent = savedName;
  }
}

// ===== Account Management: list of all accounts with their schema fields =====
const accountRequestList = document.getElementById("account-request-list");
const accountStatusTabs = document.getElementById("account-status-tabs");
const accountRoleFilter = document.getElementById("account-role-filter");
let allAccounts = [];
let accountStatusFilter = "pending";

if (accountRequestList) {
  loadPendingAccountRequests();
}

function formatDate(value) {
  return value ? new Date(value).toLocaleString() : "—";
}

async function loadPendingAccountRequests() {
  try {
    const authToken = localStorage.getItem("authToken");

    if (!authToken) {
      alert("You must be logged in as an ORSP Officer.");
      window.location.href = "login.html";
      return;
    }

    const headers = { "Authorization": `Bearer ${authToken}` };
    const [writersRes, officersRes] = await Promise.all([
      fetch("http://localhost:3000/api/GrantWriter", { headers }),
      fetch("http://localhost:3000/api/ORSP", { headers })
    ]);

    if (!writersRes.ok || !officersRes.ok) {
      throw new Error("Unable to retrieve accounts.");
    }

    const grantWriters = await writersRes.json();
    const officers = await officersRes.json();

    // Officer id -> name, to show who reviewed each account
    const officerNames = Object.fromEntries(officers.map((o) => [o._id, o.name]));

    allAccounts = [
      ...grantWriters.map((w) => ({
        ...w,
        accountType: "GrantWriter",
        roleLabel: "Grant Writer",
        extra: w.organization
      })),
      ...officers.map((o) => ({
        ...o,
        status: o.status || "approved", // older officers have no status saved
        accountType: "ORSP",
        roleLabel: "ORSP Officer",
        extra: o.id
      }))
    ].map((account) => ({
      ...account,
      reviewerName: account.reviewedBy ? (officerNames[account.reviewedBy] || "ORSP Officer") : "—"
    }));

    updateStatusTabCounts();
    renderAccountList();
  } catch (error) {
    console.error("Account list error:", error);
    accountRequestList.innerHTML = '<tr><td colspan="11">Unable to load accounts.</td></tr>';
  }
}

// Show how many accounts are in each tab, e.g. "Pending (2)"
function updateStatusTabCounts() {
  accountStatusTabs?.querySelectorAll(".status-tab").forEach((tab) => {
    const status = tab.dataset.status;
    const count = status ? allAccounts.filter((a) => a.status === status).length : allAccounts.length;
    const name = { pending: "Pending", approved: "Approved", denied: "Denied", "": "All" }[status];
    tab.textContent = `${name} (${count})`;
  });
}

function renderAccountList() {
  const role = accountRoleFilter?.value || "";
  const myId = getCurrentUser()?.id;

  const accounts = allAccounts.filter((a) =>
    (!accountStatusFilter || a.status === accountStatusFilter) &&
    (!role || a.roleLabel === role)
  );

  accountRequestList.innerHTML = "";

  if (accounts.length === 0) {
    accountRequestList.innerHTML = '<tr><td colspan="11">No accounts here.</td></tr>';
    return;
  }

  accounts.forEach((account) => {
    const row = document.createElement("tr");

    const values = [
      account.name,
      account.roleLabel,
      account.email,
      account.phone,
      account.extra || "—"
    ];
    values.forEach((value) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    });

    const statusCell = document.createElement("td");
    const badge = document.createElement("span");
    badge.classList.add("status-badge", `account-${account.status}`);
    badge.textContent = account.status.charAt(0).toUpperCase() + account.status.slice(1);
    statusCell.appendChild(badge);
    row.appendChild(statusCell);

    [account.reviewerName, formatDate(account.reviewedAt), formatDate(account.createdAt), formatDate(account.updatedAt)]
      .forEach((value) => {
        const cell = document.createElement("td");
        cell.classList.add("date-cell");
        cell.textContent = value;
        row.appendChild(cell);
      });

    // Actions: approve / deny (not on your own account)
    const actionCell = document.createElement("td");
    actionCell.classList.add("action-cell");

    if (account._id === myId) {
      actionCell.textContent = "You";
    } else {
      if (account.status !== "approved") {
        actionCell.appendChild(accountButton("Approve", "approve-account", account));
      }
      if (account.status !== "denied") {
        actionCell.appendChild(accountButton("Deny", "deny-account", account));
      }
    }
    row.appendChild(actionCell);

    accountRequestList.appendChild(row);
  });
}

function accountButton(text, actionClass, account) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.classList.add("download-btn", actionClass);
  if (actionClass === "deny-account") button.classList.add("secondary-btn");
  button.dataset.id = account._id;
  button.dataset.type = account.accountType;
  button.dataset.name = account.name;
  return button;
}

accountStatusTabs?.addEventListener("click", (event) => {
  const tab = event.target.closest(".status-tab");
  if (!tab) return;
  accountStatusTabs.querySelectorAll(".status-tab").forEach((t) => t.classList.remove("active"));
  tab.classList.add("active");
  accountStatusFilter = tab.dataset.status;
  renderAccountList();
});

accountRoleFilter?.addEventListener("change", renderAccountList);

// Approve or deny an account
accountRequestList?.addEventListener("click", async (event) => {
  const button = event.target.closest(".approve-account, .deny-account");

  if (!button) {
    return;
  }

  const status = button.classList.contains("approve-account")
    ? "approved"
    : "denied";

  if (!confirm(`${status === "approved" ? "Approve" : "Deny"} ${button.dataset.name}'s account?`)) return;

  try {
    const response = await fetch(
      `http://localhost:3000/api/${button.dataset.type}/${button.dataset.id}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json", "Authorization": `Bearer ${localStorage.getItem("authToken")}`
        },
        body: JSON.stringify({
          status: status
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to update account status.");
    }

    // Refresh the list
    loadPendingAccountRequests();

  } catch (error) {
    console.error("Account status update error:", error);
    alert(error.message);
  }
});

// Login Form
const loginForm = document.getElementById("login-form");

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  const selectedRole = localStorage.getItem("selectedRole");

  if (!email || !password) {
    alert("Please enter your email and password.");
    return;
  }

  if (!selectedRole) {
    alert("Please select your role before logging in.");
    window.location.href = "index.html";
    return;
  }

  let loginEndpoint;

  if (selectedRole === "Grant Writer") {
    loginEndpoint = "http://localhost:3000/api/GrantWriter/login";
  } else if (selectedRole === "ORSP Officer") {
    loginEndpoint = "http://localhost:3000/api/ORSP/login";
  } else {
    alert("Invalid role selected.");
    return;
  }

  try {
    const response = await fetch(loginEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: email,
        password: password
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to log in.");
    }

    localStorage.setItem("authToken", data.token);
    localStorage.setItem("currentUser", JSON.stringify(data.user));
    localStorage.setItem("userRole", selectedRole);

    window.location.href = selectedRole === "ORSP Officer" ? "dashboardORSP.html" : "dashboardgw.html";

  } catch (error) {
    console.error("Login error:", error);
    alert(error.message);
  }
});
// Role Selection
const orspRoleButton = document.getElementById("orsp-role-btn");
const grantWriterRoleButton = document.getElementById("grant-writer-role-btn");

orspRoleButton?.addEventListener("click", () => {
  localStorage.setItem("selectedRole", "ORSP Officer");
  window.location.href = "entering.html";
});

grantWriterRoleButton?.addEventListener("click", () => {
  localStorage.setItem("selectedRole", "Grant Writer");
  window.location.href = "entering.html";
});

// Entering Page Navigation
const createAccountButton = document.getElementById("create-account-btn");
const loginButton = document.getElementById("login-btn");

createAccountButton?.addEventListener("click", () => {
  window.location.href = "create-account.html";
});

loginButton?.addEventListener("click", () => {
  window.location.href = "login.html";
});

// Manage Account Requests Navigation
const manageAccountRequestsButton = document.getElementById("manage-account-requests-btn");

manageAccountRequestsButton?.addEventListener("click", () => {
  window.location.href = "manage-account-requests.html";
});
// ===== Boilerplate Files: list and download (grouped by category) =====
const API_URL = "http://localhost:3000";
const fileList = document.getElementById("file-list");
const FILE_CATEGORIES = ["Facilities", "Equipment", "Other Resources"];

if (fileList) {
  loadFiles();
}

async function loadFiles() {
  try {
    // Show only one category if the link asks for it: boilerplatesgw.html?category=Facilities
    const category = new URLSearchParams(window.location.search).get("category");
    const filesUrl = category ? `${API_URL}/api/files?category=${encodeURIComponent(category)}` : `${API_URL}/api/files`;
    const response = await fetch(filesUrl);
    const files = await response.json();

    if (!response.ok) {
      throw new Error(files.error || "Unable to load files.");
    }

    fileList.innerHTML = "";

    // One card per category, so the list is easy to read
    const categories = category ? [category] : FILE_CATEGORIES;

    categories.forEach((name) => {
      const group = files.filter((file) => file.category === name);

      const card = document.createElement("div");
      card.classList.add("file-group");

      const title = document.createElement("h3");
      title.textContent = `${name} (${group.length})`;
      card.appendChild(title);

      if (group.length === 0) {
        const empty = document.createElement("p");
        empty.classList.add("empty-note");
        empty.textContent = "No files in this category yet.";
        card.appendChild(empty);
        fileList.appendChild(card);
        return;
      }

      const table = document.createElement("table");
      table.classList.add("boilerplates-table");
      table.innerHTML = "<thead><tr><th>Document Name</th><th>Description</th><th>Uploaded</th><th></th></tr></thead>";
      const body = document.createElement("tbody");

      group.forEach((file) => {
        const row = document.createElement("tr");
        const date = file.createdAt ? new Date(file.createdAt).toLocaleDateString() : "—";

        [file.originalName, file.description || "—", date].forEach((value) => {
          const cell = document.createElement("td");
          cell.textContent = value;
          row.appendChild(cell);
        });

        const actionCell = document.createElement("td");
        const link = document.createElement("a");
        link.href = `${API_URL}/api/files/${file._id}/download`;
        link.textContent = "Download";
        link.classList.add("download-btn");
        actionCell.appendChild(link);
        row.appendChild(actionCell);

        body.appendChild(row);
      });

      table.appendChild(body);
      card.appendChild(table);
      fileList.appendChild(card);
    });
  } catch (error) {
    console.error("File list error:", error);
    fileList.innerHTML = '<p class="empty-note">Unable to load files.</p>';
  }
}

// ===== Boilerplates page: cards for the 5 fillable templates =====
const fillableList = document.getElementById("fillable-template-list");

const TEMPLATE_DESCRIPTIONS = {
  "nsf-facilities": "Facilities, equipment and other resources section for NSF proposals.",
  "institutional-equipment": "Institutional equipment boilerplate for TAMIU labs.",
  "institutional-boilerplate": "General TAMIU institutional information and student data.",
  "demographics-webb-county": "Webb County and Laredo demographic data.",
  "nasa-biosketch": "Biographical sketch in NASA's format."
};

if (fillableList) {
  loadFillableTemplates();
}

async function loadFillableTemplates() {
  try {
    const response = await fetch(`${API_URL}/api/documents/template-fields`);
    const templates = await response.json();
    if (!response.ok) throw new Error(templates.error || "Unable to load templates.");

    fillableList.innerHTML = "";
    templates.forEach((t) => {
      const card = document.createElement("div");
      card.classList.add("template-card");

      const title = document.createElement("h3");
      title.textContent = t.name;

      const description = document.createElement("p");
      description.textContent = TEMPLATE_DESCRIPTIONS[t.type] || "Boilerplate template.";

      const link = document.createElement("a");
      link.href = `fill-template.html?type=${t.type}`;
      link.textContent = "Fill Out & Preview";
      link.classList.add("download-btn");

      card.append(title, description, link);
      fillableList.appendChild(card);
    });
  } catch (error) {
    console.error("Fillable templates error:", error);
    fillableList.innerHTML = '<p class="empty-note">Unable to load templates.</p>';
  }
}

// ===== Upload a file (ORSP) =====
const uploadForm = document.getElementById("upload-form");

uploadForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData();
  formData.append("file", document.getElementById("upload-file").files[0]);
  formData.append("category", document.getElementById("upload-category").value);
  formData.append("description", document.getElementById("upload-description").value.trim());

  try {
    const response = await fetch(`${API_URL}/api/files`, {
      method: "POST",
      body: formData
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Upload failed.");
    }

    alert(`Uploaded: ${data.originalName}`);
    uploadForm.reset();

    if (fileList) {
      loadFiles();
    }

    if (orspFileList) {
      loadOrspFiles();
    }
  } catch (error) {
    console.error("Upload error:", error);
    alert(error.message);
  }
});

// ===== Submissions (Andy's system): shared labels =====
// Status values saved by the backend -> words people read
const STATUS_LABELS = {
  DRAFT: "Draft",
  SUBMITTED_TO_ORSP: "Waiting for Review",
  UNDER_REVIEW: "In Review",
  REVISION_REQUESTED: "Rejected – Needs Changes",
  APPROVED: "Accepted"
};

const TEMPLATE_NAMES = {
  "NSF-Facilities": "NSF Facilities",
  "Institutional-Equipment": "Institutional Equipment",
  "Institutional-Boilerplate": "TAMIU Institutional Boilerplate",
  "Demographics-Webb-County": "Demographics - Webb County",
  "NASA-Biosketch": "NASA Biosketch",
  "Uploaded-Document": "Uploaded file"
};

function statusBadge(status) {
  const value = status || "SUBMITTED_TO_ORSP";
  const badge = document.createElement("span");
  badge.classList.add("status-badge", `status-${value}`);
  badge.textContent = STATUS_LABELS[value] || value;
  return badge;
}

function authHeaders(extra = {}) {
  return { "Authorization": `Bearer ${localStorage.getItem("authToken")}`, ...extra };
}

// ===== ORSP: list submissions from Grant Writers =====
const submissionList = document.getElementById("submission-list");

if (submissionList) {
  loadSubmissions();
}

async function loadSubmissions() {
  if (!localStorage.getItem("authToken")) {
    alert("You must be logged in as an ORSP Officer.");
    window.location.href = "login.html";
    return;
  }

  try {
    const response = await fetch(`${API_URL}/api/documents/orsp/all`, { headers: authHeaders() });
    const submissions = await response.json();

    if (!response.ok) {
      throw new Error(submissions.error || "Unable to load submissions.");
    }

    submissionList.innerHTML = "";

    if (submissions.length === 0) {
      submissionList.innerHTML = '<tr><td colspan="6">No submissions yet.</td></tr>';
      return;
    }

    submissions.forEach((submission) => {
      const row = document.createElement("tr");
      const date = submission.updatedAt ? new Date(submission.updatedAt).toLocaleDateString() : "—";
      const templateName = TEMPLATE_NAMES[submission.templateType] || submission.templateType || "—";

      [submission.title, submission.submittedBy?.name || "Grant Writer", templateName, date].forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      const statusCell = document.createElement("td");
      statusCell.appendChild(statusBadge(submission.status));
      row.appendChild(statusCell);

      const actionCell = document.createElement("td");
      actionCell.classList.add("action-cell");

      const review = document.createElement("button");
      review.type = "button";
      review.textContent = "Review";
      review.classList.add("download-btn", "review-submission");
      review.dataset.id = submission._id;
      review.dataset.title = submission.title;
      review.dataset.writer = submission.submittedBy?.name || "Grant Writer";
      review.dataset.template = templateName;
      review.dataset.status = submission.status || "SUBMITTED_TO_ORSP";
      review.dataset.notes = submission.orspNotes || "";
      review.dataset.agency = submission.fundingAgency || "";
      review.dataset.description = submission.description || "";

      const download = document.createElement("button");
      download.type = "button";
      download.textContent = "Download";
      download.classList.add("download-btn", "secondary-btn", "download-submission");
      download.dataset.id = submission._id;
      download.dataset.name = submission.generatedFileName || "submission.docx";

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.classList.add("delete-btn", "delete-submission");
      remove.dataset.id = submission._id;
      remove.dataset.title = submission.title;

      actionCell.append(review, download, remove);
      row.appendChild(actionCell);

      submissionList.appendChild(row);
    });
  } catch (error) {
    console.error("Submission list error:", error);
    submissionList.innerHTML = '<tr><td colspan="6">Unable to load submissions.</td></tr>';
  }
}

// ===== ORSP: review panel (preview with highlights + Accept / Reject) =====
const reviewPanel = document.getElementById("review-panel");
let reviewingId = null;

submissionList?.addEventListener("click", async (event) => {
  const button = event.target.closest(".review-submission");
  if (!button || !reviewPanel) return;

  reviewingId = button.dataset.id;
  document.getElementById("review-title").textContent = button.dataset.title;
  document.getElementById("review-meta").textContent =
    `Submitted by ${button.dataset.writer} • ${button.dataset.template}` +
    (button.dataset.agency ? ` • Funding agency: ${button.dataset.agency}` : "");
  document.getElementById("review-notes").textContent =
    button.dataset.description ? `Notes from the Grant Writer: ${button.dataset.description}` : "";

  const currentStatus = document.getElementById("review-current-status");
  currentStatus.innerHTML = "";
  currentStatus.append("Current status: ", statusBadge(button.dataset.status));

  document.getElementById("review-feedback").value = button.dataset.notes;

  const previewArea = document.getElementById("review-preview");
  const legend = document.getElementById("review-legend");
  previewArea.innerHTML = "<p>Loading preview...</p>";
  reviewPanel.hidden = false;
  reviewPanel.scrollIntoView({ behavior: "smooth" });

  // Opening a new submission moves it to "In Review"
  if (button.dataset.status === "SUBMITTED_TO_ORSP") {
    updateSubmission(reviewingId, { status: "UNDER_REVIEW" }).then(() => loadSubmissions()).catch(() => {});
  }

  try {
    const response = await fetch(`${API_URL}/api/documents/review-preview/${reviewingId}`, { headers: authHeaders() });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load the preview.");

    if (data.html) {
      previewArea.innerHTML = data.html;
      legend.hidden = !data.highlighted;
    } else {
      previewArea.innerHTML = "";
      const note = document.createElement("p");
      note.classList.add("empty-note");
      note.textContent = data.message;
      previewArea.appendChild(note);
      legend.hidden = true;
    }
  } catch (error) {
    console.error("Review preview error:", error);
    previewArea.innerHTML = '<p class="empty-note">Unable to load the preview.</p>';
  }
});

// Andy's ORSP edit route: changes status / notes (and regenerates the Word file)
async function updateSubmission(id, changes) {
  const response = await fetch(`${API_URL}/api/documents/orsp-edit/${id}`, {
    method: "PATCH",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(changes)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Unable to save the review.");
  return data;
}

async function saveReview(status) {
  const orspNotes = document.getElementById("review-feedback").value.trim();

  if (status === "REVISION_REQUESTED" && !orspNotes) {
    alert("Please write feedback so the Grant Writer knows what to fix.");
    document.getElementById("review-feedback").focus();
    return;
  }

  try {
    await updateSubmission(reviewingId, { status, orspNotes });
    alert(status === "APPROVED"
      ? "Submission accepted. The Grant Writer will be notified."
      : "Submission rejected. The Grant Writer will see your feedback and can fix it.");
    reviewPanel.hidden = true;
    loadSubmissions();
  } catch (error) {
    console.error("Save review error:", error);
    alert(error.message);
  }
}

document.getElementById("accept-submission-btn")?.addEventListener("click", () => saveReview("APPROVED"));
document.getElementById("reject-submission-btn")?.addEventListener("click", () => saveReview("REVISION_REQUESTED"));
document.getElementById("close-review-btn")?.addEventListener("click", () => {
  reviewPanel.hidden = true;
});

// ===== Delete a submission (ORSP table and Grant Writer History) =====
async function deleteSubmission(id, title) {
  if (!confirm(`Delete "${title}"? This also deletes its Word file.`)) return false;

  const response = await fetch(`${API_URL}/api/documents/${id}`, {
    method: "DELETE",
    headers: authHeaders()
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Unable to delete the submission.");
  return true;
}

submissionList?.addEventListener("click", async (event) => {
  const button = event.target.closest(".delete-submission");
  if (!button) return;

  try {
    if (await deleteSubmission(button.dataset.id, button.dataset.title)) {
      if (reviewingId === button.dataset.id) reviewPanel.hidden = true;
      loadSubmissions();
    }
  } catch (error) {
    console.error("Delete submission error:", error);
    alert(error.message);
  }
});

// ===== ORSP: download a submitted document =====
submissionList?.addEventListener("click", async (event) => {
  const button = event.target.closest(".download-submission");
  if (!button) return;

  try {
    const response = await fetch(`${API_URL}/api/orsp/submissions/${button.dataset.id}/download`, {
      headers: { "Authorization": `Bearer ${localStorage.getItem("authToken")}` }
    });

    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || "Unable to download file.");
    }

    // Turn the response into a file and make the browser save it
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = button.dataset.name;
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error("Submission download error:", error);
    alert(error.message);
  }
});

// ===== Grant Writer: History (everything sent to ORSP, with status and feedback) =====
const mySubmissionList = document.getElementById("my-submission-list");

async function fetchMySubmissions() {
  const response = await fetch(`${API_URL}/api/documents/my-submissions`, { headers: authHeaders() });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Unable to load your submissions.");
  }
  return data;
}

async function loadMySubmissions() {
  try {
    const submissions = await fetchMySubmissions();
    mySubmissionList.innerHTML = "";

    if (submissions.length === 0) {
      mySubmissionList.innerHTML = '<tr><td colspan="6">You have not sent anything to ORSP yet.</td></tr>';
      return;
    }

    submissions.forEach((submission) => {
      const row = document.createElement("tr");
      const status = submission.status || "SUBMITTED_TO_ORSP";
      row.dataset.status = status;
      const date = submission.updatedAt ? new Date(submission.updatedAt).toLocaleDateString() : "—";

      [submission.title, TEMPLATE_NAMES[submission.templateType] || submission.templateType || "—", date].forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      const statusCell = document.createElement("td");
      statusCell.appendChild(statusBadge(status));
      row.appendChild(statusCell);

      const feedbackCell = document.createElement("td");
      feedbackCell.classList.add("feedback-cell");
      feedbackCell.textContent = submission.orspNotes || "—";
      row.appendChild(feedbackCell);

      // Actions: download; fix and resubmit if ORSP asked for changes; delete if not accepted
      const actionCell = document.createElement("td");
      actionCell.classList.add("action-cell");

      const download = document.createElement("a");
      download.href = `${API_URL}/api/documents/download/${submission._id}`;
      download.textContent = "Download";
      download.classList.add("download-btn", "secondary-btn");
      actionCell.appendChild(download);

      const canEdit = ["REVISION_REQUESTED", "DRAFT"].includes(status) &&
        submission.templateType !== "Uploaded-Document";
      if (canEdit) {
        const edit = document.createElement("a");
        edit.href = `fill-template.html?resubmit=${submission._id}`;
        edit.textContent = "Fix & Resubmit";
        edit.classList.add("download-btn");
        actionCell.appendChild(edit);
      }

      if (status !== "APPROVED") {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Delete";
        remove.classList.add("delete-btn", "delete-my-submission");
        remove.dataset.id = submission._id;
        remove.dataset.title = submission.title;
        actionCell.appendChild(remove);
      }

      row.appendChild(actionCell);
      mySubmissionList.appendChild(row);
    });

    filterHistory();
  } catch (error) {
    console.error("History error:", error);
    mySubmissionList.innerHTML = '<tr><td colspan="6">Unable to load your history.</td></tr>';
  }
}

mySubmissionList?.addEventListener("click", async (event) => {
  const button = event.target.closest(".delete-my-submission");
  if (!button) return;

  try {
    if (await deleteSubmission(button.dataset.id, button.dataset.title)) {
      loadMySubmissions();
    }
  } catch (error) {
    console.error("Delete submission error:", error);
    alert(error.message);
  }
});

// Search box + status filter on the History page
const historySearch = document.getElementById("history-search");
const historyFilter = document.getElementById("history-filter");

function filterHistory() {
  if (!mySubmissionList || !historySearch) return;
  const query = historySearch.value.trim().toLowerCase();
  const status = historyFilter.value;
  let shown = 0;

  mySubmissionList.querySelectorAll("tr[data-status]").forEach((row) => {
    const matchesText = !query || row.textContent.toLowerCase().includes(query);
    const matchesStatus = !status || row.dataset.status === status;
    row.hidden = !(matchesText && matchesStatus);
    if (!row.hidden) shown++;
  });

  const rows = mySubmissionList.querySelectorAll("tr[data-status]").length;
  document.getElementById("history-no-results").hidden = rows === 0 || shown > 0;
}

historySearch?.addEventListener("input", filterHistory);
historyFilter?.addEventListener("change", filterHistory);

if (mySubmissionList) {
  loadMySubmissions();
}

// ===== Dashboard side menu navigation =====
document.getElementById("boilerplates-btn")?.addEventListener("click", () => {
  window.location.href = "boilerplatesgw.html";
});

document.getElementById("submission-box-btn")?.addEventListener("click", () => {
  const role = localStorage.getItem("selectedRole");
  window.location.href = role === "ORSP Officer" ? "dashboardORSP.html" : "submissiongw.html";
});

// ===== Fill Out Template: choose any of the 5 templates, preview, download =====
document.getElementById("fill-template-btn")?.addEventListener("click", () => {
  window.location.href = "fill-template.html";
});

const fillTemplateForm = document.getElementById("fill-template-form");
const templateSelect = document.getElementById("template-select");
const templateFields = document.getElementById("template-fields");
const previewSection = document.getElementById("template-preview-section");
const previewBox = document.getElementById("template-preview");

let templateList = [];      // all templates from the backend
let currentTemplate = null; // the one that is selected

// "numHighSchoolStudents" -> "Num High School Students"
function toLabel(key) {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase());
}

if (fillTemplateForm && templateSelect) {
  loadTemplateList();
}

async function loadTemplateList() {
  try {
    const response = await fetch(`${API_URL}/api/documents/template-fields`);
    templateList = await response.json();

    if (!response.ok) {
      throw new Error(templateList.error || "Unable to load templates.");
    }

    templateSelect.innerHTML = "";
    templateList.forEach((t) => {
      const option = document.createElement("option");
      option.value = t.type;
      option.textContent = t.name;
      templateSelect.appendChild(option);
    });

    // Open a specific template if the link says so: fill-template.html?type=nasa-biosketch
    const wanted = new URLSearchParams(window.location.search).get("type");
    if (wanted && templateList.some((t) => t.type === wanted)) {
      templateSelect.value = wanted;
    }

    showTemplateFields();
    if (resubmitId) loadResubmission();
  } catch (error) {
    console.error("Template list error:", error);
    templateSelect.innerHTML = '<option value="">Unable to load templates</option>';
  }
}

templateSelect?.addEventListener("change", showTemplateFields);

// Build the form for the selected template from its default values.
// Fields are grouped: text boxes, yes/no options, and tables.
function showTemplateFields() {
  currentTemplate = templateList.find((t) => t.type === templateSelect.value);
  templateFields.innerHTML = "";
  previewSection.hidden = true;
  if (!currentTemplate) return;

  const entries = Object.entries(currentTemplate.defaults);
  const textFields = entries.filter(([, value]) => typeof value === "string" || typeof value === "number");
  const options = entries.filter(([, value]) => typeof value === "boolean");
  const tables = entries.filter(([, value]) => Array.isArray(value));

  // Group 1: text boxes in two columns (long text takes the full width)
  if (textFields.length > 0) {
    const group = createFieldGroup("✏️ Information", `${textFields.length} fields`);
    const grid = document.createElement("div");
    grid.classList.add("field-grid");

    textFields.forEach(([key, value]) => {
      const text = String(value ?? "");
      const field = document.createElement("div");
      field.classList.add("field");
      if (text.length > 80) field.classList.add("wide");

      const label = document.createElement("label");
      label.textContent = toLabel(key);
      label.htmlFor = `field-${key}`;

      const input = document.createElement(text.length > 80 ? "textarea" : "input");
      if (input.tagName === "TEXTAREA") input.rows = 3;
      else input.type = "text";
      input.id = `field-${key}`;
      input.name = key;
      input.placeholder = text;
      input.dataset.kind = "text";

      field.append(label, input);
      grid.appendChild(field);
    });

    group.appendChild(grid);
    templateFields.appendChild(group);
  }

  // Group 2: yes/no options as a grid of checkboxes
  if (options.length > 0) {
    const group = createFieldGroup("☑️ Options", "Check what applies");
    const grid = document.createElement("div");
    grid.classList.add("checkbox-grid");

    options.forEach(([key, value]) => {
      const label = document.createElement("label");
      label.classList.add("checkbox-field");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.name = key;
      box.dataset.kind = "boolean";
      box.checked = value;
      label.append(box, " " + toLabel(key));
      grid.appendChild(label);
    });

    group.appendChild(grid);
    templateFields.appendChild(group);
  }

  // Group 3: one card per table
  tables.forEach(([key, rows]) => {
    const group = createFieldGroup(`📊 ${toLabel(key)}`, `${rows.length} rows`);
    group.appendChild(buildTableField(key, rows));
    templateFields.appendChild(group);
  });
}

function createFieldGroup(title, subtitle) {
  const group = document.createElement("section");
  group.classList.add("fill-card", "field-group");

  const header = document.createElement("div");
  header.classList.add("fill-card-title");
  const h2 = document.createElement("h2");
  h2.textContent = title;
  const small = document.createElement("span");
  small.classList.add("group-count");
  small.textContent = subtitle;
  header.append(h2, small);

  group.appendChild(header);
  return group;
}

// Editable table for list fields (degrees, cohort rows, etc.)
function buildTableField(key, rows) {
  const wrapper = document.createElement("div");
  wrapper.classList.add("table-field");
  wrapper.dataset.key = key;

  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  const table = document.createElement("table");
  table.classList.add("boilerplates-table");
  table.innerHTML = `<thead><tr>${columns.map((c) => `<th>${toLabel(c)}</th>`).join("")}<th></th></tr></thead>`;
  const body = document.createElement("tbody");
  table.appendChild(body);

  const addRow = (row) => {
    const tr = document.createElement("tr");
    columns.forEach((col) => {
      const td = document.createElement("td");
      const input = document.createElement("input");
      input.type = "text";
      input.dataset.col = col;
      input.value = row[col] ?? "";
      td.appendChild(input);
      tr.appendChild(td);
    });
    const removeTd = document.createElement("td");
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.textContent = "✕";
    removeBtn.classList.add("remove-row-btn");
    removeBtn.addEventListener("click", () => tr.remove());
    removeTd.appendChild(removeBtn);
    tr.appendChild(removeTd);
    body.appendChild(tr);
  };

  rows.forEach(addRow);

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.textContent = "+ Add Row";
  addBtn.classList.add("add-row-btn");
  addBtn.addEventListener("click", () => addRow({}));

  const scroll = document.createElement("div");
  scroll.classList.add("boilerplates-table-wrapper");
  scroll.appendChild(table);
  wrapper.append(scroll, addBtn);
  return wrapper;
}

// Collect only what the user changed, so empty fields keep the default wording
function collectTemplateAnswers() {
  const answers = {};
  const defaults = currentTemplate.defaults;

  templateFields.querySelectorAll('[data-kind="text"]').forEach((input) => {
    if (input.value.trim() !== "") answers[input.name] = input.value.trim();
  });

  templateFields.querySelectorAll('[data-kind="boolean"]').forEach((box) => {
    if (box.checked !== defaults[box.name]) answers[box.name] = box.checked;
  });

  templateFields.querySelectorAll(".table-field").forEach((wrapper) => {
    const key = wrapper.dataset.key;
    const rows = [...wrapper.querySelectorAll("tbody tr")].map((tr) => {
      const row = {};
      tr.querySelectorAll("input[data-col]").forEach((input) => {
        row[input.dataset.col] = input.value.trim();
      });
      return row;
    });
    if (JSON.stringify(rows) !== JSON.stringify(defaults[key])) answers[key] = rows;
  });

  return answers;
}

// Preview button
const previewTemplateBtn = document.getElementById("preview-template-btn");

previewTemplateBtn?.addEventListener("click", async () => {
  if (!currentTemplate) return;

  previewTemplateBtn.disabled = true;
  previewTemplateBtn.textContent = "Loading...";

  try {
    const response = await fetch(`${API_URL}/api/documents/preview/${currentTemplate.type}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(collectTemplateAnswers())
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Unable to create the preview.");
    }

    previewBox.innerHTML = data.html;
    previewSection.hidden = false;
    previewSection.scrollIntoView({ behavior: "smooth" });
  } catch (error) {
    console.error("Preview error:", error);
    alert(error.message);
  } finally {
    previewTemplateBtn.disabled = false;
    previewTemplateBtn.textContent = "👁 Preview";
  }
});

// Download button (form submit)
fillTemplateForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentTemplate) return;

  try {
    const response = await fetch(`${API_URL}/api/documents/generate/${currentTemplate.type}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(collectTemplateAnswers())
    });

    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || "Unable to fill the template.");
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${currentTemplate.name.replace(/[^A-Za-z0-9]+/g, "_")}.docx`;
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error("Fill template error:", error);
    alert(error.message);
  }
});

document.getElementById("preview-download-btn")?.addEventListener("click", () => {
  fillTemplateForm.requestSubmit();
});

document.getElementById("preview-close-btn")?.addEventListener("click", () => {
  previewSection.hidden = true;
});

document.getElementById("reset-template-btn")?.addEventListener("click", () => {
  showTemplateFields(); // rebuilds the form with the defaults
});

// ===== Send the filled template to ORSP (Andy's submit / resubmit routes) =====
const sendSection = document.getElementById("send-section");
const sendToOrspBtn = document.getElementById("send-to-orsp-btn");

// fill-template.html?resubmit=<id> opens a rejected submission so the writer can fix it
const resubmitId = new URLSearchParams(window.location.search).get("resubmit");

// Only Grant Writers send templates to ORSP
if (sendSection && localStorage.getItem("userRole") === "ORSP Officer") {
  sendSection.hidden = true;
  document.getElementById("preview-send-btn").hidden = true;
}

document.getElementById("preview-send-btn")?.addEventListener("click", () => {
  sendSection.scrollIntoView({ behavior: "smooth" });
  document.getElementById("send-title").focus();
});

// Fill the form with a saved submission (for "Fix & Resubmit")
async function loadResubmission() {
  try {
    const response = await fetch(`${API_URL}/api/documents/submission/${resubmitId}`, { headers: authHeaders() });
    const submission = await response.json();
    if (!response.ok) throw new Error(submission.error || "Unable to load the submission.");

    const slug = String(submission.templateType || "").toLowerCase();
    if (!templateList.some((t) => t.type === slug)) {
      throw new Error("This submission can't be edited here.");
    }

    // Lock the template and rebuild the form
    templateSelect.value = slug;
    templateSelect.disabled = true;
    showTemplateFields();

    const formData = submission.formData || {};
    const defaults = currentTemplate.defaults;

    Object.keys(defaults).forEach((key) => {
      if (!(key in formData)) return;
      const value = formData[key];

      if (Array.isArray(defaults[key])) {
        // Replace the table with the saved rows
        const oldTable = templateFields.querySelector(`.table-field[data-key="${key}"]`);
        if (oldTable && Array.isArray(value)) oldTable.replaceWith(buildTableField(key, value));
      } else if (typeof defaults[key] === "boolean") {
        const box = templateFields.querySelector(`input[name="${key}"]`);
        if (box) box.checked = Boolean(value);
      } else {
        const input = document.getElementById(`field-${key}`);
        // Only fill boxes that are different from the standard wording
        if (input && String(value) !== String(defaults[key])) input.value = value;
      }
    });

    document.getElementById("send-title").value = submission.title || "";
    document.getElementById("send-agency").value = submission.fundingAgency || "";
    document.getElementById("send-notes").value = submission.description || "";

    // Show ORSP's feedback at the top
    const banner = document.createElement("section");
    banner.classList.add("fill-card", "resubmit-banner");
    const title = document.createElement("h2");
    title.textContent = "✏️ Fixing a rejected submission";
    const feedback = document.createElement("p");
    feedback.textContent = submission.orspNotes ? `ORSP feedback: ${submission.orspNotes}` : "ORSP asked for changes.";
    banner.append(title, feedback);
    document.querySelector(".fill-header").after(banner);

    document.querySelector("#send-section h2").textContent = "📤 Resubmit to ORSP";
    sendToOrspBtn.textContent = "Resubmit to ORSP";
    document.getElementById("preview-send-btn").textContent = "📤 Resubmit to ORSP";
  } catch (error) {
    console.error("Resubmit load error:", error);
    alert(error.message);
  }
}

sendToOrspBtn?.addEventListener("click", async () => {
  if (!currentTemplate) return;

  const title = document.getElementById("send-title").value.trim();
  if (!title) {
    alert("Please give your submission a title.");
    document.getElementById("send-title").focus();
    return;
  }

  const buttonText = sendToOrspBtn.textContent;
  sendToOrspBtn.disabled = true;
  sendToOrspBtn.textContent = "Sending...";

  try {
    const fundingAgency = document.getElementById("send-agency").value.trim();
    const description = document.getElementById("send-notes").value.trim();
    const answers = collectTemplateAnswers();

    // New submission -> POST /submit/:type    Fixing a rejected one -> PUT /resubmit/:id
    const request = resubmitId
      ? {
          url: `${API_URL}/api/documents/resubmit/${resubmitId}`,
          method: "PUT",
          // Send every field, so boxes you cleared go back to the standard wording
          body: { title, formData: { ...currentTemplate.defaults, ...answers } }
        }
      : {
          url: `${API_URL}/api/documents/submit/${currentTemplate.type}`,
          method: "POST",
          body: { ...answers, title, fundingAgency, description }
        };

    const response = await fetch(request.url, {
      method: request.method,
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(request.body)
    });

    // Read the answer safely: if the server sends back HTML (for example
    // "Cannot POST" because it was not restarted), show a clear message
    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(response.status === 404
        ? "The server doesn't know this route yet. Stop it (Ctrl + C) and run node server.js again."
        : `Server error (${response.status}). Check the server terminal.`);
    }
    if (!response.ok) {
      throw new Error(data.error || "Unable to send to ORSP.");
    }

    alert(data.message + "\nYou can follow its status in History.");
    window.location.href = "submissiongw.html";
  } catch (error) {
    console.error("Send to ORSP error:", error);
    alert(error.message);
  } finally {
    sendToOrspBtn.disabled = false;
    sendToOrspBtn.textContent = buttonText;
  }
});

// ===================================================================
// ===== Navigation: top bar, sidebar, login check =====
// ===================================================================
const currentPage = window.location.pathname.split("/").pop() || "index.html";

function getUserRole() {
  return localStorage.getItem("userRole") || localStorage.getItem("selectedRole");
}

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem("currentUser"));
  } catch {
    return null;
  }
}

function homePage() {
  return getUserRole() === "ORSP Officer" ? "dashboardORSP.html" : "dashboardgw.html";
}

function closeSideMenu() {
  if (sideMenu) sideMenu.style.left = "-250px";
}

// Pages that need you to be logged in
const loginPages = [
  "dashboard.html", "dashboardgw.html", "dashboardORSP.html", "boilerplatesgw.html",
  "submissiongw.html", "profilegw.html", "settingsgw.html", "fill-template.html",
  "manage-account-requests.html"
];
const orspOnlyPages = ["dashboardORSP.html", "manage-account-requests.html"];
const grantWriterOnlyPages = ["dashboardgw.html", "submissiongw.html"];

if (loginPages.includes(currentPage) && !localStorage.getItem("authToken")) {
  window.location.href = "login.html";
} else if (orspOnlyPages.includes(currentPage) && getUserRole() === "Grant Writer") {
  window.location.href = homePage();
} else if (grantWriterOnlyPages.includes(currentPage) && getUserRole() === "ORSP Officer") {
  window.location.href = homePage();
}

// "Welcome, Name"
const welcomeName = document.getElementById("welcome-name");
const loggedInUser = getCurrentUser();
if (welcomeName && loggedInUser?.name) {
  welcomeName.textContent = `Welcome, ${loggedInUser.name}`;
}

function logout() {
  localStorage.removeItem("authToken");
  localStorage.removeItem("currentUser");
  localStorage.removeItem("userRole");
  localStorage.removeItem("selectedRole");
  window.location.href = "index.html";
}

function showHelp() {
  if (getUserRole() === "ORSP Officer") {
    alert("ORSP Officer help:\n\n" +
      "• Upload Template: add a new boilerplate file for Grant Writers.\n" +
      "• Manage Templates: download or delete uploaded templates.\n" +
      "• Review Submissions: download documents sent by Grant Writers.\n" +
      "• Review Accounts: approve or deny new Grant Writer accounts.");
  } else {
    alert("Grant Writer help:\n\n" +
      "• Boilerplate Templates: download the latest approved templates.\n" +
      "• Fill Out Template: type your information, preview it, and download a Word file.\n" +
      "• History: see everything you sent to ORSP, with its status and feedback.\n" +
      "• Profile / Settings: update your information and password.");
  }
}

// ===== Notifications (the 🔔 button, a red count badge and a pop-up message) =====
let notificationPanel = null;

function getNotificationPanel() {
  if (!notificationPanel) {
    notificationPanel = document.createElement("div");
    notificationPanel.classList.add("notification-panel");
    notificationPanel.hidden = true;
    document.body.appendChild(notificationPanel);

    // Clicking somewhere else closes the panel
    document.addEventListener("click", (event) => {
      if (!notificationPanel.hidden &&
          !notificationPanel.contains(event.target) &&
          !event.target.closest(".nav-btn")) {
        notificationPanel.hidden = true;
      }
    });
  }
  return notificationPanel;
}

// items: [{ kind, text, detail, unread }]
function renderNotificationPanel(items) {
  const panel = getNotificationPanel();
  panel.innerHTML = "";

  const header = document.createElement("div");
  header.classList.add("notification-header");
  const title = document.createElement("h3");
  title.textContent = "🔔 Notifications";
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "✕";
  close.classList.add("notification-close");
  close.addEventListener("click", () => { panel.hidden = true; });
  header.append(title, close);
  panel.appendChild(header);

  if (items.length === 0) {
    const empty = document.createElement("p");
    empty.classList.add("empty-note");
    empty.textContent = "You're all caught up.";
    panel.appendChild(empty);
    return;
  }

  items.forEach((item) => {
    const box = document.createElement("div");
    box.classList.add("notification-item", `notification-${item.kind}`);
    if (item.unread) box.classList.add("unread");

    const text = document.createElement("p");
    text.classList.add("notification-text");
    text.textContent = item.text;
    box.appendChild(text);

    if (item.detail) {
      const detail = document.createElement("p");
      detail.classList.add("notification-detail");
      detail.textContent = item.detail;
      box.appendChild(detail);
    }
    panel.appendChild(box);
  });
}

function setNotificationBadge(count) {
  document.querySelectorAll(".nav-btn").forEach((button) => {
    if (!button.textContent.includes("Notifications")) return;
    let badge = button.querySelector(".notif-badge");
    if (!badge) {
      badge = document.createElement("span");
      badge.classList.add("notif-badge");
      button.appendChild(badge);
    }
    badge.textContent = count;
    badge.hidden = count === 0;
  });
}

// Grant Writer: which reviews have I already seen? (saved in this browser)
function seenReviewsKey() {
  return `seenReviews_${getCurrentUser()?.id || "user"}`;
}

function getSeenReviews() {
  try {
    return JSON.parse(localStorage.getItem(seenReviewsKey())) || {};
  } catch {
    return {};
  }
}

// A review counts as new when its status or update time changed since you last looked
function reviewSignature(s) {
  return `${s.status}|${s.updatedAt}`;
}

function markReviewsSeen(submissions) {
  const seen = getSeenReviews();
  submissions.forEach((s) => { seen[s._id] = reviewSignature(s); });
  localStorage.setItem(seenReviewsKey(), JSON.stringify(seen));
}

// Grant Writer: one notification per reviewed submission
function writerNotificationItems(submissions) {
  const seen = getSeenReviews();
  return submissions
    .filter((s) => ["APPROVED", "REVISION_REQUESTED", "UNDER_REVIEW"].includes(s.status))
    .map((s) => {
      const messages = {
        APPROVED: `✅ Your boilerplate "${s.title}" was accepted by ORSP.`,
        REVISION_REQUESTED: `❌ Your boilerplate "${s.title}" was rejected. Open History to fix and resubmit it.`,
        UNDER_REVIEW: `🔍 ORSP is reviewing "${s.title}".`
      };
      return {
        kind: s.status,
        text: messages[s.status],
        detail: s.orspNotes ? `Feedback: ${s.orspNotes}` : "",
        unread: seen[s._id] !== reviewSignature(s)
      };
    });
}

// ORSP: what is waiting for them
async function orspNotificationItems() {
  const headers = authHeaders();
  const [writersRes, officersRes, submissionsRes] = await Promise.all([
    fetch(`${API_URL}/api/GrantWriter`, { headers }),
    fetch(`${API_URL}/api/ORSP`, { headers }),
    fetch(`${API_URL}/api/documents/orsp/all?status=SUBMITTED_TO_ORSP`, { headers })
  ]);
  const writers = writersRes.ok ? await writersRes.json() : [];
  const officers = officersRes.ok ? await officersRes.json() : [];
  const waiting = submissionsRes.ok ? await submissionsRes.json() : [];

  const pendingAccounts =
    writers.filter((w) => w.status === "pending").length +
    officers.filter((o) => o.status === "pending").length;

  const items = [];
  if (pendingAccounts > 0) {
    items.push({ kind: "UNDER_REVIEW", text: `👥 ${pendingAccounts} account request(s) waiting for approval.`, detail: "Go to Review Accounts.", unread: true });
  }
  waiting.forEach((s) => {
    items.push({ kind: "SUBMITTED_TO_ORSP", text: `📋 New submission: "${s.title}"`, detail: `From ${s.submittedBy?.name || "a Grant Writer"}. Click Review in the submissions table.`, unread: true });
  });
  return items;
}

async function showNotifications() {
  const panel = getNotificationPanel();
  if (!panel.hidden) {
    panel.hidden = true;
    return;
  }

  try {
    if (getUserRole() === "ORSP Officer") {
      renderNotificationPanel(await orspNotificationItems());
    } else {
      const submissions = await fetchMySubmissions();
      renderNotificationPanel(writerNotificationItems(submissions));

      // Opening the panel marks everything as read
      markReviewsSeen(submissions);
      setNotificationBadge(0);
      document.querySelector(".notification-toast")?.remove();
    }
    panel.hidden = false;
  } catch (error) {
    console.error("Notifications error:", error);
    alert("Unable to load notifications.");
  }
}

// Pop-up message in the corner for a new review
function showNotificationToast(item, total) {
  document.querySelector(".notification-toast")?.remove();

  const toast = document.createElement("div");
  toast.classList.add("notification-toast", `notification-${item.kind}`);

  const text = document.createElement("p");
  text.classList.add("notification-text");
  text.textContent = item.text;
  toast.appendChild(text);

  if (item.detail) {
    const detail = document.createElement("p");
    detail.classList.add("notification-detail");
    detail.textContent = item.detail;
    toast.appendChild(detail);
  }

  const actions = document.createElement("div");
  actions.classList.add("toast-actions");

  const view = document.createElement("button");
  view.type = "button";
  view.textContent = total > 1 ? `View all (${total})` : "View";
  view.classList.add("download-btn");
  view.addEventListener("click", (event) => {
    event.stopPropagation();
    toast.remove();
    showNotifications();
  });

  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.textContent = "Dismiss";
  dismiss.classList.add("notification-close");
  dismiss.addEventListener("click", () => toast.remove());

  actions.append(view, dismiss);
  toast.appendChild(actions);
  document.body.appendChild(toast);
}

// When a page with the top bar opens, check for new notifications
async function checkNewNotifications() {
  if (!localStorage.getItem("authToken")) return;
  if (!document.querySelector(".nav-btn")) return;

  try {
    if (getUserRole() === "ORSP Officer") {
      setNotificationBadge((await orspNotificationItems()).length);
      return;
    }

    const submissions = await fetchMySubmissions();
    const unread = writerNotificationItems(submissions).filter((item) => item.unread);
    setNotificationBadge(unread.length);
    if (unread.length > 0) {
      showNotificationToast(unread[0], unread.length);
    }
  } catch (error) {
    console.error("Notification check error:", error);
  }
}

checkNewNotifications();

// Top bar buttons
document.querySelectorAll(".nav-btn").forEach((button) => {
  if (button.id === "menu-btn") return;
  const text = button.textContent;

  if (text.includes("Logout")) button.addEventListener("click", logout);
  else if (text.includes("Home")) button.addEventListener("click", () => { window.location.href = homePage(); });
  else if (text.includes("Help")) button.addEventListener("click", showHelp);
  else if (text.includes("Notifications")) button.addEventListener("click", showNotifications);
});

// The "☰ Menu" button inside the sidebar closes it
document.querySelectorAll(".logo-placeholder").forEach((button) => {
  button.addEventListener("click", closeSideMenu);
});

document.getElementById("gw-fill-template-btn")?.addEventListener("click", () => {
  window.location.href = "fill-template.html";
});

// Sidebar buttons without an id: go to a page based on their text.
// The order matters ("Review Submissions" must be checked before "Submission").
const sidebarLinks = [
  ["Review Submissions", "dashboardORSP.html#submissions-section"],
  ["Manage Boilerplates", "dashboardORSP.html#templates-section"],
  ["Review Accounts", "manage-account-requests.html"],
  ["Boilerplate Templates", "boilerplatesgw.html"],
  ["History", "submissiongw.html"],
  ["Submission", "submissiongw.html"],
  ["Profile", "profilegw.html"],
  ["Settings", "settingsgw.html"]
];

document.querySelectorAll(".side-btn").forEach((button) => {
  if (button.id || button.classList.contains("back-sidebar") || button.classList.contains("boilerplate-toggle")) return;

  const match = sidebarLinks.find(([text]) => button.textContent.includes(text));
  if (!match) return;

  button.addEventListener("click", () => {
    closeSideMenu();
    window.location.href = match[1];
  });
});


// "Forgot password?" on the login page
document.querySelector(".forgot")?.addEventListener("click", () => {
  window.location.href = "forgot-password.html";
});

// Forgot Password page: ask the backend to email a reset link
const forgotPasswordForm = document.getElementById("forgot-password-form");
const forgotRole = document.getElementById("forgot-role");

if (forgotRole && localStorage.getItem("selectedRole")) {
  forgotRole.value = localStorage.getItem("selectedRole");
}

forgotPasswordForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const response = await fetch(`${API_URL}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: document.getElementById("forgot-email").value.trim(),
        role: forgotRole.value
      })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Unable to send the reset link.");
    }

    alert(data.message + "\nCheck your inbox (and the spam folder).");
    window.location.href = "login.html";
  } catch (error) {
    console.error("Forgot password error:", error);
    alert(error.message);
  }
});

// Reset Password page: the link in the email has ?token=...&role=...
const resetPasswordForm = document.getElementById("reset-password-form");

resetPasswordForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const params = new URLSearchParams(window.location.search);
  const newPassword = document.getElementById("reset-new-password").value;
  const confirmPassword = document.getElementById("reset-confirm-password").value;

  if (newPassword !== confirmPassword) {
    alert("The passwords do not match.");
    return;
  }

  try {
    const response = await fetch(`${API_URL}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: params.get("token"),
        role: params.get("role"),
        newPassword
      })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Unable to reset the password.");
    }

    alert(data.message);
    localStorage.setItem("selectedRole", params.get("role"));
    window.location.href = "login.html";
  } catch (error) {
    console.error("Reset password error:", error);
    alert(error.message);
  }
});

document.getElementById("reset-go-login-btn")?.addEventListener("click", () => {
  window.location.href = "login.html";
});

// ===================================================================
// ===== ORSP: manage uploaded templates (download / delete) =====
// ===================================================================
const orspFileList = document.getElementById("orsp-file-list");

if (orspFileList) {
  loadOrspFiles();
}

async function loadOrspFiles() {
  try {
    const response = await fetch(`${API_URL}/api/files`);
    const files = await response.json();

    if (!response.ok) {
      throw new Error(files.error || "Unable to load files.");
    }

    orspFileList.innerHTML = "";

    if (files.length === 0) {
      orspFileList.innerHTML = '<tr><td colspan="4">No templates uploaded yet.</td></tr>';
      return;
    }

    files.forEach((file) => {
      const row = document.createElement("tr");

      [file.originalName, file.category, file.description || "—"].forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      const actionCell = document.createElement("td");

      const download = document.createElement("a");
      download.href = `${API_URL}/api/files/${file._id}/download`;
      download.textContent = "Download";
      download.classList.add("download-btn");

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.classList.add("delete-btn", "delete-file");
      remove.dataset.id = file._id;
      remove.dataset.name = file.originalName;

      actionCell.append(download, " ", remove);
      row.appendChild(actionCell);
      orspFileList.appendChild(row);
    });
  } catch (error) {
    console.error("ORSP file list error:", error);
    orspFileList.innerHTML = '<tr><td colspan="4">Unable to load templates.</td></tr>';
  }
}

orspFileList?.addEventListener("click", async (event) => {
  const button = event.target.closest(".delete-file");
  if (!button) return;

  if (!confirm(`Delete "${button.dataset.name}"? Grant Writers will no longer see it.`)) return;

  try {
    const response = await fetch(`${API_URL}/api/files/${button.dataset.id}`, { method: "DELETE" });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to delete file.");
    }

    loadOrspFiles();
  } catch (error) {
    console.error("Delete file error:", error);
    alert(error.message);
  }
});

// ===================================================================
// ===== Profile and Settings =====
// ===================================================================
function accountUrl() {
  const user = getCurrentUser();
  const base = getUserRole() === "ORSP Officer" ? "ORSP" : "GrantWriter";
  return `${API_URL}/api/${base}/${user?.id}`;
}

// Save changes to the logged-in account (name, email, phone, organization)
async function updateAccount(updates) {
  const response = await fetch(accountUrl(), {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${localStorage.getItem("authToken")}`
    },
    body: JSON.stringify(updates)
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Unable to save changes.");
  }

  // Keep the saved user info up to date
  const user = { ...getCurrentUser(), ...updates };
  localStorage.setItem("currentUser", JSON.stringify(user));
  return user;
}

// Profile page
const profileCard = document.getElementById("profile-card");
const editProfileBtn = document.getElementById("edit-profile-btn");
let editingProfile = false;

function profileFields() {
  const fields = [["name", "Name"], ["email", "Email"], ["phone", "Phone Number"]];
  if (getUserRole() !== "ORSP Officer") fields.push(["organization", "Organization"]);
  return fields;
}

function renderProfile() {
  const user = getCurrentUser() || {};
  profileCard.innerHTML = "";

  const rows = [...profileFields(), ["role", "Role"]];

  rows.forEach(([key, label]) => {
    const row = document.createElement("div");
    row.classList.add("profile-row");

    const name = document.createElement("span");
    name.classList.add("profile-label");
    name.textContent = label;
    row.appendChild(name);

    if (editingProfile && key !== "role") {
      const input = document.createElement("input");
      input.type = key === "email" ? "email" : "text";
      input.dataset.key = key;
      input.value = user[key] || "";
      input.classList.add("profile-input");
      row.appendChild(input);
    } else {
      const value = document.createElement("span");
      value.classList.add("profile-value");
      value.textContent = key === "role" ? (getUserRole() || "—") : (user[key] || "—");
      row.appendChild(value);
    }

    profileCard.appendChild(row);
  });

  editProfileBtn.textContent = editingProfile ? "Save Changes" : "Edit Profile";
}

if (profileCard && editProfileBtn) {
  renderProfile();

  editProfileBtn.addEventListener("click", async () => {
    if (!editingProfile) {
      editingProfile = true;
      renderProfile();
      return;
    }

    const updates = {};
    profileCard.querySelectorAll(".profile-input").forEach((input) => {
      updates[input.dataset.key] = input.value.trim();
    });

    if (Object.values(updates).some((value) => value === "")) {
      alert("Please fill in every field.");
      return;
    }

    try {
      await updateAccount(updates);
      editingProfile = false;
      renderProfile();
      alert("Profile updated.");
    } catch (error) {
      console.error("Profile update error:", error);
      alert(error.message);
    }
  });
}

// Settings page: change email / phone / password
async function promptAndUpdate(key, label) {
  const user = getCurrentUser() || {};
  const value = prompt(`Enter your new ${label}:`, user[key] || "");
  if (value === null || value.trim() === "" || value.trim() === user[key]) return;

  try {
    await updateAccount({ [key]: value.trim() });
    alert(`Your ${label} was updated.`);
  } catch (error) {
    console.error("Settings update error:", error);
    alert(error.message);
  }
}

document.getElementById("change-email-btn")?.addEventListener("click", () => promptAndUpdate("email", "email address"));
document.getElementById("change-phone-btn")?.addEventListener("click", () => promptAndUpdate("phone", "phone number"));

const changePasswordForm = document.getElementById("change-password-form");

document.getElementById("change-password-btn")?.addEventListener("click", () => {
  changePasswordForm.hidden = !changePasswordForm.hidden;
});

changePasswordForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const currentPassword = document.getElementById("current-password").value;
  const newPassword = document.getElementById("new-password").value;
  const confirmNewPassword = document.getElementById("confirm-new-password").value;

  if (newPassword !== confirmNewPassword) {
    alert("The new passwords do not match.");
    return;
  }

  try {
    const response = await fetch(`${accountUrl()}/password`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${localStorage.getItem("authToken")}`
      },
      body: JSON.stringify({ currentPassword, newPassword })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Unable to change password.");
    }

    alert(data.message);
    changePasswordForm.reset();
    changePasswordForm.hidden = true;
  } catch (error) {
    console.error("Change password error:", error);
    alert(error.message);
  }
});

// Settings checkboxes are saved in this browser
function getSettings() {
  try {
    return JSON.parse(localStorage.getItem("settings")) || {};
  } catch {
    return {};
  }
}

function applyDisplaySettings() {
  const settings = getSettings();
  document.body.classList.toggle("dark-mode", Boolean(settings.darkMode));
  document.body.classList.toggle("compact-view", Boolean(settings.compactView));
  document.body.classList.toggle("large-text", Boolean(settings.largeText));
}

applyDisplaySettings(); // runs on every page

document.querySelectorAll("[data-setting]").forEach((box) => {
  const settings = getSettings();
  if (box.dataset.setting in settings) box.checked = settings[box.dataset.setting];

  box.addEventListener("change", () => {
    const updated = { ...getSettings(), [box.dataset.setting]: box.checked };
    localStorage.setItem("settings", JSON.stringify(updated));
    applyDisplaySettings();
  });
});
