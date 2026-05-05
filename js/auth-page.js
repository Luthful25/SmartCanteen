(function authPage() {
  const loginTab = document.getElementById("loginTab");
  const registerTab = document.getElementById("registerTab");
  const loginPanel = document.getElementById("loginPanel");
  const registerPanel = document.getElementById("registerPanel");
  const signupLink = document.getElementById("signupLink");
  const loginLink = document.getElementById("loginLink");
  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");
  const loginUserId = document.getElementById("loginUserId");
  const loginPassword = document.getElementById("loginPassword");
  const loginRole = document.getElementById("loginRole");
  const loginMsg = document.getElementById("loginMsg");
  const registerUserId = document.getElementById("registerUserId");
  const registerPassword = document.getElementById("registerPassword");
  const registerRole = document.getElementById("registerRole");
  const registerMsg = document.getElementById("registerMsg");

  const roleRoutes = {
    student: "home.html",
    faculty: "home.html",
    vendor: "vendor-dasboard.html",
    admin: "admin-panel.html"
  };

  function showMessage(element, message, type) {
    element.textContent = message;
    element.classList.toggle("ok", type === "ok");
    element.classList.toggle("error", type !== "ok");
  }

  function clearMessages() {
    showMessage(loginMsg, "", "error");
    showMessage(registerMsg, "", "error");
  }

  function switchPanel(showRegister) {
    const showLogin = !showRegister;
    loginTab.classList.toggle("active", showLogin);
    registerTab.classList.toggle("active", showRegister);
    loginTab.setAttribute("aria-selected", String(showLogin));
    registerTab.setAttribute("aria-selected", String(showRegister));
    loginPanel.classList.toggle("active", showLogin);
    registerPanel.classList.toggle("active", showRegister);
  }

  async function maybeRedirectExistingSession() {
    const session = await window.SmartCanteenAPI.ensureSession();
    if (session && session.role && roleRoutes[session.role]) {
      window.location.href = roleRoutes[session.role];
    }
  }

  loginTab.addEventListener("click", () => switchPanel(false));
  registerTab.addEventListener("click", () => switchPanel(true));

  signupLink.addEventListener("click", () => {
    clearMessages();
    switchPanel(true);
  });

  loginLink.addEventListener("click", () => {
    clearMessages();
    switchPanel(false);
  });

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showMessage(loginMsg, "", "error");

    try {
      const user = await window.SmartCanteenAPI.login({
        userId: loginUserId.value.trim(),
        password: loginPassword.value,
        role: loginRole.value
      });

      window.location.href = roleRoutes[user.role] || "home.html";
    } catch (error) {
      showMessage(loginMsg, error.message || "Login failed.");
    }
  });

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showMessage(registerMsg, "", "error");

    const userId = registerUserId.value.trim();
    const password = registerPassword.value;
    const role = registerRole.value;

    if (userId.length < 3) {
      showMessage(registerMsg, "User ID must be at least 3 characters.");
      return;
    }

    if (password.length < 4) {
      showMessage(registerMsg, "Password must be at least 4 characters.");
      return;
    }

    try {
      await window.SmartCanteenAPI.register({ userId, password, role });
      window.SmartCanteenAPI.clearAuth();
      showMessage(registerMsg, "Account created. You can log in now.", "ok");
      loginUserId.value = userId;
      loginPassword.value = password;
      loginRole.value = role;
      switchPanel(false);
    } catch (error) {
      showMessage(registerMsg, error.message || "Registration failed.");
    }
  });

  maybeRedirectExistingSession();
})();
