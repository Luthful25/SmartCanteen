(function paymentPage() {
  const ROLE_ROUTES = {
    student: "home.html",
    faculty: "home.html",
    vendor: "vendor-dasboard.html",
    admin: "admin-panel.html"
  };

  const methodRadios = document.querySelectorAll('input[name="paymentMethod"]');
  const mobileShell = document.querySelector(".mobile-shell");
  const topbar = document.querySelector(".topbar");
  const pageContent = document.querySelector(".page-content");
  const bottomNav = document.querySelector(".bottom-nav");
  const rechargeBox = document.getElementById("rechargeBox");
  const rechargeInput = document.getElementById("rechargeInput");
  const rechargeBtn = document.getElementById("rechargeBtn");
  const payBtn = document.getElementById("payBtn");
  const successMessage = document.getElementById("successMessage");
  const walletAmount = document.getElementById("walletAmount");
  const addMoneyInput = document.getElementById("addMoneyInput");
  const addMoneyBtn = document.getElementById("addMoneyBtn");
  const walletMsg = document.getElementById("walletMsg");
  const quickAddButtons = document.querySelectorAll(".quick-add-btn");
  const gatewayButtons = document.querySelectorAll(".gateway-btn");
  const gatewayLabel = document.getElementById("gatewayLabel");
  const gatewayInput = document.getElementById("gatewayInput");
  const orderTotalEl = document.querySelector(".order-total");

  let currentWallet = 0;
  let selectedGateway = "bkash";
  let orderTotal = Number(localStorage.getItem("smartCanteenCheckoutTotal") || 0);

  const gatewayMeta = {
    bkash: {
      title: "bKash Number",
      placeholder: "01XXXXXXXXX",
      inputMode: "numeric",
      minDigits: 11,
      maxDigits: 11,
      label: "bKash"
    },
    nagad: {
      title: "Nagad Number",
      placeholder: "01XXXXXXXXX",
      inputMode: "numeric",
      minDigits: 11,
      maxDigits: 11,
      label: "Nagad"
    },
    card: {
      title: "Card Number",
      placeholder: "XXXX XXXX XXXX XXXX",
      inputMode: "numeric",
      minDigits: 12,
      maxDigits: 19,
      label: "Card"
    }
  };

  function showWalletMessage(message) {
    walletMsg.textContent = message;
  }

  function renderWallet() {
    walletAmount.textContent = `BDT ${currentWallet.toFixed(0)}`;
    orderTotalEl.textContent = `BDT ${orderTotal.toFixed(0)}`;
  }

  function syncMethodUI() {
    const selected = document.querySelector('input[name="paymentMethod"]:checked').value;
    rechargeBox.classList.toggle("active", selected === "recharge");
  }

  function syncScrollableArea() {
    if (!mobileShell || !topbar || !pageContent || !bottomNav) return;
    const availableHeight = mobileShell.clientHeight - topbar.offsetHeight - bottomNav.offsetHeight;
    if (availableHeight > 120) {
      pageContent.style.height = `${availableHeight}px`;
    }
  }

  function sanitizeDigits(value) {
    return String(value || "").replace(/\D/g, "");
  }

  function setGateway(gateway) {
    const meta = gatewayMeta[gateway];
    if (!meta) return;

    selectedGateway = gateway;
    gatewayButtons.forEach((button) => {
      button.classList.toggle("active", button.dataset.gateway === gateway);
    });

    gatewayLabel.textContent = meta.title;
    gatewayInput.placeholder = meta.placeholder;
    gatewayInput.inputMode = meta.inputMode;
    gatewayInput.value = "";
    showWalletMessage(`Selected ${meta.label} for add money.`);
  }

  function validateGatewayInput() {
    const meta = gatewayMeta[selectedGateway];
    const digits = sanitizeDigits(gatewayInput.value);

    if (!digits) {
      showWalletMessage(`Enter your ${meta.title.toLowerCase()} first.`);
      gatewayInput.focus();
      return false;
    }

    if (digits.length < meta.minDigits || digits.length > meta.maxDigits) {
      showWalletMessage(`${meta.label} info is not valid.`);
      gatewayInput.focus();
      return false;
    }

    if ((selectedGateway === "bkash" || selectedGateway === "nagad") && !digits.startsWith("01")) {
      showWalletMessage(`${meta.label} number should start with 01.`);
      gatewayInput.focus();
      return false;
    }

    return true;
  }

  async function addMoney(amount) {
    if (!Number.isFinite(amount) || amount < 50) {
      showWalletMessage("Minimum add amount is BDT 50.");
      return false;
    }

    if (!validateGatewayInput()) {
      return false;
    }

    try {
      const updatedUser = await window.SmartCanteenAPI.addMoney(amount, selectedGateway, sanitizeDigits(gatewayInput.value));
      currentWallet = Number(updatedUser.wallet || 0);
      renderWallet();
      showWalletMessage(`Added BDT ${amount.toFixed(0)} via ${gatewayMeta[selectedGateway].label}.`);
      return true;
    } catch (error) {
      showWalletMessage(error.message || "Could not add money.");
      return false;
    }
  }

  async function loadOrderTotal() {
    try {
      const cart = await window.SmartCanteenAPI.getCart();
      orderTotal = Number(cart.summary && cart.summary.total ? cart.summary.total : 0);
      localStorage.setItem("smartCanteenCheckoutTotal", String(orderTotal.toFixed(0)));
    } catch (_error) {
      orderTotal = Number(localStorage.getItem("smartCanteenCheckoutTotal") || 0);
    }

    renderWallet();
  }

  async function bootstrap() {
    await window.SmartCanteenAPI.ensureSession();
    const session = window.SmartCanteenAPI.requireRole(["student", "faculty"], ROLE_ROUTES);
    if (!session) return;

    currentWallet = Number(session.wallet || 0);
    renderWallet();
    await loadOrderTotal();
    setGateway(selectedGateway);
    syncMethodUI();
    syncScrollableArea();

    methodRadios.forEach((radio) => radio.addEventListener("change", syncMethodUI));

    gatewayButtons.forEach((button) => {
      button.addEventListener("click", () => {
        setGateway(button.dataset.gateway);
      });
    });

    quickAddButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const amount = Number(button.dataset.amount || 0);
        addMoney(amount);
      });
    });

    addMoneyBtn.addEventListener("click", async () => {
      const amount = Number(addMoneyInput.value || 0);
      if (await addMoney(amount)) {
        addMoneyInput.value = "";
      }
    });

    rechargeBtn.addEventListener("click", async () => {
      const amount = Number(rechargeInput.value || 0);
      if (await addMoney(amount)) {
        rechargeInput.value = "";
        rechargeBtn.textContent = "Recharged";
        setTimeout(() => {
          rechargeBtn.textContent = "Recharge";
        }, 1000);
      }
    });

    payBtn.addEventListener("click", async () => {
      successMessage.classList.remove("error", "show");

      try {
        const selectedMethod = document.querySelector('input[name="paymentMethod"]:checked').value;
        const result = await window.SmartCanteenAPI.checkout(selectedMethod, null);
        const refreshed = await window.SmartCanteenAPI.ensureSession();
        currentWallet = Number(refreshed ? refreshed.wallet : currentWallet);
        renderWallet();

        successMessage.textContent = result.message || "Payment successful. Your order is confirmed.";
        successMessage.classList.add("show");
        payBtn.textContent = "Paid";
        payBtn.disabled = true;

        localStorage.removeItem("smartCanteenCheckoutTotal");

        setTimeout(() => {
          window.location.href = "tracking.html";
        }, 1400);
      } catch (error) {
        successMessage.textContent = error.message || "Payment failed.";
        successMessage.classList.add("error", "show");
      }
    });

    window.addEventListener("resize", syncScrollableArea);
  }

  bootstrap();
})();
