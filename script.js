// ===== Session helpers =====
// Returns the logged-in user saved at login, or null
function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem("currentUser"));
  } catch (error) {
    return null;
  }
}

// Each role has its own dashboard
function getHomeDashboard(role) {
  if (role === "ORSPMember") return "dashboardORSP.html";
  if (role === "GrantWriter") return "dashboardgw.html";
  return "index.html";
}

// Reads the expiry time inside the JWT (the server still checks the signature)
function isTokenExpired(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return !payload.exp || payload.exp * 1000 <= Date.now();
  } catch (error) {
    return true;
  }
}

function clearSession() {
  localStorage.removeItem("authToken");
  localStorage.removeItem("currentUser");
  localStorage.removeItem("selectedRole");
}

// ===== Page access check =====
// Pages mark who may open them with <body data-role="GrantWriter"> or <body data-role="ORSPMember">
const requiredRole = document.body?.dataset.role;

if (requiredRole) {
  const token = localStorage.getItem("authToken");
  const user = getCurrentUser();

  let redirectTo = null;

  if (!token || !user || isTokenExpired(token)) {
    // Not logged in, or the login has expired
    clearSession();
    redirectTo = "index.html";
  } else if (user.role !== requiredRole) {
    // Logged in with the other role: go to the user's own dashboard
    redirectTo = getHomeDashboard(user.role);
  }

  if (redirectTo) {
    window.location.replace(redirectTo);
    // Stop the rest of this file so page code (data loading, alerts) doesn't run
    throw new Error(`Access check: redirecting to ${redirectTo}`);
  }
}

// Back button: return to the user's own dashboard (or the welcome page when logged out)
document.querySelector('.back-btn')?.addEventListener('click', () => {
  window.location.href = getHomeDashboard(getCurrentUser()?.role);
});

// Sidebar and menu links: <button data-nav="page.html"> or data-nav="#section-id"
document.querySelectorAll("[data-nav]").forEach((button) => {
  button.addEventListener("click", () => {
    const target = button.dataset.nav;

    if (target.startsWith("#")) {
      document.querySelector(target)?.scrollIntoView({ behavior: "smooth" });
      document.getElementById("side-menu")?.style.setProperty("left", "-250px");
    } else {
      window.location.href = target;
    }
  });
});

// Grant Writer sidebar: open/close the Boilerplate Templates submenu
const boilerplateToggle = document.getElementById("boilerplate-toggle");
const boilerplateSubmenu = document.getElementById("boilerplate-submenu");

boilerplateToggle?.addEventListener("click", () => {
  const opening = boilerplateSubmenu.hidden;
  boilerplateSubmenu.hidden = !opening;
  boilerplateToggle.setAttribute("aria-expanded", String(opening));
});

// Show the logged-in user's name where a page has <span id="welcome-name">
const welcomeName = document.getElementById("welcome-name");
if (welcomeName && getCurrentUser()?.name) {
  welcomeName.textContent = getCurrentUser().name;
}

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

// The "☰ Menu" button inside the sidebar also closes it
document.querySelector(".side-menu .logo-placeholder")?.addEventListener("click", () => {
  sideMenu.style.left = "-250px";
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

  // ORSP accounts currently require an additional ID field in the backend
  if (role === "ORSP Officer") {
    alert("ORSP Officer account creation is not connected yet.");
    return;
  }

  const accountData = {
    name: name,
    email: email,
    phone: phone,
    organization: organization,
    password: password
  };

  try {
    const response = await fetch("http://localhost:3000/api/GrantWriter", {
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

    // Save the user's name so the pending page can display it
    localStorage.setItem("pendingAccountName", name);

    // New Grant Writers automatically have status = pending
    window.location.href = "pending-approval.html";

  } catch (error) {
    console.error("Account creation error:", error);
    alert(error.message);
  }
});
// Display the Grant Writer's name on the Pending Approval page
const pendingAccountName = document.getElementById("pending-account-name");

if (pendingAccountName) {
  const savedName = localStorage.getItem("pendingAccountName");

  if (savedName) {
    pendingAccountName.textContent = savedName;
  }
}

// Manage Account Requests
const accountRequestList = document.getElementById("account-request-list");

if (accountRequestList) {
  loadPendingAccountRequests();
}

async function loadPendingAccountRequests() {
  try {
    const authToken = localStorage.getItem("authToken");

    if (!authToken) {
      alert("You must be logged in as an ORSP Officer.");
      window.location.href = "login.html";
      return;
    }

    const response = await fetch("http://localhost:3000/api/GrantWriter", {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${authToken}`
      }
    });

    const grantWriters = await response.json();

    if (!response.ok) {
      throw new Error("Unable to retrieve account requests.");
    }

    // Display all Grant Writer accounts
    accountRequestList.innerHTML = "";

    if (grantWriters.length === 0) {
      accountRequestList.textContent = "No Grant Writer accounts found.";
      return;
    }

    grantWriters.forEach((writer) => {
      const request = document.createElement("div");
      request.classList.add("account-request");

      // Safely display account information
      const details = document.createElement("div");

      const name = document.createElement("h3");
      name.textContent = writer.name;

      details.appendChild(name);

      for (const [label, value] of [
        ["Email", writer.email],
        ["Phone", writer.phone],
        ["Organization", writer.organization],
        ["Status", writer.status]
      ]) {
        const paragraph = document.createElement("p");
        const strong = document.createElement("strong");

        strong.textContent = `${label}: `;
        paragraph.append(strong, document.createTextNode(value ?? ""));
        details.appendChild(paragraph);
      }

      request.appendChild(details);

      // Approve and Deny only appear for pending accounts
      if (writer.status === "pending") {
        const approveButton = document.createElement("button");
        approveButton.type = "button";
        approveButton.className = "btn-primary approve-account";
        approveButton.dataset.id = writer._id;
        approveButton.textContent = "Approve";

        const denyButton = document.createElement("button");
        denyButton.type = "button";
        denyButton.className = "back-btn deny-account";
        denyButton.dataset.id = writer._id;
        denyButton.textContent = "Deny";

        request.append(approveButton, denyButton);
      }

      // Delete is available for existing accounts
      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "back-btn delete-account";
      deleteButton.dataset.id = writer._id;
      deleteButton.dataset.name = writer.name;
      deleteButton.textContent = "Delete";

      request.appendChild(deleteButton);

      // Add the completed account card to the page
      accountRequestList.appendChild(request)
    });

  } catch (error) {
    console.error("Account request error:", error);
    accountRequestList.innerHTML =
      "<p>Unable to load account requests.</p>";
  }
}
// Approve or deny a Grant Writer account
accountRequestList?.addEventListener("click", async (event) => {
  const button = event.target.closest(".approve-account, .deny-account");

  if (!button) {
    return;
  }

  const grantWriterId = button.dataset.id;

  const status = button.classList.contains("approve-account")
    ? "approved"
    : "denied";

  try {
    const response = await fetch(
      `http://localhost:3000/api/GrantWriter/${grantWriterId}/status`,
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

    alert(`Grant Writer account ${status}.`);

    // Refresh the list so the reviewed account disappears
    loadPendingAccountRequests();

  } catch (error) {
    console.error("Account status update error:", error);
    alert(error.message);
  }
});

// Delete Grant Writer Account
accountRequestList?.addEventListener("click", async (event) => {
  const button = event.target.closest(".delete-account");

  if (!button) {
    return;
  }

  const grantWriterId = button.dataset.id;
  const grantWriterName = button.dataset.name;

  // Confirm before deleting
  const confirmed = confirm(
    `Are you sure you want to permanently delete ${grantWriterName}'s account? This action cannot be undone.`
  );

  if (!confirmed) {
    return;
  }

  const authToken = localStorage.getItem("authToken");

  if (!authToken) {
    alert("Your session has ended. Please log in again.");
    window.location.replace("index.html");
    return;
  }

  button.disabled = true;

  try {
    const response = await fetch(
      `http://localhost:3000/api/GrantWriter/${encodeURIComponent(grantWriterId)}`,
      {
        method: "DELETE",
        headers: {
          "Authorization": `Bearer ${authToken}`
        }
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to delete account.");
    }

    alert("Grant Writer account deleted successfully.");

    // Refresh the account list
    await loadPendingAccountRequests();

  } catch (error) {
    console.error("Account deletion error:", error);
    alert(error.message);
  } finally {
    button.disabled = false;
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

    // Send each role to its own dashboard
    window.location.href = getHomeDashboard(data.user.role);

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

// Role-Based Dashboard Navigation
const manageAccountRequestsButton = document.getElementById(
  "manage-account-requests-btn"
);

if (manageAccountRequestsButton) {
  let currentUser = null;

  try {
    currentUser = JSON.parse(localStorage.getItem("currentUser"));
  } catch (error) {
    console.error("Invalid user information:", error);
  }

  // Only ORSP Officers should see account management
  if (currentUser?.role === "ORSPMember") {
    manageAccountRequestsButton.hidden = false;

    manageAccountRequestsButton.addEventListener("click", () => {
      window.location.href = "manage-account-requests.html";
    });
  } else {
    manageAccountRequestsButton.hidden = true;
  }
}

// Logout Functionality
const logoutButton = document.getElementById("logout-btn");

logoutButton?.addEventListener("click", () => {
  // Remove the current user's session information
  clearSession();

  // Redirect to the home page
  window.location.replace("index.html");
});
// ===== Boilerplate Files: list and download =====
const API_URL = "http://localhost:3000";
const fileList = document.getElementById("file-list");

// Header that proves who is logged in (the backend requires it)
function authHeaders() {
  return { "Authorization": `Bearer ${localStorage.getItem("authToken")}` };
}

// Downloads a protected file: fetch it with the login token, then save it
async function downloadWithAuth(url, filename) {
  const response = await fetch(url, { headers: authHeaders() });

  if (!response.ok) {
    let message = "Unable to download file.";
    try {
      message = (await response.json()).error || message;
    } catch (error) {
      // response was not JSON
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(objectUrl);
}

if (fileList) {
  loadFiles();
}

async function loadFiles() {
  try {
    // The Facility / Equipment menu links add ?category=... to the page address
    const category = new URLSearchParams(window.location.search).get("category");
    const query = category ? `?category=${encodeURIComponent(category)}` : "";

    const response = await fetch(`${API_URL}/api/files${query}`, { headers: authHeaders() });
    const files = await response.json();

    if (!response.ok) {
      throw new Error(files.error || "Unable to load files.");
    }

    fileList.innerHTML = "";

    if (files.length === 0) {
      fileList.innerHTML = '<tr><td colspan="3">No templates available yet.</td></tr>';
      return;
    }

    files.forEach((file) => {
      const row = document.createElement("tr");

      const nameCell = document.createElement("td");
      nameCell.textContent = file.originalName;

      const descriptionCell = document.createElement("td");
      descriptionCell.textContent = file.description || file.category;

      const actionCell = document.createElement("td");
      const downloadButton = document.createElement("button");
      downloadButton.type = "button";
      downloadButton.className = "download-btn download-file";
      downloadButton.dataset.id = file._id;
      downloadButton.dataset.name = file.originalName;
      downloadButton.textContent = "Download";
      actionCell.appendChild(downloadButton);

      // ORSP's list (<tbody id="file-list" data-manage="true">) also gets Delete
      if (fileList.dataset.manage === "true") {
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "back-btn delete-file";
        deleteButton.dataset.id = file._id;
        deleteButton.dataset.name = file.originalName;
        deleteButton.textContent = "Delete";
        actionCell.appendChild(deleteButton);
      }

      row.append(nameCell, descriptionCell, actionCell);
      fileList.appendChild(row);
    });
  } catch (error) {
    console.error("File list error:", error);
    fileList.innerHTML = '<tr><td colspan="3">Unable to load templates.</td></tr>';
  }
}

// Download or delete a boilerplate file from the list
fileList?.addEventListener("click", async (event) => {
  const downloadButton = event.target.closest(".download-file");
  const deleteButton = event.target.closest(".delete-file");

  try {
    if (downloadButton) {
      await downloadWithAuth(
        `${API_URL}/api/files/${encodeURIComponent(downloadButton.dataset.id)}/download`,
        downloadButton.dataset.name
      );
    } else if (deleteButton) {
      const confirmed = confirm(
        `Delete "${deleteButton.dataset.name}"? Grant Writers will no longer be able to download it. This cannot be undone.`
      );
      if (!confirmed) return;

      const response = await fetch(`${API_URL}/api/files/${encodeURIComponent(deleteButton.dataset.id)}`, {
        method: "DELETE",
        headers: authHeaders()
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to delete file.");
      }

      loadFiles();
    }
  } catch (error) {
    console.error("Boilerplate file error:", error);
    alert(error.message);
  }
});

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
      headers: authHeaders(), // no Content-Type: the browser sets it for FormData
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
  } catch (error) {
    console.error("Upload error:", error);
    alert(error.message);
  }
});

// ===== Submit a boilerplate document to ORSP =====
const submissionForm = document.getElementById("submission-form");

submissionForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const authToken = localStorage.getItem("authToken");

  if (!authToken) {
    alert("You must be logged in as a Grant Writer.");
    window.location.href = "login.html";
    return;
  }

  // Packs every input with a "name", including the file
  const formData = new FormData(submissionForm);

  try {
    const response = await fetch(`${API_URL}/api/submissions/upload`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${authToken}`
      },
      body: formData
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to submit.");
    }

    alert(data.message);
    submissionForm.reset();
  } catch (error) {
    console.error("Submission error:", error);
    alert(error.message);
  }
});

// ===== ORSP: list submissions from Grant Writers =====
const submissionList = document.getElementById("submission-list");

if (submissionList) {
  loadSubmissions();
}

async function loadSubmissions() {
  const authToken = localStorage.getItem("authToken");

  if (!authToken) {
    alert("You must be logged in as an ORSP Officer.");
    window.location.href = "login.html";
    return;
  }

  try {
    const response = await fetch(`${API_URL}/api/orsp/submissions`, {
      headers: { "Authorization": `Bearer ${authToken}` }
    });
    const submissions = await response.json();

    if (!response.ok) {
      throw new Error(submissions.error || "Unable to load submissions.");
    }

    submissionList.innerHTML = "";

    if (submissions.length === 0) {
      submissionList.innerHTML = '<tr><td colspan="5">No submissions yet.</td></tr>'; return;
    }
    submissions.forEach((submission) => {
      const row = document.createElement("tr");
      const date = submission.createdAt ? new Date(submission.createdAt).toLocaleDateString() : "—";
      const values = [
        submission.title,
        submission.submittedBy?.name || "Grant Writer",
        submission.fundingAgency || "—",
        date
      ];

      values.forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      const actionCell = document.createElement("td");
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Download";
      button.classList.add("download-btn", "download-submission");
      button.dataset.id = submission._id;
      button.dataset.name = submission.generatedFileName;
      actionCell.appendChild(button);
      row.appendChild(actionCell);

      submissionList.appendChild(row);
    });
  } catch (error) {
    console.error("Submission list error:", error);
    submissionList.innerHTML = '<tr><td colspan="5">Unable to load submissions.</td></tr>';
  }
}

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

// ===== Dashboard side menu navigation =====
document.getElementById("boilerplates-btn")?.addEventListener("click", () => {
  window.location.href = "boilerplatesgw.html";
});

document.getElementById("submission-box-btn")?.addEventListener("click", () => {
  const role = localStorage.getItem("selectedRole");
  window.location.href = role === "ORSP Officer" ? "dashboardORSP.html" : "submissiongw.html";
});

// ===== Fill out the NSF Facilities template and download it =====
document.getElementById("fill-template-btn")?.addEventListener("click", () => {
  window.location.href = "fill-template.html";
});

const fillTemplateForm = document.getElementById("fill-template-form");

fillTemplateForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const authToken = localStorage.getItem("authToken");
  if (!authToken) {
    alert("You must be logged in as a Grant Writer.");
    window.location.href = "login.html";
    return;
  }

  const answers = Object.fromEntries(new FormData(fillTemplateForm));

  try {
    const response = await fetch(`${API_URL}/api/documents/generate/nsf-facilities`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${authToken}` },
      body: JSON.stringify(answers)
    });

    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || "Unable to fill the template.");
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `NSF_Facilities_${(answers.piName || "Template").replace(/\s+/g, "_")}.docx`;
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error("Fill template error:", error);
    alert(error.message);
  }
});
