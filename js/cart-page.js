(function cartPage() {
  const ROLE_ROUTES = {
    student: "home.html",
    faculty: "home.html",
    vendor: "vendor-dasboard.html",
    admin: "admin-panel.html"
  };

  const cartList = document.querySelector(".cart-list");
  const subtotalText = document.getElementById("subtotalText");
  const discountText = document.getElementById("discountText");
  const totalText = document.getElementById("totalText");
  const checkoutTotalText = document.getElementById("checkoutTotalText");
  const checkoutBtn = document.getElementById("checkoutBtn");
  const applyComboBtn = document.getElementById("applyComboBtn");

  let cartPayload = { items: [], summary: { subtotal: 0, serviceFee: 10, total: 10 } };
  let comboDiscount = 0;

  function escapeHTML(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderTotals() {
    const subtotal = Number(cartPayload.summary.subtotal || 0);
    const serviceFee = Number(cartPayload.summary.serviceFee || 10);
    const total = Math.max(subtotal + serviceFee - comboDiscount, 0);

    subtotalText.textContent = `BDT ${subtotal.toFixed(0)}`;
    discountText.textContent = `BDT ${comboDiscount.toFixed(0)}`;
    totalText.textContent = `BDT ${total.toFixed(0)}`;
    checkoutTotalText.textContent = `BDT ${total.toFixed(0)}`;

    localStorage.setItem("smartCanteenCheckoutTotal", String(total.toFixed(0)));
  }

  async function refreshCart() {
    try {
      cartPayload = await window.SmartCanteenAPI.getCart();
      renderCart();
      renderTotals();
    } catch (error) {
      cartList.innerHTML = `<p class="food-empty">${escapeHTML(error.message || "Could not load cart")}</p>`;
    }
  }

  function bindQuantityButtons() {
    cartList.querySelectorAll(".qty-btn").forEach((button) => {
      button.addEventListener("click", async () => {
        const itemId = Number(button.dataset.itemId || 0);
        const action = button.dataset.action;
        const item = cartPayload.items.find((entry) => Number(entry.id) === itemId);
        if (!item) return;

        let nextQty = Number(item.qty || 0);
        if (action === "inc") nextQty += 1;
        if (action === "dec") nextQty = Math.max(1, nextQty - 1);

        try {
          cartPayload = await window.SmartCanteenAPI.updateCartItem(itemId, nextQty);
          renderCart();
          renderTotals();
        } catch (_error) {
          // ignore
        }
      });
    });
  }

  function renderCart() {
    const items = cartPayload.items || [];

    if (!items.length) {
      cartList.innerHTML = `<p class="food-empty">Your cart is empty. Add items from menu.</p>`;
      checkoutBtn.disabled = true;
      renderTotals();
      return;
    }

    checkoutBtn.disabled = false;

    cartList.innerHTML = items.map((item) => `
      <article class="card cart-item" data-price="${Number(item.price || 0)}">
        <div class="item-head">
          <h2 class="item-name">${escapeHTML(item.name)}</h2>
          <p class="item-price">BDT ${Number(item.price || 0).toFixed(0)}</p>
        </div>
        <div class="qty-row">
          <button class="qty-btn" data-item-id="${item.id}" data-action="dec" type="button">-</button>
          <span class="qty-value">${Number(item.qty || 0)}</span>
          <button class="qty-btn" data-item-id="${item.id}" data-action="inc" type="button">+</button>
        </div>
      </article>
    `).join("");

    bindQuantityButtons();
  }

  async function bootstrap() {
    await window.SmartCanteenAPI.ensureSession();
    const session = window.SmartCanteenAPI.requireRole(["student", "faculty"], ROLE_ROUTES);
    if (!session) return;

    await refreshCart();

    applyComboBtn.addEventListener("click", () => {
      comboDiscount = comboDiscount === 0 ? 45 : 0;
      applyComboBtn.textContent = comboDiscount ? "Combo Applied" : "Apply Combo Suggestion";
      renderTotals();
    });

    checkoutBtn.addEventListener("click", () => {
      window.location.href = "timeslot.html";
    });
  }

  bootstrap();
})();
