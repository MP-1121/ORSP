// ===== BRANDED PORTAL ALERT, FLASH TOAST & CONFIRMATION DIALOGS =====
function showPortalAlert(message, type = "info") {
  const lower = String(message).toLowerCase();
  if (type === "info") {
    if (
      lower.includes("unable") ||
      lower.includes("error") ||
      lower.includes("invalid") ||
      lower.includes("incorrect") ||
      lower.includes("do not match") ||
      lower.includes("must be logged in") ||
      lower.includes("please enter") ||
      lower.includes("please fill") ||
      lower.includes("please give") ||
      lower.includes("please write") ||
      lower.includes("please select") ||
      lower.includes("can't be edited")
    ) {
      type = "error";
    } else if (
      lower.includes("success") ||
      lower.includes("saved") ||
      lower.includes("accepted") ||
      lower.includes("updated") ||
      lower.includes("uploaded") ||
      lower.includes("ready") ||
      lower.includes("sent") ||
      lower.includes("resubmitted")
    ) {
      type = "success";
    }
  }

  const titles = {
    success: "Success",
    error: "Action Required",
    warning: "Notice",
    info: "TAMIU ORSP Portal"
  };

  let stack = document.getElementById("portal-toast-stack");
  if (!stack) {
    stack = document.createElement("div");
    stack.id = "portal-toast-stack";
    stack.className = "portal-toast-stack";
    document.body.appendChild(stack);
  }

  const toast = document.createElement("div");
  toast.className = `portal-toast portal-toast-${type}`;
  toast.setAttribute("role", "alert");
  toast.innerHTML = `
    <div class="portal-toast-content">
      <strong>${titles[type] || titles.info}</strong>
      <p></p>
    </div>
    <button type="button" class="portal-toast-close" aria-label="Dismiss">&times;</button>
  `;
  toast.querySelector("p").textContent = message;

  const dismiss = () => {
    toast.classList.add("portal-toast-out");
    setTimeout(() => toast.remove(), 200);
  };

  toast.querySelector(".portal-toast-close").addEventListener("click", dismiss);
  stack.appendChild(toast);

  setTimeout(dismiss, type === "error" ? 6500 : 4200);
}

function navigateWithToast(url, message, type = "info") {
  sessionStorage.setItem("portalFlashToast", JSON.stringify({ message, type }));
  window.location.href = url;
}

function displayPendingFlashToast() {
  const raw = sessionStorage.getItem("portalFlashToast");
  if (!raw) return;
  sessionStorage.removeItem("portalFlashToast");
  try {
    const { message, type } = JSON.parse(raw);
    if (message) showPortalAlert(message, type || "info");
  } catch {
    // ignore malformed flash data
  }
}

function navigateWithHelpAlert(url, options) {
  sessionStorage.setItem("orspPendingHelpAlert", JSON.stringify(options));
  window.location.href = url;
}

function displayPendingHelpAlert() {
  const raw = sessionStorage.getItem("orspPendingHelpAlert");
  if (!raw) return;
  sessionStorage.removeItem("orspPendingHelpAlert");
  try {
    const opts = JSON.parse(raw);
    if (opts && opts.message) {
      showHelpStyledAlert(opts);
    }
  } catch {
    // ignore malformed alert payload
  }
}

function onPageStartup() {
  displayPendingFlashToast();
  displayPendingHelpAlert();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", onPageStartup);
} else {
  onPageStartup();
}

function showPortalConfirm({ title = "Confirm Action", message, confirmText = "Confirm", danger = false, showCancel = true }) {
  return new Promise((resolve) => {
    document.getElementById("orsp-confirm-modal")?.remove();

    const overlay = document.createElement("div");
    overlay.id = "orsp-confirm-modal";
    overlay.className = "help-modal-backdrop";
    overlay.innerHTML = `
      <div class="help-modal-card confirm-modal-card" role="dialog" aria-modal="true">
        <div class="help-modal-header">
          <div>
            <span class="help-modal-eyebrow">TAMIU ORSP PORTAL</span>
            <h2>${title}</h2>
          </div>
          <button type="button" class="help-modal-close" aria-label="Close">&times;</button>
        </div>
        <div class="help-modal-body">
          <p class="confirm-modal-message"></p>
        </div>
        <div class="help-modal-footer confirm-modal-actions">
          ${showCancel ? '<button type="button" class="action-btn confirm-cancel-btn">Cancel</button>' : ""}
          <button type="button" class="action-btn primary confirm-ok-btn ${danger ? "danger-btn" : ""}">${confirmText}</button>
        </div>
      </div>
    `;
    overlay.querySelector(".confirm-modal-message").textContent = message;

    const cleanup = (result) => {
      document.removeEventListener("keydown", onEsc);
      overlay.remove();
      resolve(result);
    };

    const onEsc = (e) => {
      if (e.key === "Escape") cleanup(false);
    };

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) cleanup(false);
    });
    overlay.querySelector(".help-modal-close").addEventListener("click", () => cleanup(false));
    overlay.querySelector(".confirm-cancel-btn")?.addEventListener("click", () => cleanup(false));
    overlay.querySelector(".confirm-ok-btn").addEventListener("click", () => cleanup(true));
    document.addEventListener("keydown", onEsc);

    document.body.appendChild(overlay);
    overlay.querySelector(".confirm-ok-btn").focus();
  });
}

function showHelpStyledAlert({
  eyebrow = "TAMIU ORSP PORTAL",
  title = "Notice",
  message,
  buttonText = "OK",
  showCancel = false
}) {
  return new Promise((resolve) => {
    document.getElementById("orsp-help-alert-modal")?.remove();

    const overlay = document.createElement("div");
    overlay.id = "orsp-help-alert-modal";
    overlay.className = "help-modal-backdrop";

    overlay.innerHTML = `
      <div class="help-modal-card" role="dialog" aria-modal="true" aria-labelledby="help-alert-title">
        <div class="help-modal-header">
          <div>
            <span class="help-modal-eyebrow">${eyebrow}</span>
            <h2 id="help-alert-title">${title}</h2>
          </div>
          <button type="button" class="help-modal-close" aria-label="Close">&times;</button>
        </div>

        <div class="help-modal-body">
          <div class="help-guide-item">
            <p class="help-alert-message" style="white-space: pre-line;"></p>
          </div>
        </div>

        <div class="help-modal-footer confirm-modal-actions">
          ${showCancel ? '<button type="button" class="action-btn confirm-cancel-btn">Cancel</button>' : ""}
          <button type="button" class="action-btn primary help-alert-ok-btn">${buttonText}</button>
        </div>
      </div>
    `;

    overlay.querySelector(".help-alert-message").textContent = message;

    const closeWith = (result) => {
      document.removeEventListener("keydown", onEsc);
      overlay.remove();
      resolve(result);
    };

    const onEsc = (e) => {
      if (e.key === "Escape") closeWith(false);
    };

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeWith(false);
    });
    overlay.querySelector(".help-modal-close").addEventListener("click", () => closeWith(false));
    overlay.querySelector(".confirm-cancel-btn")?.addEventListener("click", () => closeWith(false));
    overlay.querySelector(".help-alert-ok-btn").addEventListener("click", () => closeWith(true));
    document.addEventListener("keydown", onEsc);

    document.body.appendChild(overlay);
    overlay.querySelector(".help-alert-ok-btn").focus();
  });
}

// ===== Page access check: runs FIRST, before any page code =====
// Logged out or expired login -> welcome page. Wrong role -> your own dashboard.
const currentPageName = window.location.pathname.split("/").pop() || "index.html";

const loginPages = [
  "dashboard.html", "dashboardgw.html", "dashboardORSP.html", "boilerplatesgw.html",
  "submissiongw.html", "profilegw.html", "settingsgw.html", "fill-template.html",
  "manage-account-requests.html"
];
const orspOnlyPages = ["dashboardORSP.html", "manage-account-requests.html"];
const grantWriterOnlyPages = ["dashboardgw.html", "submissiongw.html"];

function getUserRole() {
  return localStorage.getItem("userRole") || localStorage.getItem("selectedRole");
}

function homePage() {
  return getUserRole() === "ORSP Officer" ? "dashboardORSP.html" : "dashboardgw.html";
}

// Reads the expiry time stored inside the login token (the server still checks the signature)
function isTokenExpired(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return !payload.exp || payload.exp * 1000 <= Date.now();
  } catch (error) {
    return true;   // not a valid token
  }
}

const savedToken = localStorage.getItem("authToken");
let accessRedirect = null;

if (loginPages.includes(currentPageName) && (!savedToken || isTokenExpired(savedToken))) {
  localStorage.removeItem("authToken");
  localStorage.removeItem("currentUser");
  localStorage.removeItem("userRole");
  accessRedirect = "index.html";
} else if (orspOnlyPages.includes(currentPageName) && getUserRole() === "Grant Writer") {
  accessRedirect = homePage();
} else if (grantWriterOnlyPages.includes(currentPageName) && getUserRole() === "ORSP Officer") {
  accessRedirect = homePage();
}

if (accessRedirect) {
  window.location.replace(accessRedirect);
  // Stop the rest of script.js so no page code (loaders, popups) runs
  throw new Error(`Access check: redirecting to ${accessRedirect}`);
}

// Back button
// Every "Back" button without its own id goes to the previous page
document.querySelectorAll('.back-btn:not([id])').forEach((button) => {
  button.addEventListener('click', () => {
    window.history.back();
  });
});

// ===== UNIFIED TAMIU ORSP HEADER BANNER ACROSS ALL PAGES =====
(function applySharedOrspBanner() {
  const topNav = document.querySelector("header.top-nav");
  if (!topNav) return;

  topNav.classList.add("orsp-top-nav");

  // Keep existing static lockup on dashboardORSP.html / dashboardgw.html
  if (topNav.querySelector(".nav-brand-lockup")) return;

  const lockup = document.createElement("div");
  lockup.className = "nav-brand-lockup";
  lockup.innerHTML = `
    <div class="brand-emblem" aria-hidden="true">
      <img src="images/tamiu-logo.png" alt="Texas A&amp;M International University"
      class="brand-logo">
    </div>
    <div class="brand-text">
      <span class="brand-eyebrow">TEXAS A&amp;M INTERNATIONAL UNIVERSITY</span>
      <strong class="brand-title">Office of Research &amp; Sponsored Projects</strong>
    </div>
  `;

  const legacyMiddle = topNav.querySelector(".nav-middle");
  if (legacyMiddle) {
    legacyMiddle.replaceWith(lockup);
  } else {
    topNav.appendChild(lockup);
  }
})();

// ===== CONSISTENT BACK TO DASHBOARD LINK ON SUB-PAGES =====
(function applySubpageBackButton() {
  const SUBPAGE_TARGETS = {
    "fill-template.html": { href: "dashboardgw.html", label: "Back to Dashboard" },
    "submissiongw.html": { href: "dashboardgw.html", label: "Back to Dashboard" },
    "boilerplatesgw.html": { href: "dashboardgw.html", label: "Back to Dashboard" },
    "profilegw.html": { href: "dashboardgw.html", label: "Back to Dashboard" },
    "settingsgw.html": { href: "dashboardgw.html", label: "Back to Dashboard" },
    "manage-account-requests.html": { href: "dashboardORSP.html", label: "Back to ORSP Dashboard" }
  };

  const pageName = window.location.pathname.split("/").pop().toLowerCase();
  const target = SUBPAGE_TARGETS[pageName];
  if (!target) return;

  const container = document.querySelector("main") || document.querySelector(".dashboard-main");
  if (!container || container.querySelector(".subpage-back-bar")) return;

  // If the page already has a legacy hardcoded .back-btn at the top, remove it to prevent duplicates
  const legacyBack = container.querySelector(":scope > .back-btn, :scope > a.back-btn");
  if (legacyBack) legacyBack.remove();

  // Role-aware override for shared settings/profile pages if an ORSP officer visits them
  const storedUser = JSON.parse(localStorage.getItem("user") || sessionStorage.getItem("user") || "null");
  const isOrsp = storedUser && (storedUser.role === "ORSP" || storedUser.role === "ADMIN");
  const resolvedHref = isOrsp && (pageName === "settingsgw.html" || pageName === "profilegw.html")
    ? "dashboardORSP.html"
    : target.href;
  const resolvedLabel = resolvedHref === "dashboardORSP.html" ? "Back to ORSP Dashboard" : target.label;

  const bar = document.createElement("div");
  bar.className = "subpage-back-bar";
  bar.innerHTML = `
    <a href="${resolvedHref}" class="subpage-back-link">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <line x1="19" y1="12" x2="5" y2="12"></line>
        <polyline points="12 19 5 12 12 5"></polyline>
      </svg>
      <span>${resolvedLabel}</span>
    </a>
  `;

  container.insertBefore(bar, container.firstChild);
})();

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

  const firstName = document.getElementById("first-name").value.trim();
  const lastName = document.getElementById("last-name").value.trim();
  const name = `${firstName} ${lastName}`.trim();
  const email = document.getElementById("email").value.trim();
  const phone = document.getElementById("phone").value.trim();
  const department = document.getElementById("department")?.value.trim() || "";
  const college = document.getElementById("college")?.value || "";
  const role = document.getElementById("role").value;
  const password = document.getElementById("password").value;
  const confirmPassword = document.getElementById("confirm-password").value;

  if (password !== confirmPassword) {
    showPortalAlert("Passwords do not match.", "error");
    return;
  }

  if (password.length < 6) {
    showPortalAlert("Password must be at least 6 characters long.", "error");
    document.getElementById("password")?.focus();
    return;
  }

  const isOrsp = role === "ORSP Officer";

  if (!isOrsp && (!department || !college)) {
    showPortalAlert("Please enter your department and select your college.", "error");
    return;
  }

  const accountData = isOrsp
    ? { firstName, lastName, name, email, phone, password }
    : { firstName, lastName, name, email, phone, department, college, password };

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

    localStorage.setItem("pendingAccountName", name);
    localStorage.setItem("pendingAccountRole", role);
    localStorage.setItem("selectedRole", role);

    // The very first ORSP Officer is approved right away; everyone else waits
    if (data.status === "approved") {
      navigateWithToast("index.html", "Your account is ready. You can log in now.", "success");
      return;
    }

    window.location.href = "pending-approval.html";
  } catch (error) {
    console.error("Account creation error:", error);
    showPortalAlert(error.message, "error");
  }
});

// Create Account: toggle Department + College fields for Grant Writers only
const roleSelect = document.getElementById("role");
// Vanessa's design keeps each field in its own grid cell, so hide them one by one
const grantWriterFields = document.querySelectorAll("#department-field, #college-field");

function updateRoleFields() {
  const isOrsp = roleSelect.value === "ORSP Officer";
  grantWriterFields.forEach((field) => { field.hidden = isOrsp; });
  const deptInput = document.getElementById("department");
  const collegeSelect = document.getElementById("college");
  if (deptInput) deptInput.required = !isOrsp;
  if (collegeSelect) collegeSelect.required = !isOrsp;
}

if (roleSelect && grantWriterFields.length) {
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

// Display the user's name on the Pending Approval page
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
      navigateWithToast("index.html", "You must be logged in as an ORSP Officer.", "error");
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
    const officerNames = Object.fromEntries(
      officers.map((o) => [o._id, o.name || `${o.firstName || ""} ${o.lastName || ""}`.trim()])
    );

    allAccounts = [
      ...grantWriters.map((w) => ({
        ...w,
        name: w.name || `${w.firstName || ""} ${w.lastName || ""}`.trim(),
        accountType: "GrantWriter",
        roleLabel: "Grant Writer",
        extra: [w.department, w.college].filter(Boolean).join(" — ") || "—"
      })),
      ...officers.map((o) => ({
        ...o,
        name: o.name || `${o.firstName || ""} ${o.lastName || ""}`.trim(),
        status: o.status || "approved",
        accountType: "ORSP",
        roleLabel: "ORSP Officer",
        extra: "ORSP Office"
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
  if (!button) return;

  const isApprove = button.classList.contains("approve-account");
  const status = isApprove ? "approved" : "denied";

  const confirmed = await showPortalConfirm({
    title: isApprove ? "Approve Account Request" : "Deny Account Request",
    message: `${isApprove ? "Approve" : "Deny"} ${button.dataset.name}'s account? They will receive an automated email notification.`,
    confirmText: isApprove ? "Approve Account" : "Deny Account",
    danger: !isApprove
  });
  if (!confirmed) return;

  try {
    const response = await fetch(
      `http://localhost:3000/api/${button.dataset.type}/${button.dataset.id}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${localStorage.getItem("authToken")}`
        },
        body: JSON.stringify({ status })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Unable to update account status.");
    }

    showPortalAlert(`Account ${status} successfully.`, "success");
    loadPendingAccountRequests();
  } catch (error) {
    console.error("Account status update error:", error);
    showPortalAlert(error.message, "error");
  }
});

// Login Form (welcome page): the server figures out the role from the email
const loginForm = document.getElementById("login-form");

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;

  if (!email || !password) {
    showPortalAlert("Please enter your email and password.", "error");
    return;
  }

  try {
    const response = await fetch("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Unable to log in.");
    }

    // The server says "ORSPMember" / "GrantWriter"; the rest of the site uses these labels
    const roleLabel = data.user.role === "ORSPMember" ? "ORSP Officer" : "Grant Writer";

    localStorage.setItem("authToken", data.token);
    localStorage.setItem("currentUser", JSON.stringify(data.user));
    localStorage.setItem("userRole", roleLabel);
    localStorage.setItem("selectedRole", roleLabel);

    window.location.href = roleLabel === "ORSP Officer" ? "dashboardORSP.html" : "dashboardgw.html";
  } catch (error) {
    console.error("Login error:", error);
    showPortalAlert(error.message, "error");
  }
});

// Manage Account Requests Navigation
const manageAccountRequestsButton = document.getElementById("manage-account-requests-btn");

manageAccountRequestsButton?.addEventListener("click", () => {
  window.location.href = "manage-account-requests.html";
});

// ===== Boilerplate Files: list and download (grouped by category) =====
const API_URL = "http://localhost:3000";
const fileList = document.getElementById("file-list");
const FILE_CATEGORIES = [
  "Facilities",
  "Equipment",
  "Institutional & Demographics",
  "Personnel & Biosketches",
  "Compliance, Budgets & Plans",
  "Other Resources"
];

if (fileList) {
  loadFiles();
}

async function loadFiles() {
  try {
    const category = new URLSearchParams(window.location.search).get("category");
    const filesUrl = category ? `${API_URL}/api/files?category=${encodeURIComponent(category)}` : `${API_URL}/api/files`;
    const response = await fetch(filesUrl, { headers: authHeaders() });
    const files = await response.json();

    if (!response.ok) {
      throw new Error(files.error || "Unable to load files.");
    }

    fileList.innerHTML = "";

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
        link.addEventListener("click", async (event) => {
          event.preventDefault();   // stop the plain link (it has no login token)
          try {
            await downloadWithAuth(link.href, file.originalName);
            showPortalAlert(`"${file.originalName}" (${name}) downloaded.`, "success");
          } catch (error) {
            showPortalAlert(error.message, "error");
          }
        });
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
      description.textContent = TEMPLATE_DESCRIPTIONS[t.type] || t.description || "Boilerplate template.";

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

// ===== Grant Writer: Direct File Upload Dropzone (for large / multi-page .docx, .doc, .pdf) =====
const gwUploadSection = document.getElementById("direct-upload-section");
const gwDropzone = document.getElementById("gw-upload-dropzone");
const gwUploadFile = document.getElementById("gw-upload-file");
const gwDropzoneLabel = document.getElementById("gw-dropzone-label");
const gwDirectUploadBtn = document.getElementById("gw-direct-upload-btn");

if (gwUploadSection && getUserRole() === "ORSP Officer") {
  gwUploadSection.hidden = true;
}

if (gwDropzone && gwUploadFile && gwDropzoneLabel) {
  gwUploadFile.addEventListener("change", () => {
    if (gwUploadFile.files[0]) {
      gwDropzoneLabel.textContent = `Selected: ${gwUploadFile.files[0].name}`;
    }
  });
  ["dragenter", "dragover"].forEach((evt) =>
    gwDropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      gwDropzone.classList.add("drag-over");
    })
  );
  ["dragleave", "drop"].forEach((evt) =>
    gwDropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      gwDropzone.classList.remove("drag-over");
    })
  );
  gwDropzone.addEventListener("drop", (e) => {
    if (e.dataTransfer?.files?.length) {
      gwUploadFile.files = e.dataTransfer.files;
      gwDropzoneLabel.textContent = `Selected: ${e.dataTransfer.files[0].name}`;
    }
  });
}

gwDirectUploadBtn?.addEventListener("click", async () => {
  const file = gwUploadFile?.files?.[0];
  if (!file) {
    showPortalAlert("Please select or drop a .docx, .doc, or .pdf file first.", "error");
    return;
  }

  const project = document.getElementById("gw-upload-project")?.value.trim();
  if (!project) {
    showPortalAlert("Please enter a project name to group your submission.", "error");
    document.getElementById("gw-upload-project")?.focus();
    return;
  }

  const title = document.getElementById("gw-upload-title")?.value.trim();
  if (!title) {
    showPortalAlert("Please give your submission a title.", "error");
    document.getElementById("gw-upload-title")?.focus();
    return;
  }

  const origText = gwDirectUploadBtn.textContent;
  gwDirectUploadBtn.disabled = true;
  gwDirectUploadBtn.textContent = "Uploading...";

  try {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("project", project);
    formData.append("title", title);
    formData.append("fundingAgency", document.getElementById("gw-upload-agency")?.value.trim() || "");
    formData.append("sponsorDeadline", document.getElementById("gw-upload-deadline")?.value || "");
    formData.append("description", document.getElementById("gw-upload-notes")?.value.trim() || "");

    const response = await fetch(`${API_URL}/api/documents/upload-submission`, {
      method: "POST",
      headers: authHeaders(),
      body: formData
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to upload document.");

    gwUploadFile.value = "";
    gwDropzoneLabel.textContent = "Drag & drop your completed file here, or click to browse (.docx, .doc, .pdf)";
    ["gw-upload-project", "gw-upload-title", "gw-upload-agency", "gw-upload-deadline", "gw-upload-notes"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });

    showPortalAlert(`${data.message} You can follow its status in History.`, "success");
  } catch (error) {
    console.error("Direct upload error:", error);
    showPortalAlert(error.message, "error");
  } finally {
    gwDirectUploadBtn.disabled = false;
    gwDirectUploadBtn.textContent = origText;
  }
});

// ===== Upload a file (ORSP) =====
const uploadForm = document.getElementById("upload-form");
const orspFileList = document.getElementById("orsp-file-list");

uploadForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  // Milestone 5: "Publish as Fillable Form Template" is checked
  if (document.getElementById("publish-as-form")?.checked) {
    const btn = document.getElementById("upload-submit-btn");
    const text = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Detecting fields...";
    try {
      await uploadFillableTemplate();
      uploadForm.reset();
      const fileLabel = document.getElementById("dropzone-file-label");
      if (fileLabel) fileLabel.textContent = "Drag & drop a boilerplate file here, or click to browse";
    } catch (error) {
      console.error("Fillable template upload error:", error);
      showPortalAlert(error.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = text;
      // After a reset the box is unchecked again; update the button and file filter
      document.getElementById("publish-as-form").dispatchEvent(new Event("change"));
    }
    return;
  }

  const formData = new FormData();
  formData.append("file", document.getElementById("upload-file").files[0]);
  formData.append("category", document.getElementById("upload-category").value);
  formData.append("description", document.getElementById("upload-description").value.trim());

  try {
    const response = await fetch(`${API_URL}/api/files`, {
      method: "POST",
      headers: authHeaders(),
      body: formData
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Upload failed.");
    }

    showPortalAlert(`Uploaded: ${data.originalName}`, "success");
    uploadForm.reset();
    const fileLabel = document.getElementById("dropzone-file-label");
    if (fileLabel) fileLabel.textContent = "Drag & drop a boilerplate file here, or click to browse";

    if (fileList) loadFiles();
    if (orspFileList) loadOrspFiles();
  } catch (error) {
    console.error("Upload error:", error);
    showPortalAlert(error.message, "error");
  }
});

// ===================================================================
// ===== Milestone 5: publish an uploaded .docx as a fillable form =====
// ===================================================================
const publishAsForm = document.getElementById("publish-as-form");
const publishPanel = document.getElementById("template-publish-panel");
const detectedFieldsList = document.getElementById("detected-fields-list");
const customTemplateList = document.getElementById("custom-template-list");
let pendingTemplate = null; // the template waiting for label confirmation

const FIELD_TYPE_NAMES = { text: "Short text", textarea: "Long text", boolean: "Checkbox", table: "Table" };

publishAsForm?.addEventListener("change", () => {
  const fileInput = document.getElementById("upload-file");
  if (fileInput) fileInput.accept = publishAsForm.checked ? ".docx" : ".pdf,.doc,.docx";
  const btn = document.getElementById("upload-submit-btn");
  if (btn) btn.textContent = publishAsForm.checked ? " Upload & Detect Fields" : " Upload Template";
});

async function uploadFillableTemplate() {
  const file = document.getElementById("upload-file").files[0];
  if (!file) throw new Error("Choose a .docx file first.");
  if (!/\.docx$/i.test(file.name)) throw new Error("Fillable form templates must be Word .docx files.");

  const description = document.getElementById("upload-description").value.trim();
  const formData = new FormData();
  formData.append("file", file);
  formData.append("category", document.getElementById("upload-category").value);
  formData.append("description", description);
  formData.append("label", file.name.replace(/\.docx$/i, "").replace(/[_-]+/g, " ").trim());

  const response = await fetch(`${API_URL}/api/documents/templates/upload`, {
    method: "POST",
    headers: authHeaders(),
    body: formData
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Upload failed.");
  showPublishPanel(data.template);
  loadCustomTemplates();
}

function showPublishPanel(template) {
  if (!publishPanel) return;
  pendingTemplate = template;
  document.getElementById("publish-template-label").value = template.label;
  document.getElementById("publish-panel-summary").textContent =
    `Found ${template.detectedFields.length} field(s) in ${template.originalName || "the file"}. ` +
    "Rename any label so Grant Writers understand it, then publish.";

  detectedFieldsList.innerHTML = "";
  template.detectedFields.forEach((field) => {
    const row = document.createElement("tr");
    row.dataset.key = field.key;

    const tagCell = document.createElement("td");
    const code = document.createElement("code");
    code.textContent = field.fieldType === "table" ? `{#${field.key}}…{/${field.key}}` : field.fieldType === "boolean" ? `{#${field.key}}` : `{${field.key}}`;
    tagCell.appendChild(code);
    if (field.columns?.length) {
      const cols = document.createElement("small");
      cols.classList.add("detected-columns");
      cols.textContent = `Columns: ${field.columns.join(", ")}`;
      tagCell.append(document.createElement("br"), cols);
    }

    const typeCell = document.createElement("td");
    if (["text", "textarea"].includes(field.fieldType)) {
      const select = document.createElement("select");
      select.classList.add("detected-type");
      ["text", "textarea"].forEach((t) => {
        const option = document.createElement("option");
        option.value = t;
        option.textContent = FIELD_TYPE_NAMES[t];
        select.appendChild(option);
      });
      select.value = field.fieldType;
      typeCell.appendChild(select);
    } else {
      typeCell.textContent = FIELD_TYPE_NAMES[field.fieldType];
    }

    const labelCell = document.createElement("td");
    const input = document.createElement("input");
    input.type = "text";
    input.classList.add("detected-label");
    input.value = field.label || field.key;
    labelCell.appendChild(input);

    row.append(tagCell, typeCell, labelCell);
    detectedFieldsList.appendChild(row);
  });

  publishPanel.hidden = false;
  publishPanel.scrollIntoView({ behavior: "smooth" });
}

async function savePendingTemplate(isActive) {
  if (!pendingTemplate) return;
  const fields = [...detectedFieldsList.querySelectorAll("tr[data-key]")].map((row) => ({
    key: row.dataset.key,
    label: row.querySelector(".detected-label").value.trim(),
    fieldType: row.querySelector(".detected-type")?.value
  }));

  const response = await fetch(`${API_URL}/api/documents/templates/custom/${pendingTemplate._id}`, {
    method: "PATCH",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      label: document.getElementById("publish-template-label").value.trim(),
      isActive,
      fields
    })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Unable to save the template.");
  showPortalAlert(
    data.message + (isActive ? " Grant Writers can now find it under Boilerplate Templates and Fill Out Template." : ""),
    "success"
  );
  pendingTemplate = null;
  publishPanel.hidden = true;
  loadCustomTemplates();
}

document.getElementById("publish-template-btn")?.addEventListener("click", () =>
  savePendingTemplate(true).catch((e) => showPortalAlert(e.message, "error")));
document.getElementById("save-template-draft-btn")?.addEventListener("click", () =>
  savePendingTemplate(false).catch((e) => showPortalAlert(e.message, "error")));
document.getElementById("discard-template-btn")?.addEventListener("click", async () => {
  if (!pendingTemplate) return;
  const confirmed = await showPortalConfirm({
    title: "Discard Template",
    message: "Discard this uploaded template?",
    confirmText: "Discard",
    danger: true
  });
  if (!confirmed) return;
  try {
    await deleteCustomTemplate(pendingTemplate._id);
    pendingTemplate = null;
    publishPanel.hidden = true;
    showPortalAlert("Uploaded template discarded.", "info");
  } catch (e) {
    showPortalAlert(e.message, "error");
  }
});

async function deleteCustomTemplate(id) {
  const response = await fetch(`${API_URL}/api/documents/templates/custom/${id}`, {
    method: "DELETE",
    headers: authHeaders()
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Unable to delete.");
  loadCustomTemplates();
  return data;
}

async function loadCustomTemplates() {
  if (!customTemplateList) return;
  try {
    const response = await fetch(`${API_URL}/api/documents/templates/custom`, { headers: authHeaders() });
    const templates = await response.json();
    if (!response.ok) throw new Error(templates.error || "Unable to load fillable templates.");

    document.getElementById("custom-template-manager").hidden = templates.length === 0;
    customTemplateList.innerHTML = "";
    templates.forEach((t) => {
      const row = document.createElement("tr");
      [t.label, t.category || "—", `${t.detectedFields.length} field(s)`].forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      const stateCell = document.createElement("td");
      const state = document.createElement("span");
      state.classList.add("publish-state", t.isActive ? "is-live" : "is-hidden");
      state.textContent = t.isActive ? "Published" : "Not published";
      stateCell.appendChild(state);
      row.appendChild(stateCell);

      const actionCell = document.createElement("td");
      actionCell.classList.add("action-cell");

      const edit = document.createElement("button");
      edit.type = "button";
      edit.classList.add("download-btn");
      edit.textContent = "Edit Labels";
      edit.addEventListener("click", () => showPublishPanel(t));

      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.classList.add("download-btn", "secondary-btn");
      toggle.textContent = t.isActive ? "Unpublish" : "Publish";
      toggle.addEventListener("click", async () => {
        try {
          const res = await fetch(`${API_URL}/api/documents/templates/custom/${t._id}`, {
            method: "PATCH",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ isActive: !t.isActive })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Unable to update.");
          loadCustomTemplates();
          showPortalAlert(
            data.message || (!t.isActive ? "Template published." : "Template unpublished."),
            "success"
          );
        } catch (e) {
          showPortalAlert(e.message, "error");
        }
      });

      const remove = document.createElement("button");
      remove.type = "button";
      remove.classList.add("delete-btn");
      remove.textContent = "Delete";
      remove.addEventListener("click", async () => {
        const confirmed = await showPortalConfirm({
          title: "Delete Fillable Template",
          message: `Delete "${t.label}"? If Grant Writers already used it, it will only be unpublished.`,
          confirmText: "Delete",
          danger: true
        });
        if (!confirmed) return;
        try {
          const result = await deleteCustomTemplate(t._id);
          showPortalAlert(result.message, "success");
        } catch (e) {
          showPortalAlert(e.message, "error");
        }
      });

      actionCell.append(edit, toggle, remove);
      row.appendChild(actionCell);
      customTemplateList.appendChild(row);
    });
  } catch (error) {
    console.error("Custom template list error:", error);
  }
}

if (customTemplateList) loadCustomTemplates();

// ===== Submissions: shared labels =====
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

// Name of the template for tables (custom templates come with templateLabel from the server)
function templateNameOf(submission) {
  return submission.templateLabel || TEMPLATE_NAMES[submission.templateType] || submission.templateType || "—";
}

// ===== Inline PDF Preview Helper =====
let activePdfObjectUrl = null;

function revokeActivePdfPreview() {
  if (activePdfObjectUrl) {
    URL.revokeObjectURL(activePdfObjectUrl);
    activePdfObjectUrl = null;
  }
}

async function renderPdfInPreview(pdfPath, previewEl) {
  revokeActivePdfPreview();
  const fullUrl = pdfPath.startsWith("http") ? pdfPath : `${API_URL}${pdfPath}`;
  const response = await fetch(fullUrl, { headers: authHeaders() });
  if (!response.ok) throw new Error("Unable to load PDF preview.");

  const blob = await response.blob();
  activePdfObjectUrl = URL.createObjectURL(blob);

  const iframe = document.createElement("iframe");
  iframe.src = `${activePdfObjectUrl}#toolbar=0&navpanes=0&view=Fit`;
  iframe.title = "PDF Document Preview";
  iframe.style.width = "100%";
  iframe.style.height = "1000px";
  iframe.style.border = "1px solid #d1d5db";
  iframe.style.borderRadius = "8px";
  iframe.style.background = "#ffffff";

  previewEl.innerHTML = "";
  previewEl.appendChild(iframe);
}

// ===================================================================
// ===== Milestone 6: sponsor deadlines =====
// ===================================================================
const DUE_SOON_MS = 3 * 24 * 60 * 60 * 1000; // 72 hours
const OPEN_STATUSES = ["SUBMITTED_TO_ORSP", "UNDER_REVIEW", "REVISION_REQUESTED", "DRAFT"];

// level: "none" | "overdue" | "soon" | "upcoming" | "closed"
function toStartOfDay(value) {
  const d = new Date(value);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function deadlineInfo(deadline, status) {
  if (!deadline) return { level: "none", text: "—" };
  const date = new Date(deadline);
  if (Number.isNaN(date.getTime())) return { level: "none", text: "—" };

  const text = date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  if (!OPEN_STATUSES.includes(status)) return { level: "closed", text };

  const startOfToday = toStartOfDay(new Date());
  const startOfDue = toStartOfDay(date);
  const diffDays = Math.round((startOfDue.getTime() - startOfToday.getTime()) / (24 * 60 * 60 * 1000));

  if (diffDays < 0) {
    return { level: "overdue", text: `Overdue · ${text}` };
  }
  if (diffDays === 0) {
    return { level: "soon", text: "Due Soon · Today" };
  }
  if (diffDays === 1) {
    return { level: "soon", text: "Due Soon · Tomorrow" };
  }
  if (diffDays <= 3) {
    return { level: "soon", text: `Due Soon · ${diffDays} days` };
  }
  return { level: "upcoming", text };
}

function deadlinePill(deadline, status) {
  const info = deadlineInfo(deadline, status);
  const pill = document.createElement("span");
  pill.classList.add("deadline-pill", `deadline-${info.level}`);
  pill.textContent = info.text;
  if (deadline) pill.title = `Sponsor deadline: ${new Date(deadline).toLocaleString("en-US")}`;
  return pill;
}

function deadlineCounts(submissions = []) {
  let overdue = 0;
  let soon = 0;
  submissions.forEach((s) => {
    const level = deadlineInfo(s.sponsorDeadline, s.status).level;
    if (level === "overdue") overdue++;
    if (level === "soon") soon++;
  });
  return { overdue, soon };
}

// Date -> "2026-12-15" for <input type="date">
function toDateInputValue(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Fill the project dropdown and wire the "Download Project Package (.zip)" button
function setupProjectExport(prefix, submissions = []) {
  const select = document.getElementById(`${prefix}-export-project`);
  const button = document.getElementById(`${prefix}-export-btn`);
  const approved = document.getElementById(`${prefix}-export-approved`);
  if (!select || !button) return;

  const previous = select.value;
  const projects = [...new Set(submissions.map((s) => s.project || "General"))].sort();
  select.innerHTML = '<option value="">Choose a project</option>';
  projects.forEach((p) => {
    const count = submissions.filter((s) => (s.project || "General") === p).length;
    const option = document.createElement("option");
    option.value = p;
    option.textContent = `${p} (${count})`;
    select.appendChild(option);
  });
  if (projects.includes(previous)) select.value = previous;

  if (button.dataset.ready) return;
  button.dataset.ready = "1";
  button.addEventListener("click", async () => {
    if (!select.value) {
      showPortalAlert("Choose a project to download.", "error");
      select.focus();
      return;
    }
    const text = button.textContent;
    button.disabled = true;
    button.textContent = "Preparing .zip...";
    try {
      const query = new URLSearchParams({ project: select.value, approvedOnly: approved?.checked ? "true" : "false" });
      await downloadWithAuth(`${API_URL}/api/documents/export-project-zip?${query}`, `${select.value}_Package.zip`);
      showPortalAlert(`"${select.value}_Package.zip" downloaded.`, "success");
    } catch (error) {
      console.error("Project export error:", error);
      showPortalAlert(error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = text;
    }
  });
}

// ===================================================================
// ===== Milestone 4: Revision History & Audit Trail =====
// ===================================================================
const REVISION_ACTIONS = {
  CREATED: "Submitted to ORSP",
  DRAFT_SAVED: "Draft saved",
  RESUBMITTED: "Resubmitted",
  ORSP_EDIT: "ORSP edited fields",
  STATUS_CHANGE: "Status changed",
  RESTORED: "Version restored"
};

// Show the current version of a submission in a preview box
async function loadCurrentPreview(submissionId, previewEl, legendEl) {
  previewEl.innerHTML = "<p>Loading preview...</p>";
  const response = await fetch(`${API_URL}/api/documents/review-preview/${submissionId}`, { headers: authHeaders() });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Unable to load preview.");
  if (data.html) {
    revokeActivePdfPreview();
    previewEl.innerHTML = data.html;
    if (legendEl) legendEl.hidden = !data.highlighted;
  } else if (data.pdfUrl) {
    if (legendEl) legendEl.hidden = true;
    await renderPdfInPreview(data.pdfUrl, previewEl);
  } else {
    revokeActivePdfPreview();
    previewEl.innerHTML = `<p class="empty-note">${data.message}</p>`;
    if (legendEl) legendEl.hidden = true;
  }
}

/**
- Draw the timeline inside a review panel.
- options: { submissionId, prefix ("review" | "gw-review"), previewEl, legendEl, onRestored }
 */
async function loadRevisionHistory({ submissionId, prefix, previewEl, legendEl, onRestored }) {
  const listEl = document.getElementById(`${prefix}-history-list`);
  const countEl = document.getElementById(`${prefix}-history-count`);
  if (!listEl) return;
  listEl.innerHTML = "<p>Loading history...</p>";
  if (countEl) countEl.textContent = "";

  try {
    const response = await fetch(`${API_URL}/api/documents/${submissionId}/revisions`, { headers: authHeaders() });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load history.");

    const revisions = data.revisions || [];
    if (countEl) countEl.textContent = `(${revisions.length} version${revisions.length === 1 ? "" : "s"})`;
    listEl.innerHTML = "";

    // Newest on top
    [...revisions].reverse().forEach((rev) => {
      const isCurrent = rev.version === data.currentVersion;
      const item = document.createElement("div");
      item.classList.add("revision-item", rev.role === "ORSPMember" ? "rev-orsp" : "rev-writer");
      if (isCurrent) item.classList.add("rev-current");

      const head = document.createElement("div");
      head.classList.add("revision-head");

      const version = document.createElement("span");
      version.classList.add("revision-version");
      version.textContent = `v${rev.version}`;

      const role = document.createElement("span");
      role.classList.add("role-badge", rev.role === "ORSPMember" ? "role-orsp" : "role-writer");
      role.textContent = rev.role === "ORSPMember" ? "ORSP Officer" : "Grant Writer";

      const action = document.createElement("strong");
      action.textContent = REVISION_ACTIONS[rev.action] || rev.action;

      const time = document.createElement("time");
      time.classList.add("revision-time");
      time.dateTime = rev.createdAt;
      time.textContent = new Date(rev.createdAt).toLocaleString("en-US", {
        month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit"
      });

      head.append(version, role, action, time);
      if (isCurrent) {
        const tag = document.createElement("span");
        tag.classList.add("revision-current-tag");
        tag.textContent = "Current";
        head.appendChild(tag);
      }
      item.appendChild(head);

      const by = document.createElement("p");
      by.classList.add("revision-detail");
      by.textContent = `By ${rev.editedByName || (rev.role === "ORSPMember" ? "an ORSP Officer" : "the Grant Writer")}` +
        (rev.status ? ` • Status: ${STATUS_LABELS[rev.status] || rev.status}` : "");
      item.appendChild(by);

      if (rev.changedFields && rev.changedFields.length > 0) {
        const fields = document.createElement("div");
        fields.classList.add("revision-fields");
        fields.append("Changed: ");
        rev.changedFields.forEach((key) => {
          const chip = document.createElement("span");
          chip.classList.add("field-chip");
          chip.textContent = toLabel(key);
          fields.appendChild(chip);
        });
        item.appendChild(fields);
      }

      if (rev.note) {
        const note = document.createElement("p");
        note.classList.add("revision-detail", "revision-note");
        note.textContent = rev.note;
        item.appendChild(note);
      }

      const actions = document.createElement("div");
      actions.classList.add("revision-actions");

      const view = document.createElement("button");
      view.type = "button";
      view.classList.add("download-btn", "secondary-btn");
      view.textContent = "View Snapshot";
      view.addEventListener("click", () => showRevisionSnapshot(submissionId, rev.version, previewEl, legendEl));
      actions.appendChild(view);

      if (data.canRestore && !isCurrent) {
        const restore = document.createElement("button");
        restore.type = "button";
        restore.classList.add("download-btn", "restore-btn");
        restore.textContent = "Restore Version";
        restore.addEventListener("click", async () => {
          const confirmed = await showPortalConfirm({
            title: "Restore Version",
            message: `Restore version ${rev.version}? The Word document will be regenerated with those answers. A new version is added, so nothing is lost.`,
            confirmText: "Restore Version"
          });
          if (!confirmed) return;
          restore.disabled = true;
          restore.textContent = "Restoring...";
          try {
            const res = await fetch(`${API_URL}/api/documents/${submissionId}/restore/${rev.version}`, {
              method: "POST",
              headers: authHeaders()
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error || "Unable to restore.");
            await loadCurrentPreview(submissionId, previewEl, legendEl);
            await loadRevisionHistory({ submissionId, prefix, previewEl, legendEl, onRestored });
            if (onRestored) onRestored();
            showPortalAlert(result.message, "success");
          } catch (error) {
            showPortalAlert(error.message, "error");
            restore.disabled = false;
            restore.textContent = "Restore Version";
          }
        });
        actions.appendChild(restore);
      }

      item.appendChild(actions);
      listEl.appendChild(item);
    });
  } catch (error) {
    console.error("Revision history error:", error);
    listEl.innerHTML = `<p class="empty-note">Unable to load history (${error.message}).</p>`;
  }
}

// Show an older version in the preview box, with a way back to the current one
async function showRevisionSnapshot(submissionId, version, previewEl, legendEl) {
  revokeActivePdfPreview();
  previewEl.innerHTML = "<p>Loading snapshot...</p>";
  previewEl.scrollIntoView({ behavior: "smooth", block: "start" });
  try {
    const response = await fetch(`${API_URL}/api/documents/${submissionId}/revisions/${version}/preview`, {
      headers: authHeaders()
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load snapshot.");

    const banner = document.createElement("div");
    banner.classList.add("snapshot-banner");
    banner.append(`Viewing version ${version} (read-only snapshot). `);
    const back = document.createElement("button");
    back.type = "button";
    back.classList.add("download-btn");
    back.textContent = "Back to current version";
    back.addEventListener("click", () => {
      loadCurrentPreview(submissionId, previewEl, legendEl).catch((e) => {
        previewEl.innerHTML = `<p class="empty-note">${e.message}</p>`;
      });
    });
    banner.appendChild(back);

    previewEl.innerHTML = data.html || `<p class="empty-note">${data.message}</p>`;
    previewEl.prepend(banner);
    if (legendEl) legendEl.hidden = true;
  } catch (error) {
    previewEl.innerHTML = `<p class="empty-note">Unable to load snapshot (${error.message}).</p>`;
  }
}

// Downloads a protected file: fetch it with the login token, then save it
async function downloadWithAuth(url, filename) {
  const response = await fetch(url, { headers: authHeaders() });

  if (!response.ok) {
    let message = "Unable to download file.";
    try {
      message = (await response.json()).error || message;
    } catch (error) {
      // the error reply wasn't JSON; keep the default message
    }
    throw new Error(message);
  }

  const blob = await response.blob();            // the file itself
  const objectUrl = URL.createObjectURL(blob);   // a temporary address for it
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;                      // save with the original name
  link.click();
  URL.revokeObjectURL(objectUrl);                // free the temporary address
}

// ===== ORSP: manage uploaded templates (download / delete) =====
if (orspFileList) {
  loadOrspFiles();
}

async function loadOrspFiles() {
  try {
    const response = await fetch(`${API_URL}/api/files`, { headers: authHeaders() });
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
      download.addEventListener("click", (event) => {
        event.preventDefault();   // stop the plain link (it has no login token)
        downloadWithAuth(download.href, file.originalName).catch((error) => showPortalAlert(error.message, "error"));
      });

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

  const confirmed = await showPortalConfirm({
    title: "Delete Boilerplate Template",
    message: `Delete "${button.dataset.name}"? Grant Writers will no longer see it.`,
    confirmText: "Delete File",
    danger: true
  });
  if (!confirmed) return;

  try {
    const response = await fetch(`${API_URL}/api/files/${button.dataset.id}`, { method: "DELETE", headers: authHeaders() });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to delete file.");
    }

    showPortalAlert(`Deleted "${button.dataset.name}".`, "success");
    loadOrspFiles();
  } catch (error) {
    console.error("Delete file error:", error);
    showPortalAlert(error.message, "error");
  }
});

// ===== ORSP: list submissions from Grant Writers (grouped by project + searchable + filterable) =====
const submissionList = document.getElementById("submission-list");

if (submissionList) {
  loadSubmissions();

  // Drag & Drop File Zone for ORSP Dashboard
  const dropzone = document.getElementById("upload-dropzone");
  const fileInput = document.getElementById("upload-file");
  const fileLabel = document.getElementById("dropzone-file-label");
  if (dropzone && fileInput && fileLabel) {
    fileInput.addEventListener("change", () => {
      if (fileInput.files[0]) {
        fileLabel.textContent = `Selected: ${fileInput.files[0].name}`;
      }
    });
    ["dragenter", "dragover"].forEach((evt) =>
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.add("drag-over");
      })
    );
    ["dragleave", "drop"].forEach((evt) =>
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove("drag-over");
      })
    );
    dropzone.addEventListener("drop", (e) => {
      if (e.dataTransfer?.files?.length) {
        fileInput.files = e.dataTransfer.files;
        fileLabel.textContent = `Selected: ${e.dataTransfer.files[0].name}`;
      }
    });
  }
}

function renderOrspKpis(submissions = []) {
  const pendingEl = document.getElementById("kpi-pending");
  if (!pendingEl) return;

  const active = submissions.filter((s) => s.status !== "DRAFT");
  const pendingCount = active.filter((s) =>
    ["SUBMITTED_TO_ORSP", "UNDER_REVIEW"].includes(s.status)
  ).length;
  pendingEl.textContent = pendingCount;

  // Avg turnaround (hours/days) for reviewed items
  const reviewed = active.filter((s) => s.reviewedAt && s.createdAt);
  if (reviewed.length > 0) {
    const avgMs =
      reviewed.reduce((sum, s) => sum + (new Date(s.reviewedAt) - new Date(s.createdAt)), 0) /
      reviewed.length;
    const avgHrs = avgMs / (1000 * 60 * 60);
    document.getElementById("kpi-turnaround").textContent =
      avgHrs < 24 ? `${avgHrs.toFixed(1)} hrs` : `${(avgHrs / 24).toFixed(1)} days`;
  } else {
    document.getElementById("kpi-turnaround").textContent = "N/A";
  }

  // Top Department & Most Used Template
  const countTop = (arr) => {
    const counts = {};
    arr.forEach((v) => {
      if (v) counts[v] = (counts[v] || 0) + 1;
    });
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    return sorted[0] ? `${sorted[0][0]} (${sorted[0][1]})` : "N/A";
  };

  document.getElementById("kpi-department").textContent = countTop(
    active.map((s) => s.submittedBy?.department)
  );
  document.getElementById("kpi-template").textContent = countTop(
    active.map((s) => templateNameOf(s))
  );

  // Milestone 6: sponsor deadlines
  const { overdue, soon } = deadlineCounts(active);
  const overdueEl = document.getElementById("kpi-overdue");
  if (overdueEl) {
    overdueEl.textContent = `${overdue} overdue`;
    overdueEl.classList.toggle("kpi-alert", overdue > 0);
  }
  const soonEl = document.getElementById("kpi-due-soon");
  if (soonEl) soonEl.textContent = `Due within 72 hrs: ${soon}`;

  // Update Hero Date & Summary + Pipeline Progress Bar
  const dateEl = document.getElementById("orsp-today-date");
  if (dateEl) {
    dateEl.textContent = new Date().toLocaleDateString("en-US", {
      weekday: "long",
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }
  const summaryEl = document.getElementById("orsp-hero-summary");
  if (summaryEl) {
    const { overdue: late, soon: dueSoon } = deadlineCounts(active);
    const deadlineNote = late + dueSoon > 0
      ? ` ${late > 0 ? `${late} overdue` : ""}${late > 0 && dueSoon > 0 ? " and " : ""}${dueSoon > 0 ? `${dueSoon} due within 72 hrs` : ""} — shown first in the table.`
      : "";
    summaryEl.textContent =
      (pendingCount > 0
        ? `You have ${pendingCount} grant boilerplate submission${pendingCount === 1 ? "" : "s"} awaiting review.`
        : "All caught up! No pending grant boilerplate submissions right now.") + deadlineNote;
  }

  const approvedCnt = active.filter((s) => s.status === "APPROVED").length;
  const revisionCnt = active.filter((s) => s.status === "REVISION_REQUESTED").length;
  const totalActive = active.length || 1;

  const setBar = (id, count) => {
    const el = document.getElementById(id);
    if (el) el.style.width = `${Math.round((count / totalActive) * 100)}%`;
  };
  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setText("pipe-approved-cnt", approvedCnt);
  setText("pipe-pending-cnt", pendingCount);
  setText("pipe-revision-cnt", revisionCnt);
  setBar("pipe-bar-approved", approvedCnt);
  setBar("pipe-bar-pending", pendingCount);
  setBar("pipe-bar-revision", revisionCnt);
}

async function loadSubmissions() {
  if (!localStorage.getItem("authToken")) {
    navigateWithToast("index.html", "You must be logged in as an ORSP Officer.", "error");
    return;
  }

  try {
    const response = await fetch(`${API_URL}/api/documents/orsp/all`, { headers: authHeaders() });
    const submissions = await response.json();

    if (!response.ok) {
      throw new Error(submissions.error || "Unable to load submissions.");
    }

    renderOrspKpis(submissions);
    setupProjectExport("orsp", submissions);

    submissionList.innerHTML = "";

    if (submissions.length === 0) {
      submissionList.innerHTML = '<tr><td colspan="8">No submissions yet.</td></tr>';
      return;
    }

    // The server already sorted them: closest sponsor deadline first, then by project

    submissions.forEach((submission) => {
      const row = document.createElement("tr");
      const date = submission.updatedAt ? new Date(submission.updatedAt).toLocaleDateString() : "—";
      const templateName = templateNameOf(submission);
      const writerName = submission.submittedBy?.name ||
        `${submission.submittedBy?.firstName || ""} ${submission.submittedBy?.lastName || ""}`.trim() ||
        "Grant Writer";
      const projectName = submission.project || "General";

      row.dataset.writer = writerName.toLowerCase();
      row.dataset.status = submission.status || "SUBMITTED_TO_ORSP";

      [projectName, submission.title, writerName, templateName, date].forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      const deadlineCell = document.createElement("td");
      deadlineCell.appendChild(deadlinePill(submission.sponsorDeadline, submission.status));
      row.appendChild(deadlineCell);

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
      review.dataset.title = `${projectName} — ${submission.title}`;
      review.dataset.writer = writerName;
      review.dataset.template = templateName;
      review.dataset.status = submission.status || "SUBMITTED_TO_ORSP";
      review.dataset.notes = submission.orspNotes || "";
      review.dataset.agency = submission.fundingAgency || "";
      review.dataset.description = submission.description || "";
      review.dataset.file = submission.generatedFileName || "";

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

    filterOrspSubmissions();
  } catch (error) {
    console.error("Submission list error:", error);
    submissionList.innerHTML = `<tr><td colspan="8">${error.message || "Unable to load submissions."}</td></tr>`;
  }
}

// Search ORSP submissions by Grant Writer, project, title, or template + status filter pills
const orspSubmissionSearch = document.getElementById("orsp-submission-search");
const orspStatusPills = document.querySelectorAll("#orsp-status-pills .filter-pill");
let activeOrspFilter = "ALL";

function matchesPrefixQuery(fields, query) {
  if (!query) return true;
  const tokens = query.split(/\s+/).filter(Boolean);
  const words = fields
    .join(" ")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  return tokens.every((token) => words.some((word) => word.startsWith(token)));
}

function filterOrspSubmissions() {
  if (!submissionList) return;
  const query = (orspSubmissionSearch?.value || "").trim().toLowerCase();
  const rows = submissionList.querySelectorAll("tr");
  let visibleCount = 0;

  rows.forEach((row) => {
    const cells = row.querySelectorAll("td");
    if (cells.length < 6) return;

    // Cells 0..3 are Project, Title, Submitted By, and Template
    const fields = [0, 1, 2, 3].map((i) => cells[i]?.textContent || "");
    const statusCode = (row.dataset.status || "").toUpperCase();

    const matchesSearch = matchesPrefixQuery(fields, query);
    let matchesStatus = true;

    if (activeOrspFilter === "PENDING") {
      matchesStatus = ["SUBMITTED_TO_ORSP", "UNDER_REVIEW"].includes(statusCode);
    } else if (activeOrspFilter === "APPROVED") {
      matchesStatus = statusCode === "APPROVED";
    } else if (activeOrspFilter === "REVISION_REQUESTED") {
      matchesStatus = statusCode === "REVISION_REQUESTED";
    }

    const show = matchesSearch && matchesStatus;
    row.hidden = !show;
    if (show) visibleCount++;
  });

  const noResults = document.getElementById("orsp-no-results");
  if (noResults) noResults.hidden = visibleCount > 0 || rows.length === 0;
}

if (orspSubmissionSearch) {
  orspSubmissionSearch.addEventListener("input", filterOrspSubmissions);
  orspSubmissionSearch.addEventListener("search", filterOrspSubmissions);
}

orspStatusPills.forEach((pill) => {
  pill.addEventListener("click", () => {
    orspStatusPills.forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    activeOrspFilter = pill.dataset.filter || "ALL";
    filterOrspSubmissions();
  });
});

// ===== ORSP: review panel (preview with highlights + PDF + Accept / Reject) =====
const reviewPanel = document.getElementById("review-panel");
let reviewingId = null;

// ----- Word layout view in the review panel (same idea as Victor's on Fill Out Template) -----
const reviewHighlightedBtn = document.getElementById("review-view-highlighted-btn");
const reviewWordBtn = document.getElementById("review-view-word-btn");
const reviewWordBox = document.getElementById("review-word-preview");
const reviewWordStatus = document.getElementById("review-word-status");
let reviewingFileName = "";

// Back to the highlighted preview (also used when opening another submission)
function showReviewHighlightedView() {
  if (!reviewWordBox) return;
  document.getElementById("review-preview").hidden = false;
  reviewWordBox.hidden = true;
  reviewWordStatus.hidden = true;
  reviewHighlightedBtn?.classList.add("primary");
  reviewWordBtn?.classList.remove("primary");
}

// Download the submission's real Word file and draw it like Word would
async function showReviewWordView() {
  if (!reviewingId || !reviewWordBox) return;
  const targetId = reviewingId;

  document.getElementById("review-preview").hidden = true;
  reviewWordBox.hidden = false;
  reviewWordBox.innerHTML = "";
  reviewWordBtn.classList.add("primary");
  reviewHighlightedBtn.classList.remove("primary");
  reviewWordStatus.hidden = false;

  if (reviewingFileName && !/\.docx$/i.test(reviewingFileName)) {
    reviewWordStatus.textContent = "Word layout is only available for Word (.docx) files. Use Download to open this file.";
    return;
  }
  if (typeof renderWordLayout !== "function") {
    reviewWordStatus.textContent = "The Word layout viewer didn't load. Refresh the page with Cmd + Shift + R.";
    return;
  }

  reviewWordStatus.textContent = "Loading Word layout...";
  try {
    const response = await fetch(`${API_URL}/api/orsp/submissions/${targetId}/download`, { headers: authHeaders() });
    if (!response.ok) {
      let message = "Could not load the Word file.";
      try { message = (await response.json()).error || message; } catch { /* not JSON */ }
      throw new Error(message);
    }
    const wordFile = await response.blob();
    if (targetId !== reviewingId) return;   // the officer opened another submission meanwhile
    await renderWordLayout(wordFile, reviewWordBox);
    reviewWordStatus.hidden = true;
  } catch (error) {
    console.error("Review Word layout error:", error);
    if (targetId === reviewingId) reviewWordStatus.textContent = error.message;
  }
}

reviewHighlightedBtn?.addEventListener("click", showReviewHighlightedView);
reviewWordBtn?.addEventListener("click", showReviewWordView);

function resetOrspInlineEditor() {
  if (orspInlineEditor) orspInlineEditor.hidden = true;
  if (orspInlineFields) orspInlineFields.innerHTML = "";
}

submissionList?.addEventListener("click", async (event) => {
  const button = event.target.closest(".review-submission");
  if (!button || !reviewPanel) return;

  revokeActivePdfPreview();
  reviewingId = button.dataset.id;
  reviewingFileName = button.dataset.file || "";
  resetOrspInlineEditor();
  showReviewHighlightedView();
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

  // Opening a new submission moves it to "In Review" BEFORE reading the .docx preview
  if (button.dataset.status === "SUBMITTED_TO_ORSP") {
    try {
      await updateSubmission(reviewingId, { status: "UNDER_REVIEW" });
      loadSubmissions();
    } catch (err) {
      console.error("Status update error:", err);
    }
  }

  const targetId = reviewingId;
  try {
    const response = await fetch(`${API_URL}/api/documents/review-preview/${targetId}`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(8000)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load the preview.");
    if (targetId !== reviewingId) return;

    if (data.html) {
      previewArea.innerHTML = data.html;
      legend.hidden = !data.highlighted;
    } else if (data.pdfUrl) {
      legend.hidden = true;
      await renderPdfInPreview(data.pdfUrl, previewArea);
    } else {
      previewArea.innerHTML = `<p class="empty-note">${data.message}</p>`;
      legend.hidden = true;
    }
  } catch (error) {
    console.error("Review preview error:", error);
    if (targetId !== reviewingId) return;
    previewArea.innerHTML = `<p class="empty-note">Unable to load preview (${error.message}).</p>`;
    legend.hidden = true;
  }

  if (targetId === reviewingId) loadOrspHistory();
});

// Milestone 4: timeline in the ORSP review panel (ORSP can restore old versions)
function loadOrspHistory() {
  if (!reviewingId) return;
  loadRevisionHistory({
    submissionId: reviewingId,
    prefix: "review",
    previewEl: document.getElementById("review-preview"),
    legendEl: document.getElementById("review-legend"),
    onRestored: () => {
      showReviewHighlightedView();
      resetOrspInlineEditor();
      loadSubmissions();
    }
  });
}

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
    showPortalAlert("Please write feedback so the Grant Writer knows what to fix.", "error");
    document.getElementById("review-feedback").focus();
    return;
  }

  try {
    await updateSubmission(reviewingId, { status, orspNotes });
    showPortalAlert(
      status === "APPROVED"
        ? "Submission accepted. The Grant Writer has been notified."
        : "Revisions requested. The Grant Writer will see your feedback and can resubmit.",
      status === "APPROVED" ? "success" : "warning"
    );
    revokeActivePdfPreview();
    resetOrspInlineEditor();
    reviewPanel.hidden = true;
    loadSubmissions();
  } catch (error) {
    console.error("Save review error:", error);
    showPortalAlert(error.message, "error");
  }
}

document.getElementById("accept-submission-btn")?.addEventListener("click", () => saveReview("APPROVED"));
document.getElementById("reject-submission-btn")?.addEventListener("click", () => saveReview("REVISION_REQUESTED"));
document.getElementById("close-review-btn")?.addEventListener("click", () => {
  revokeActivePdfPreview();
  resetOrspInlineEditor();
  reviewPanel.hidden = true;
});

// ===== ORSP Inline Field Editing =====
const toggleOrspEditBtn = document.getElementById("toggle-orsp-edit-btn");
const orspInlineEditor = document.getElementById("orsp-inline-editor");
const orspInlineFields = document.getElementById("orsp-inline-fields");

toggleOrspEditBtn?.addEventListener("click", async () => {
  if (!reviewingId || !orspInlineEditor) return;
  if (!orspInlineEditor.hidden) {
    resetOrspInlineEditor();
    return;
  }

  const currentId = reviewingId;
  orspInlineFields.innerHTML = "";

  try {
    const res = await fetch(`${API_URL}/api/documents/submission/${currentId}`, {
      headers: authHeaders()
    });
    const sub = await res.json();
    if (!res.ok) throw new Error(sub.error || "Unable to load submission fields.");
    if (currentId !== reviewingId) return;

    const formData = sub.formData || {};
    const keys = Object.keys(formData).filter((k) => typeof formData[k] !== "object");

    if (keys.length === 0) {
      showPortalAlert("This submission has no editable structured template fields.", "warning");
      return;
    }

    keys.forEach((key) => {
      const val = String(formData[key] ?? "");
      const wrap = document.createElement("div");
      wrap.className = val.length > 90 ? "field wide" : "field";

      const label = document.createElement("label");
      label.textContent = key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

      const input = val.length > 90 ? document.createElement("textarea") : document.createElement("input");
      if (input.tagName === "TEXTAREA") input.rows = 3;
      else input.type = "text";
      input.dataset.fieldKey = key;
      input.value = val;

      wrap.append(label, input);
      orspInlineFields.appendChild(wrap);
    });

    orspInlineEditor.hidden = false;
  } catch (err) {
    showPortalAlert(err.message, "error");
  }
});

document.getElementById("cancel-orsp-edit-btn")?.addEventListener("click", () => {
  resetOrspInlineEditor();
});

document.getElementById("save-orsp-edits-btn")?.addEventListener("click", async () => {
  if (!reviewingId) return;
  const edits = {};
  orspInlineFields.querySelectorAll("[data-field-key]").forEach((el) => {
    edits[el.dataset.fieldKey] = el.value;
  });

  const btn = document.getElementById("save-orsp-edits-btn");
  btn.disabled = true;
  btn.textContent = "Saving...";

  try {
    await updateSubmission(reviewingId, { formData: edits });
    resetOrspInlineEditor();

    // Reload two-color preview so ORSP edits appear highlighted in blue
    const prevRes = await fetch(`${API_URL}/api/documents/review-preview/${reviewingId}`, {
      headers: authHeaders()
    });
    const prevData = await prevRes.json();
    if (prevRes.ok && prevData.html) {
      document.getElementById("review-preview").innerHTML = prevData.html;
      document.getElementById("review-legend").hidden = false;
    }
    showReviewHighlightedView();
    loadOrspHistory();
    loadSubmissions();
    showPortalAlert("ORSP edits saved and Word document regenerated!", "success");
  } catch (err) {
    showPortalAlert(err.message, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Save Edits & Regenerate .docx";
  }
});

// ===== Delete a submission (ORSP table and Grant Writer History) =====
async function deleteSubmission(id, title) {
  const confirmed = await showPortalConfirm({
    title: "Delete Submission",
    message: `Delete "${title}"? This will also permanently remove its generated Word file.`,
    confirmText: "Delete Submission",
    danger: true
  });
  if (!confirmed) return false;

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
      if (reviewingId === button.dataset.id) {
        revokeActivePdfPreview();
        resetOrspInlineEditor();
        reviewPanel.hidden = true;
      }
      showPortalAlert(`Deleted "${button.dataset.title}".`, "success");
      loadSubmissions();
    }
  } catch (error) {
    console.error("Delete submission error:", error);
    showPortalAlert(error.message, "error");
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

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = button.dataset.name;
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error("Submission download error:", error);
    showPortalAlert(error.message, "error");
  }
});

// ===== Grant Writer: History (grouped by project, with Review button, status, and feedback) =====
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
    setupProjectExport("gw", submissions);

    if (submissions.length === 0) {
      mySubmissionList.innerHTML = '<tr><td colspan="8">You have not sent anything to ORSP yet.</td></tr>';
      return;
    }

    // Group/sort by project
    submissions.sort((a, b) => (a.project || "General").localeCompare(b.project || "General"));

    submissions.forEach((submission) => {
      const row = document.createElement("tr");
      const status = submission.status || "SUBMITTED_TO_ORSP";
      row.dataset.status = status;
      const date = submission.updatedAt ? new Date(submission.updatedAt).toLocaleDateString() : "—";
      const templateName = templateNameOf(submission);
      const projectName = submission.project || "General";

      [projectName, submission.title, templateName, date].forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      const deadlineCell = document.createElement("td");
      deadlineCell.appendChild(deadlinePill(submission.sponsorDeadline, status));
      row.appendChild(deadlineCell);

      const statusCell = document.createElement("td");
      statusCell.appendChild(statusBadge(status));
      row.appendChild(statusCell);

      const feedbackCell = document.createElement("td");
      feedbackCell.classList.add("feedback-cell");
      feedbackCell.textContent = submission.orspNotes || "—";
      row.appendChild(feedbackCell);

      const actionCell = document.createElement("td");
      actionCell.classList.add("action-cell");

      // Review button so Grant Writers can inspect ORSP-edited/reviewed templates
      const review = document.createElement("button");
      review.type = "button";
      review.textContent = "Review";
      review.classList.add("download-btn", "gw-review-submission");
      review.dataset.id = submission._id;
      review.dataset.title = `${projectName} — ${submission.title}`;
      review.dataset.template = templateName;
      review.dataset.status = status;
      review.dataset.notes = submission.orspNotes || "";
      actionCell.appendChild(review);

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
        edit.textContent = status === "DRAFT" ? "Resume Draft" : "Fix & Resubmit";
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
    mySubmissionList.innerHTML = '<tr><td colspan="8">Unable to load your history.</td></tr>';
  }
}

// Grant Writer: open Review Panel to view edited/reviewed template preview + PDF
const gwReviewPanel = document.getElementById("gw-review-panel");

mySubmissionList?.addEventListener("click", async (event) => {
  const button = event.target.closest(".gw-review-submission");
  if (!button || !gwReviewPanel) return;

  revokeActivePdfPreview();
  document.getElementById("gw-review-title").textContent = button.dataset.title;
  document.getElementById("gw-review-meta").textContent = `Template: ${button.dataset.template}`;
  document.getElementById("gw-review-notes").textContent =
    button.dataset.notes ? `ORSP Feedback: ${button.dataset.notes}` : "No ORSP feedback notes yet.";

  const currentStatus = document.getElementById("gw-review-current-status");
  currentStatus.innerHTML = "";
  currentStatus.append("Current status: ", statusBadge(button.dataset.status));

  const previewArea = document.getElementById("gw-review-preview");
  const legend = document.getElementById("gw-review-legend");
  previewArea.innerHTML = "<p>Loading preview...</p>";
  gwReviewPanel.hidden = false;
  gwReviewPanel.scrollIntoView({ behavior: "smooth" });

  try {
    const response = await fetch(`${API_URL}/api/documents/review-preview/${button.dataset.id}`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(8000)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load preview.");

    if (data.html) {
      previewArea.innerHTML = data.html;
      legend.hidden = !data.highlighted;
    } else if (data.pdfUrl) {
      legend.hidden = true;
      await renderPdfInPreview(data.pdfUrl, previewArea);
    } else {
      previewArea.innerHTML = `<p class="empty-note">${data.message}</p>`;
      legend.hidden = true;
    }
  } catch (error) {
    console.error("Grant Writer review preview error:", error);
    previewArea.innerHTML = `<p class="empty-note">Unable to load preview (${error.message}).</p>`;
    legend.hidden = true;
  }

  // Milestone 4: read-only timeline for the Grant Writer
  loadRevisionHistory({
    submissionId: button.dataset.id,
    prefix: "gw-review",
    previewEl: previewArea,
    legendEl: legend
  });
});

document.getElementById("gw-close-review-btn")?.addEventListener("click", () => {
  revokeActivePdfPreview();
  if (gwReviewPanel) gwReviewPanel.hidden = true;
});

mySubmissionList?.addEventListener("click", async (event) => {
  const button = event.target.closest(".delete-my-submission");
  if (!button) return;

  try {
    if (await deleteSubmission(button.dataset.id, button.dataset.title)) {
      showPortalAlert(`"${button.dataset.title}" removed from your History.`, "success");
      loadMySubmissions();
    }
  } catch (error) {
    console.error("Delete submission error:", error);
    showPortalAlert(error.message, "error");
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
    const cells = row.querySelectorAll("td");
    // Cells 0, 1, 2, 6 are Project, Title, Template, and ORSP Feedback
    const fields = [0, 1, 2, 6].map((i) => cells[i]?.textContent || "");

    const matchesText = matchesPrefixQuery(fields, query);
    const matchesStatus = !status || row.dataset.status === status;
    row.hidden = !(matchesText && matchesStatus);
    if (!row.hidden) shown++;
  });

  const rows = mySubmissionList.querySelectorAll("tr[data-status]").length;
  const noRes = document.getElementById("history-no-results");
  if (noRes) noRes.hidden = rows === 0 || shown > 0;
}

historySearch?.addEventListener("input", filterHistory);
historySearch?.addEventListener("search", filterHistory);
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

let templateList = [];
let currentTemplate = null;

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

function showTemplateFields() {
  currentTemplate = templateList.find((t) => t.type === templateSelect.value);
  templateFields.innerHTML = "";
  previewSection.hidden = true;
  if (!currentTemplate) return;

  const entries = Object.entries(currentTemplate.defaults);
  const textFields = entries.filter(([, value]) => typeof value === "string" || typeof value === "number");
  const options = entries.filter(([, value]) => typeof value === "boolean");
  const tables = entries.filter(([, value]) => Array.isArray(value));

  if (textFields.length > 0) {
    const group = createFieldGroup("✏️ Information", `${textFields.length} fields`);
    const grid = document.createElement("div");
    grid.classList.add("field-grid");

    textFields.forEach(([key, value]) => {
      const text = String(value ?? "");
      const isLong = text.length > 80 || currentTemplate.fieldTypes?.[key] === "textarea";
      const field = document.createElement("div");
      field.classList.add("field");
      if (isLong) field.classList.add("wide");

      const label = document.createElement("label");
      label.textContent = fieldLabel(key);
      label.htmlFor = `field-${key}`;

      const input = document.createElement(isLong ? "textarea" : "input");
      if (input.tagName === "TEXTAREA") input.rows = isLong && !text ? 4 : 3;
      else input.type = "text";
      input.id = `field-${key}`;
      input.name = key;
      input.placeholder = text || `Enter ${fieldLabel(key).toLowerCase()}`;
      if (key.startsWith("section_") && text) {
        input.value = text;
      }
      input.dataset.kind = "text";

      field.append(label, input);
      grid.appendChild(field);
    });

    group.appendChild(grid);
    templateFields.appendChild(group);
  }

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
      label.append(box, " " + fieldLabel(key));
      grid.appendChild(label);
    });

    group.appendChild(grid);
    templateFields.appendChild(group);
  }

  tables.forEach(([key, rows]) => {
    const group = createFieldGroup(`📊 ${fieldLabel(key)}`, `${rows.length} rows`);
    group.appendChild(buildTableField(key, rows));
    templateFields.appendChild(group);
  });
}

// Label for a form field: ORSP's confirmed label for custom templates, otherwise from the key
function fieldLabel(key) {
  return currentTemplate?.labels?.[key] || toLabel(key);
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

function collectTemplateAnswers() {
  const answers = {};
  const defaults = currentTemplate.defaults;

  templateFields.querySelectorAll('[data-kind="text"]').forEach((input) => {
    const val = input.value.trim();
    if (!val) return;
    if (input.name.startsWith("section_") && val === String(defaults[input.name] ?? "").trim()) return;
    answers[input.name] = val;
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

function clearFilledTemplateForm() {
  if (currentTemplate) {
    const defaults = currentTemplate.defaults || {};

    templateFields.querySelectorAll('[data-kind="text"]').forEach((input) => {
      const defText = String(defaults[input.name] ?? "");
      input.value = input.name.startsWith("section_") ? defText : "";
    });

    templateFields.querySelectorAll('[data-kind="boolean"]').forEach((box) => {
      box.checked = Boolean(defaults[box.name]);
    });

    templateFields.querySelectorAll(".table-field").forEach((wrapper) => {
      const key = wrapper.dataset.key;
      if (Array.isArray(defaults[key])) {
        wrapper.replaceWith(buildTableField(key, defaults[key]));
      }
    });
  }

  ["send-project", "send-title", "send-agency", "send-notes"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });

  if (previewSection) previewSection.hidden = true;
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
    showPortalAlert(error.message, "error");
  } finally {
    previewTemplateBtn.disabled = false;
    previewTemplateBtn.textContent = "Preview";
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

    const filename = `${currentTemplate.name.replace(/[^A-Za-z0-9]+/g, "_")}.docx`;
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);

    showPortalAlert(
      `"${filename}" downloaded. Downloading a local copy does not send it to ORSP.`,
      "info"
    );
  } catch (error) {
    console.error("Fill template error:", error);
    showPortalAlert(error.message, "error");
  }
});

document.getElementById("preview-download-btn")?.addEventListener("click", () => {
  fillTemplateForm.requestSubmit();
});

document.getElementById("preview-close-btn")?.addEventListener("click", () => {
  previewSection.hidden = true;
});

document.getElementById("reset-template-btn")?.addEventListener("click", async () => {
  const confirmed = await showPortalConfirm({
    title: "Clear Form Fields",
    message: "Reset all custom entries back to the default ORSP template values?",
    confirmText: "Clear Fields",
    danger: true
  });
  if (!confirmed) return;

  if (currentTemplate) localStorage.removeItem(`orsp_autobackup_${currentTemplate.type}`);
  showTemplateFields();
  showPortalAlert("Form fields reset to default template values.", "info");
});

// ===== Send the filled template to ORSP =====
const sendSection = document.getElementById("send-section");
const sendToOrspBtn = document.getElementById("send-to-orsp-btn");
const resubmitId = new URLSearchParams(window.location.search).get("resubmit");

if (sendSection && localStorage.getItem("userRole") === "ORSP Officer") {
  sendSection.hidden = true;
  const previewSendBtn = document.getElementById("preview-send-btn");
  if (previewSendBtn) previewSendBtn.hidden = true;
}

document.getElementById("preview-send-btn")?.addEventListener("click", () => {
  sendSection.scrollIntoView({ behavior: "smooth" });
  (document.getElementById("send-project") || document.getElementById("send-title")).focus();
});

async function loadResubmission() {
  try {
    const response = await fetch(`${API_URL}/api/documents/submission/${resubmitId}`, { headers: authHeaders() });
    const submission = await response.json();
    if (!response.ok) throw new Error(submission.error || "Unable to load the submission.");

    const slug = String(submission.templateType || "").toLowerCase();
    if (!templateList.some((t) => t.type === slug)) {
      throw new Error("This submission can't be edited here.");
    }

    templateSelect.value = slug;
    templateSelect.disabled = true;
    showTemplateFields();

    const formData = submission.formData || {};
    const defaults = currentTemplate.defaults;

    Object.keys(defaults).forEach((key) => {
      if (!(key in formData)) return;
      const value = formData[key];

      if (Array.isArray(defaults[key])) {
        const oldTable = templateFields.querySelector(`.table-field[data-key="${key}"]`);
        if (oldTable && Array.isArray(value)) oldTable.replaceWith(buildTableField(key, value));
      } else if (typeof defaults[key] === "boolean") {
        const box = templateFields.querySelector(`input[name="${key}"]`);
        if (box) box.checked = Boolean(value);
      } else {
        const input = document.getElementById(`field-${key}`);
        if (input && String(value) !== String(defaults[key])) input.value = value;
      }
    });

    const projectInput = document.getElementById("send-project");
    if (projectInput) projectInput.value = submission.project || "";
    document.getElementById("send-title").value = submission.title || "";
    document.getElementById("send-agency").value = submission.fundingAgency || "";
    document.getElementById("send-notes").value = submission.description || "";
    const deadlineInput = document.getElementById("send-deadline");
    if (deadlineInput) deadlineInput.value = toDateInputValue(submission.sponsorDeadline);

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
    const previewSendBtn = document.getElementById("preview-send-btn");
    if (previewSendBtn) previewSendBtn.textContent = "📤 Resubmit to ORSP";
  } catch (error) {
    console.error("Resubmit load error:", error);
    showPortalAlert(error.message, "error");
  }
}

// ===== Save Draft + 10s Local Auto-Backup =====
const saveDraftBtn = document.getElementById("save-draft-btn");

saveDraftBtn?.addEventListener("click", async () => {
  if (!currentTemplate) return;

  const projectInput = document.getElementById("send-project");
  const project = (projectInput && projectInput.value.trim()) || "General";
  const title =
    document.getElementById("send-title").value.trim() ||
    `${currentTemplate.name} Draft (${new Date().toLocaleDateString()})`;
  const fundingAgency = document.getElementById("send-agency").value.trim();
  const description = document.getElementById("send-notes").value.trim();
  const answers = collectTemplateAnswers();

  const origText = saveDraftBtn.textContent;
  saveDraftBtn.disabled = true;
  saveDraftBtn.textContent = "Saving Draft...";

  try {
    const response = await fetch(`${API_URL}/api/documents/submit/${currentTemplate.type}`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        ...answers,
        title,
        project,
        fundingAgency,
        description,
        sponsorDeadline: document.getElementById("send-deadline")?.value || "",
        status: "DRAFT"
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to save draft.");

    localStorage.removeItem(`orsp_autobackup_${currentTemplate.type}`);
    clearFilledTemplateForm();
    showPortalAlert(
      "Draft saved! You can resume or submit it anytime from History.",
      "success"
    );
  } catch (error) {
    console.error("Save draft error:", error);
    showPortalAlert(error.message, "error");
  } finally {
    saveDraftBtn.disabled = false;
    saveDraftBtn.textContent = origText;
  }
});

// Auto-save form answers to localStorage every 10 seconds when filling a new template
if (fillTemplateForm && !resubmitId) {
  setInterval(() => {
    if (!currentTemplate) return;
    const answers = collectTemplateAnswers();
    if (Object.keys(answers).length > 0) {
      localStorage.setItem(
        `orsp_autobackup_${currentTemplate.type}`,
        JSON.stringify({ savedAt: Date.now(), answers })
      );
    }
  }, 10000);

  templateSelect?.addEventListener("change", async () => {
    if (!currentTemplate) return;
    const raw = localStorage.getItem(`orsp_autobackup_${currentTemplate.type}`);
    if (!raw) return;
    try {
      const { savedAt, answers } = JSON.parse(raw);
      const minsAgo = Math.max(1, Math.round((Date.now() - savedAt) / 60000));
      let timeLabel;
      if (minsAgo < 60) {
        timeLabel = `${minsAgo} min`;
      } else if (minsAgo < 1440) {
        const hrs = Math.round(minsAgo / 60);
        timeLabel = `${hrs} ${hrs === 1 ? "hr" : "hrs"}`;
      } else {
        const days = (minsAgo / 1440).toFixed(1).replace(/\.0$/, "");
        timeLabel = `${days} ${days === "1" ? "day" : "days"}`;
      }

      const restore = await showPortalConfirm({
        title: "Restore Unsaved Backup",
        message: `Found an unsaved local backup from ~${timeLabel} ago. Would you like to restore your previous entries?`,
        confirmText: "Restore Entries"
      });
      if (restore) {
        Object.entries(answers).forEach(([key, val]) => {
          const input = document.getElementById(`field-${key}`);
          if (input && typeof val !== "object") input.value = val;
        });
        showPortalAlert("Previous entries restored from local backup.", "success");
      } else {
        localStorage.removeItem(`orsp_autobackup_${currentTemplate.type}`);
      }
    } catch {
      localStorage.removeItem(`orsp_autobackup_${currentTemplate.type}`);
    }
  });
}

sendToOrspBtn?.addEventListener("click", async () => {
  if (!currentTemplate) return;

  const projectInput = document.getElementById("send-project");
  const project = projectInput ? projectInput.value.trim() : "General";
  if (projectInput && !project) {
    showPortalAlert("Please enter a project name to group your templates.", "error");
    projectInput.focus();
    return;
  }

  const title = document.getElementById("send-title").value.trim();
  if (!title) {
    showPortalAlert("Please give your submission a title.", "error");
    document.getElementById("send-title").focus();
    return;
  }

  const buttonText = sendToOrspBtn.textContent;
  sendToOrspBtn.disabled = true;
  sendToOrspBtn.textContent = "Sending...";

  try {
    const fundingAgency = document.getElementById("send-agency").value.trim();
    const description = document.getElementById("send-notes").value.trim();
    const sponsorDeadline = document.getElementById("send-deadline")?.value || "";
    const answers = collectTemplateAnswers();

    const request = resubmitId
      ? {
        url: `${API_URL}/api/documents/resubmit/${resubmitId}`,
        method: "PUT",
        body: { title, project, fundingAgency, description, sponsorDeadline, formData: { ...currentTemplate.defaults, ...answers } }
      }
      : {
        url: `${API_URL}/api/documents/submit/${currentTemplate.type}`,
        method: "POST",
        body: { ...answers, title, project, fundingAgency, description, sponsorDeadline }
      };

    const response = await fetch(request.url, {
      method: request.method,
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(request.body)
    });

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

    localStorage.removeItem(`orsp_autobackup_${currentTemplate.type}`);
    clearFilledTemplateForm();
    showPortalAlert(
      `${data.message} You can follow its status in History.`,
      "success"
    );
  } catch (error) {
    console.error("Send to ORSP error:", error);
    showPortalAlert(error.message, "error");
  } finally {
    sendToOrspBtn.disabled = false;
    sendToOrspBtn.textContent = buttonText;
  }
});

// ===================================================================
// ===== Navigation: top bar, sidebar, user helpers =====
// ===================================================================
const currentPage = window.location.pathname.split("/").pop() || "index.html";

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem("currentUser"));
  } catch {
    return null;
  }
}

function closeSideMenu() {
  if (sideMenu) sideMenu.style.left = "-250px";
}

// "Welcome, Name"
const welcomeName = document.getElementById("welcome-name");
const loggedInUser = getCurrentUser();
if (welcomeName && (loggedInUser?.name || loggedInUser?.firstName)) {
  const displayName = loggedInUser.name || `${loggedInUser.firstName} ${loggedInUser.lastName || ""}`.trim();
  welcomeName.textContent = `Welcome, ${displayName}`;
}

async function logout() {
  const confirmed = await showPortalConfirm({
    title: "Log Out",
    message: "Are you sure you want to log out of the TAMIU ORSP Portal?",
    confirmText: "Log Out"
  });
  if (!confirmed) return;

  sessionStorage.removeItem(`toastedNotif_${getCurrentUser()?.id || "user"}`);
  localStorage.removeItem("authToken");
  localStorage.removeItem("currentUser");
  localStorage.removeItem("userRole");
  localStorage.removeItem("selectedRole");
  window.location.href = "index.html";
}

function showHelp() {
  document.getElementById("orsp-help-modal")?.remove();

  const isOrsp = getUserRole() === "ORSP Officer";

  const overlay = document.createElement("div");
  overlay.id = "orsp-help-modal";
  overlay.className = "help-modal-backdrop";

  const sections = isOrsp
    ? [
      {
        title: "Upload & Manage Boilerplate Templates",
        desc: "Upload official TAMIU .docx, .doc, or .pdf boilerplates by category, or download and remove outdated files."
      },
      {
        title: "Review & Edit Submissions",
        desc: "Filter submissions by status or search by Grant Writer or project. Open Review to inspect highlighted changes, edit template fields inline, or accept/request revisions."
      },
      {
        title: "Document Diff Highlight Legend",
        desc: "Yellow highlights indicate edits made by the Grant Writer; blue highlights indicate direct edits made by an ORSP Officer."
      },
      {
        title: "Review User Accounts",
        desc: "Approve or deny pending Grant Writer and ORSP Officer registration requests from the Review Accounts page."
      }
    ]
    : [
      {
        title: "Boilerplate Templates",
        desc: "Browse and download the latest ORSP-approved institutional documents grouped by category."
      },
      {
        title: "Fill Out Template & Auto-Save",
        desc: "Group templates under a Project Name, customize only the fields you need, preview the formatted Word document, or save a draft. Entries auto-backup locally every 10 seconds."
      },
      {
        title: "Submission History & Revisions",
        desc: "Track review statuses, read ORSP feedback, download approved .docx files, or use Fix & Resubmit when revisions are requested."
      },
      {
        title: "Document Highlight Legend",
        desc: "When previewing a reviewed submission, yellow highlights show your changes and blue highlights show edits made directly by ORSP."
      }
    ];

  const cardsHtml = sections
    .map(
      (item) => `
      <div class="help-guide-item">
        <strong>${item.title}</strong>
        <p>${item.desc}</p>
      </div>`
    )
    .join("");

  overlay.innerHTML = `
    <div class="help-modal-card" role="dialog" aria-modal="true" aria-labelledby="help-modal-title">
      <div class="help-modal-header">
        <div>
          <span class="help-modal-eyebrow">TAMIU ORSP PORTAL GUIDE</span>
          <h2 id="help-modal-title">${isOrsp ? "ORSP Officer Quick Help" : "Grant Writer Quick Help"}</h2>
        </div>
        <button type="button" class="help-modal-close" aria-label="Close help">&times;</button>
      </div>

      <div class="help-modal-body">
        ${cardsHtml}
        <div class="help-contact-box">
          <strong>Need Direct Assistance?</strong>
          <p>Portal email notifications are sent from an automated, unmonitored account. For policy or grant questions, contact the Texas A&amp;M International University Office of Research &amp; Sponsored Projects directly.</p>
        </div>
      </div>

      <div class="help-modal-footer">
        <button type="button" class="action-btn primary help-modal-done">Got It</button>
      </div>
    </div>
  `;

  const closeModal = () => {
    document.removeEventListener("keydown", onEsc);
    overlay.remove();
  };
  const onEsc = (e) => {
    if (e.key === "Escape") closeModal();
  };

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeModal();
  });
  overlay.querySelector(".help-modal-close").addEventListener("click", closeModal);
  overlay.querySelector(".help-modal-done").addEventListener("click", closeModal);
  document.addEventListener("keydown", onEsc);

  document.body.appendChild(overlay);
}

// ===== Notifications =====
let notificationPanel = null;

function getNotificationPanel() {
  if (!notificationPanel) {
    notificationPanel = document.createElement("div");
    notificationPanel.classList.add("notification-panel");
    notificationPanel.hidden = true;
    document.body.appendChild(notificationPanel);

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

function renderNotificationPanel(items) {
  const panel = getNotificationPanel();
  panel.innerHTML = "";

  const header = document.createElement("div");
  header.classList.add("notification-header");
  const title = document.createElement("h3");
  title.textContent = "Notifications";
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
    empty.textContent = "No new notifications.";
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

function reviewSignature(s) {
  const editedCount = Array.isArray(s.orspEditedFields) ? s.orspEditedFields.length : 0;
  return `${s.status}|${s.updatedAt}|${editedCount}`;
}

function markReviewsSeen(submissions) {
  const seen = getSeenReviews();
  submissions.forEach((s) => {
    seen[s._id] = reviewSignature(s);
    seen[`deadline_${s._id}`] = deadlineInfo(s.sponsorDeadline, s.status).level;
  });
  localStorage.setItem(seenReviewsKey(), JSON.stringify(seen));
}
// Marks a list of notifications as seen, using each item's seenKey / seenValue
function markNotificationItemsSeen(items) {
  const seen = getSeenReviews();
  items.forEach((item) => {
    if (item.seenKey) seen[item.seenKey] = item.seenValue;
  });
  localStorage.setItem(seenReviewsKey(), JSON.stringify(seen));
}

// Milestone 6: overdue / due-soon notifications (one per submission)
function deadlineNotificationItems(submissions, seen = null) {
  const items = [];
  submissions.forEach((s) => {
    const info = deadlineInfo(s.sponsorDeadline, s.status);
    if (!["overdue", "soon"].includes(info.level)) return;
    const when = new Date(s.sponsorDeadline).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    items.push({
      kind: info.level === "overdue" ? "REVISION_REQUESTED" : "UNDER_REVIEW",
      text: info.level === "overdue"
        ? `Deadline Overdue: "${s.title}" was due ${when}.`
        : `Deadline Soon: "${s.title}" is due ${when}.`,
      detail: `Project: ${s.project || "General"} • Status: ${STATUS_LABELS[s.status] || s.status}`,
      seenKey: `deadline_${s._id}`,
      seenValue: info.level,
      unread: seen ? seen[`deadline_${s._id}`] !== info.level : true
    });
  });
  return items;
}

function writerNotificationItems(submissions) {
  const seen = getSeenReviews();
  return deadlineNotificationItems(submissions, seen).concat(submissions
    .filter((s) =>
      ["APPROVED", "REVISION_REQUESTED", "UNDER_REVIEW"].includes(s.status) ||
      (Array.isArray(s.orspEditedFields) && s.orspEditedFields.length > 0)
    )
    .map((s) => {
      const hasOrspEdits = Array.isArray(s.orspEditedFields) && s.orspEditedFields.length > 0;
      const messages = {
        APPROVED: `Approved: "${s.title}" has been accepted by ORSP.`,
        REVISION_REQUESTED: `Revisions Requested: "${s.title}" requires updates.`,
        UNDER_REVIEW: `Under Review: ORSP is currently reviewing "${s.title}".`
      };
      const defaultMsg = `Updated by ORSP: ${s.orspEditedFields?.length || 0} field(s) modified in "${s.title}".`;
      const details = [];
      if (hasOrspEdits && s.status !== "APPROVED") {
        details.push(`Modified fields: ${s.orspEditedFields.join(", ")}`);
      }
      if (s.orspNotes) {
        details.push(`Reviewer notes: ${s.orspNotes}`);
      }
      return {
        kind: hasOrspEdits && s.status === "SUBMITTED_TO_ORSP" ? "UNDER_REVIEW" : s.status,
        text: messages[s.status] || defaultMsg,
        detail: details.join(" | "),
        unread: seen[s._id] !== reviewSignature(s)
      };
    }));
}

async function orspNotificationItems() {
  const headers = authHeaders();
  const [writersRes, officersRes, submissionsRes] = await Promise.all([
    fetch(`${API_URL}/api/GrantWriter`, { headers }),
    fetch(`${API_URL}/api/ORSP`, { headers }),
    fetch(`${API_URL}/api/documents/orsp/all`, { headers })
  ]);
  const writers = writersRes.ok ? await writersRes.json() : [];
  const officers = officersRes.ok ? await officersRes.json() : [];
  const allSubmissions = submissionsRes.ok ? await submissionsRes.json() : [];
  const waiting = allSubmissions.filter((s) => s.status === "SUBMITTED_TO_ORSP");

  // What this officer has already seen (saved in this browser, per user)
  const seen = getSeenReviews();

  const pendingAccounts = [...writers, ...officers].filter((a) => a.status === "pending");

  const items = [];
  if (pendingAccounts.length > 0) {
    // Changes whenever the set of pending accounts changes, so a NEW request shows as unread again
    const pendingSignature = pendingAccounts.map((a) => a._id).sort().join(",");
    items.push({
      kind: "UNDER_REVIEW",
      text: `Account Approval Pending: ${pendingAccounts.length} user request(s) awaiting review.`,
      detail: "Open Review Accounts from the menu to approve or deny access.",
      seenKey: "pendingAccounts",
      seenValue: pendingSignature,
      unread: seen.pendingAccounts !== pendingSignature
    });
  }
  // Milestone 6: overdue / due within 72 hrs (drafts are the Grant Writer's business)
  items.push(...deadlineNotificationItems(allSubmissions.filter((s) => s.status !== "DRAFT"), seen));
  waiting.forEach((s) => {
    const writerName = s.submittedBy?.name || `${s.submittedBy?.firstName || ""} ${s.submittedBy?.lastName || ""}`.trim() || "a Grant Writer";
    items.push({
      kind: "SUBMITTED_TO_ORSP",
      text: `New Submission: "${s.title}"`,
      detail: `Submitted by ${writerName}. Select Review in the submissions table to inspect.`,
      // updatedAt changes when a Grant Writer resubmits, so a resubmission counts as new again
      seenKey: `newSubmission_${s._id}`,
      seenValue: s.updatedAt,
      unread: seen[`newSubmission_${s._id}`] !== s.updatedAt
    });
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
      const orspItems = await orspNotificationItems();
      renderNotificationPanel(orspItems);          // show them (unread ones highlighted)
      markNotificationItemsSeen(orspItems);        // remember they were seen
      setNotificationBadge(0);                     // clear the red number
    } else {
      const submissions = await fetchMySubmissions();
      renderNotificationPanel(writerNotificationItems(submissions));

      markReviewsSeen(submissions);
      setNotificationBadge(0);
      document.querySelector(".notification-toast")?.remove();
    }
    panel.hidden = false;
  } catch (error) {
    console.error("Notifications error:", error);
    showPortalAlert("Unable to load notifications.", "error");
  }
}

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

  const dismissToast = () => {
    toast.classList.add("portal-toast-out");
    setTimeout(() => toast.remove(), 200);
  };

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
  dismiss.addEventListener("click", dismissToast);

  actions.append(view, dismiss);
  toast.appendChild(actions);
  document.body.appendChild(toast);

  // Automatically fade away after 5 seconds
  setTimeout(() => {
    if (document.body.contains(toast)) dismissToast();
  }, 5000);
}

async function checkNewNotifications() {
  if (!localStorage.getItem("authToken")) return;
  if (!document.querySelector(".nav-btn")) return;

  try {
    const isOrsp = getUserRole() === "ORSP Officer";

    // Same idea for both roles: build the list, count what's unread
    const items = isOrsp
      ? await orspNotificationItems()
      : writerNotificationItems(await fetchMySubmissions());
    const unread = items.filter((item) => item.unread);
    setNotificationBadge(unread.length);

    // Popup when you land on YOUR dashboard and something is unread
    const isMyDashboard = currentPageName === (isOrsp ? "dashboardORSP.html" : "dashboardgw.html");
    const toastKey = `toastedNotif_${getCurrentUser()?.id || "user"}`;
    const currentSig = unread.map((u) => u.text).join("|");

    if (isMyDashboard && unread.length > 0 && sessionStorage.getItem(toastKey) !== currentSig) {
      sessionStorage.setItem(toastKey, currentSig);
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
  else if (text.includes("Settings")) button.addEventListener("click", () => { window.location.href = "settingsgw.html"; });
});

document.querySelectorAll(".logo-placeholder").forEach((button) => {
  button.addEventListener("click", closeSideMenu);
});

document.getElementById("gw-fill-template-btn")?.addEventListener("click", () => {
  window.location.href = "fill-template.html";
});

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

// ===== ROLE-AWARE SIDEBAR ON SHARED PROFILE / SETTINGS PAGES =====
(function syncSharedSidebarRole() {
  const pageName = window.location.pathname.split("/").pop().toLowerCase();
  if (!["profilegw.html", "settingsgw.html"].includes(pageName)) return;
  if (getUserRole() !== "ORSP Officer") return;

  const sideMenu = document.getElementById("side-menu");
  if (!sideMenu) return;

  const topHeader = sideMenu.firstElementChild?.outerHTML || "";

  sideMenu.innerHTML = `
    ${topHeader}
    <button type="button" class="side-btn">📄 Manage Boilerplates</button>
    <button type="button" class="side-btn">👥 Review Accounts</button>
    <button type="button" class="side-btn">📋 Review Submissions</button>
    <button type="button" class="side-btn">👤 Profile</button>
    <button type="button" class="side-btn">⚙️ Settings</button>
    <button type="button" class="side-btn back-sidebar">Back</button>
  `;

  document.title = document.title.replace("Grant Writer", "ORSP Officer");

  sideMenu.querySelector(".logo-placeholder")?.addEventListener("click", closeSideMenu);
  sideMenu.querySelector(".back-sidebar")?.addEventListener("click", closeSideMenu);
})();

// ===== CONSISTENT PORTAL FOOTER ACROSS PAGES =====
(function applySharedPortalFooter() {
  if (document.querySelector("footer.orsp-site-footer")) return;
  if (document.querySelector("footer")) return;

  const footer = document.createElement("footer");
  footer.className = "orsp-site-footer";
  footer.innerHTML = `<p>&copy; 2026 TAMIU ORSP Grant Submission Portal</p>`;
  document.body.appendChild(footer);
})();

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

const forgotPasswordForm = document.getElementById("forgot-password-form");

forgotPasswordForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const response = await fetch(`${API_URL}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: document.getElementById("forgot-email").value.trim()
      })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Unable to send the reset link.");
    }

    navigateWithToast("index.html", `${data.message} Check your inbox (and spam folder).`, "success");
  } catch (error) {
    console.error("Forgot password error:", error);
    showPortalAlert(error.message, "error");
  }
});

const resetPasswordForm = document.getElementById("reset-password-form");

resetPasswordForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const params = new URLSearchParams(window.location.search);
  const newPassword = document.getElementById("reset-new-password").value;
  const confirmPassword = document.getElementById("reset-confirm-password").value;

  if (newPassword !== confirmPassword) {
    showPortalAlert("The passwords do not match.", "error");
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

    localStorage.setItem("selectedRole", params.get("role"));
    navigateWithToast("index.html", data.message, "success");
  } catch (error) {
    console.error("Reset password error:", error);
    showPortalAlert(error.message, "error");
  }
});

document.getElementById("reset-go-login-btn")?.addEventListener("click", () => {
  window.location.href = "index.html";
});

// ===================================================================
// ===== Profile and Settings =====
// ===================================================================
const COLLEGE_OPTIONS = [
  "College of Arts and Sciences",
  "A. R. Sanchez, Jr. School of Business",
  "College of Education",
  "College of Nursing and Health Sciences",
  "Graduate School",
  "Other"
];

function accountUrl() {
  const user = getCurrentUser();
  const base = getUserRole() === "ORSP Officer" ? "ORSP" : "GrantWriter";
  return `${API_URL}/api/${base}/${user?.id}`;
}

async function updateAccount(updates) {
  if (updates.firstName || updates.lastName) {
    const current = getCurrentUser() || {};
    const first = updates.firstName ?? current.firstName ?? "";
    const last = updates.lastName ?? current.lastName ?? "";
    updates.name = `${first} ${last}`.trim();
  }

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

  const user = { ...getCurrentUser(), ...updates };
  localStorage.setItem("currentUser", JSON.stringify(user));
  return user;
}

// Profile page
const profileCard = document.getElementById("profile-card");
const editProfileBtn = document.getElementById("edit-profile-btn");
let editingProfile = false;

function profileFields() {
  const fields = [
    ["firstName", "First Name"],
    ["lastName", "Last Name"],
    ["email", "Email"],
    ["phone", "Phone Number"]
  ];
  if (getUserRole() !== "ORSP Officer") {
    fields.push(["department", "Department"], ["college", "College"]);
  }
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
      if (key === "college") {
        const select = document.createElement("select");
        select.dataset.key = key;
        select.classList.add("profile-input");

        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = "Select your college";
        select.appendChild(placeholder);

        const options = [...COLLEGE_OPTIONS];
        if (user.college && !options.includes(user.college)) {
          options.push(user.college);
        }

        options.forEach((collegeName) => {
          const option = document.createElement("option");
          option.value = collegeName;
          option.textContent = collegeName;
          select.appendChild(option);
        });

        select.value = user.college || "";
        row.appendChild(select);
      } else {
        const input = document.createElement("input");
        input.type = key === "email" ? "email" : "text";
        input.dataset.key = key;
        input.value = user[key] || "";
        input.classList.add("profile-input");
        row.appendChild(input);
      }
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
      showPortalAlert("Please fill in every field.", "error");
      return;
    }

    try {
      await updateAccount(updates);
      editingProfile = false;
      renderProfile();
      showPortalAlert("Your profile information has been saved.", "success");
    } catch (error) {
      console.error("Profile update error:", error);
      showPortalAlert(error.message, "error");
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
    showPortalAlert(`Your ${label} has been updated.`, "success");
  } catch (error) {
    console.error("Settings update error:", error);
    showPortalAlert(error.message, "error");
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
    showPortalAlert("The new passwords do not match.", "error");
    return;
  }

  if (newPassword.length < 6) {
    showPortalAlert("Password must be at least 6 characters long.", "error");
    document.getElementById("new-password")?.focus();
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

    changePasswordForm.reset();
    changePasswordForm.hidden = true;
    showPortalAlert(data.message, "success");
  } catch (error) {
    console.error("Change password error:", error);
    showPortalAlert(error.message, "error");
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

applyDisplaySettings();

document.querySelectorAll("[data-setting]").forEach((box) => {
  const settings = getSettings();
  if (box.dataset.setting in settings) box.checked = settings[box.dataset.setting];

  box.addEventListener("change", () => {
    const updated = { ...getSettings(), [box.dataset.setting]: box.checked };
    localStorage.setItem("settings", JSON.stringify(updated));
    applyDisplaySettings();
  });
});

// ===== GRANT WRITER DASHBOARD LIVE WIDGETS =====
async function initGrantWriterDashboard() {
  if (!document.getElementById("gw-kpi-bar")) return;

  const dateEl = document.getElementById("gw-today-date");
  if (dateEl) {
    dateEl.textContent = new Date().toLocaleDateString("en-US", {
      weekday: "long",
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }

  try {
    const submissions = await fetchMySubmissions();
    const projects = new Set(submissions.map((s) => s.project || "General"));
    const pending = submissions.filter((s) => ["SUBMITTED_TO_ORSP", "UNDER_REVIEW"].includes(s.status));
    const revisions = submissions.filter((s) => s.status === "REVISION_REQUESTED");
    const approved = submissions.filter((s) => s.status === "APPROVED");
    const orspEdited = submissions.filter(
      (s) => Array.isArray(s.orspEditedFields) && s.orspEditedFields.length > 0 && s.status !== "APPROVED"
    );

    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setText("gw-kpi-total", submissions.length);
    setText("gw-kpi-projects", `Across ${projects.size} grant project${projects.size === 1 ? "" : "s"}`);
    setText("gw-kpi-pending", pending.length);
    setText("gw-kpi-revisions", revisions.length);
    setText("gw-kpi-approved", approved.length);

    const summaryEl = document.getElementById("gw-hero-summary");
    if (summaryEl) {
      if (revisions.length > 0) {
        summaryEl.textContent = `You have ${revisions.length} submission${revisions.length === 1 ? "" : "s"} needing revisions and ${pending.length} awaiting ORSP review.`;
      } else if (pending.length > 0) {
        summaryEl.textContent = `${pending.length} submission${pending.length === 1 ? "" : "s"} currently under ORSP review • ${approved.length} accepted.`;
      } else {
        summaryEl.textContent = "Use the menu to browse boilerplate templates or review your submission history.";
      }
    }

    const banner = document.getElementById("gw-action-banner");
    const bannerDetail = document.getElementById("gw-action-banner-detail");
    if (banner && bannerDetail && (revisions.length > 0 || orspEdited.length > 0)) {
      const parts = [];
      if (revisions.length > 0) parts.push(`${revisions.length} marked "Revisions Needed"`);
      if (orspEdited.length > 0) parts.push(`${orspEdited.length} edited directly by ORSP`);
      bannerDetail.textContent = `You have ${parts.join(" and ")}. Open History from the menu to review changes or resubmit.`;
      banner.hidden = false;
    }
  } catch (err) {
    console.error("GW dashboard load error:", err);
  }
}

initGrantWriterDashboard();