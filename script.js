// Back button
document.querySelector('.back-btn')?.addEventListener('click', () => {
  window.location.href = "dashboard.html";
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
  localStorage.removeItem("authToken");
  localStorage.removeItem("currentUser");
  localStorage.removeItem("selectedRole");

  // Redirect to the home page
  window.location.replace("index.html");
});