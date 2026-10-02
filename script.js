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