// Back button
document.querySelector('.back-btn')?.addEventListener('click', () => {
  window.history.back();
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

    // Only show Grant Writers waiting for approval
    const pendingWriters = grantWriters.filter(
      (writer) => writer.status === "pending"
    );

    accountRequestList.innerHTML = "";

    if (pendingWriters.length === 0) {
      accountRequestList.innerHTML = "<p>No pending account requests.</p>";
      return;
    }

    pendingWriters.forEach((writer) => {
      const request = document.createElement("div");
      request.classList.add("account-request");

      request.innerHTML = `
        <h3>${writer.name}</h3>
        <p><strong>Email:</strong> ${writer.email}</p>
        <p><strong>Phone:</strong> ${writer.phone}</p>
        <p><strong>Organization:</strong> ${writer.organization}</p>

        <button
          type="button"
          class="btn-primary approve-account"
          data-id="${writer._id}">
          Approve
        </button>

        <button
          type="button"
          class="back-btn deny-account"
          data-id="${writer._id}">
          Deny
        </button>
      `;

      accountRequestList.appendChild(request);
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

    window.location.href = "dashboard.html";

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