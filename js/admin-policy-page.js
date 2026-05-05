(function adminPolicyPage() {
  const ROLE_ROUTES = {
    student: "home.html",
    faculty: "home.html",
    vendor: "vendor-dasboard.html",
    admin: "admin-panel.html"
  };

  const policyForm = document.getElementById("policyForm");
  const bookingLimit = document.getElementById("bookingLimit");
  const bookingLimitOutput = document.getElementById("bookingLimitOutput");
  const noShowPenalty = document.getElementById("noShowPenalty");
  const seatingLimit = document.getElementById("seatingLimit");
  const gracePeriod = document.getElementById("gracePeriod");
  const policyNotice = document.getElementById("policyNotice");

  function showNotice(message, isError) {
    policyNotice.textContent = message;
    policyNotice.classList.toggle("show", true);
    policyNotice.style.color = isError ? "#a44747" : "";
    setTimeout(() => {
      policyNotice.classList.remove("show");
      policyNotice.style.color = "";
    }, 1800);
  }

  async function loadPolicy() {
    try {
      const payload = await window.SmartCanteenAPI.getAdminPolicy();
      const policy = payload.policy || {};

      bookingLimit.value = Number(policy.bookingLimit || 120);
      bookingLimitOutput.textContent = String(bookingLimit.value);
      noShowPenalty.value = Number(policy.noShowPenalty || 50);
      seatingLimit.value = Number(policy.seatingLimit || 20);
      gracePeriod.value = Number(policy.gracePeriod || 5);
    } catch (error) {
      showNotice(error.message || "Could not load policy", true);
    }
  }

  async function bootstrap() {
    await window.SmartCanteenAPI.ensureSession();
    const session = window.SmartCanteenAPI.requireRole(["admin"], ROLE_ROUTES);
    if (!session) return;

    bookingLimit.addEventListener("input", () => {
      bookingLimitOutput.textContent = bookingLimit.value;
    });

    policyForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      try {
        await window.SmartCanteenAPI.updateAdminPolicy({
          bookingLimit: Number(bookingLimit.value || 120),
          noShowPenalty: Number(noShowPenalty.value || 50),
          seatingLimit: Number(seatingLimit.value || 20),
          gracePeriod: Number(gracePeriod.value || 5)
        });
        showNotice("Policy updated successfully.", false);
      } catch (error) {
        showNotice(error.message || "Could not update policy", true);
      }
    });

    await loadPolicy();
  }

  bootstrap();
})();
