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
