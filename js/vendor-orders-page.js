(function vendorOrdersPage() {
  const ROLE_ROUTES = {
    student: "home.html",
    faculty: "home.html",
    vendor: "vendor-dasboard.html",
    admin: "admin-panel.html"
  };

  const flow = ["new", "preparing", "ready", "completed"];
  const columns = Array.from(document.querySelectorAll(".kanban-col"));

  function getColumnByStatus(status) {
    return columns.find((col) => col.dataset.status === status);
  }

  function updateCounts() {
    columns.forEach((col) => {
      const count = col.querySelectorAll(".order-card").length;
      const countEl = col.querySelector("[data-count]");
      if (countEl) {
        countEl.textContent = `${count} orders`;
      }
    });
  }

  function safeText(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function statusButtons(status, orderId) {
    const idx = flow.indexOf(status);
    const parts = [];

    if (idx > 0) {
      parts.push(`<button class="btn" data-action="prev" data-order-id="${orderId}" type="button">Back</button>`);
    }

    if (idx < flow.length - 1) {
      const labels = {
        new: "Start Preparing",
        preparing: "Mark Ready",
        ready: "Complete"
      };
      const label = labels[status] || "Next";
      const klass = status === "new" ? "btn primary" : "btn success";
      parts.push(`<button class="${klass}" data-action="next" data-order-id="${orderId}" type="button">${label}</button>`);
    }

    return parts.join("");
  }

  function renderOrders(orders) {
    columns.forEach((col) => {
      const body = col.querySelector(".kanban-body");
      body.innerHTML = "";
    });

    orders.forEach((order) => {
      const col = getColumnByStatus(order.status);
      if (!col) return;

      const body = col.querySelector(".kanban-body");
      const card = document.createElement("div");
      card.className = "order-card";
      card.innerHTML = `
        <p class="order-id">Order ID: #${safeText(order.code)}</p>
        <p class="order-items">${safeText(order.items || "No items")}</p>
        <p class="order-meta">Placed: ${new Date(order.placedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} | Total: BDT ${Number(order.total || 0).toFixed(0)}</p>
        <div class="order-actions">${statusButtons(order.status, order.id)}</div>
      `;
      body.appendChild(card);
    });

    updateCounts();
  }

  async function moveOrder(orderId, direction, currentStatus) {
    const currentIndex = flow.indexOf(currentStatus);
    const nextIndex = direction === "next" ? currentIndex + 1 : currentIndex - 1;
    if (nextIndex < 0 || nextIndex >= flow.length) return;

    try {
      await window.SmartCanteenAPI.setVendorOrderStatus(orderId, flow[nextIndex]);
      await loadOrders();
    } catch (_error) {
      // ignore
    }
  }

  async function loadOrders() {
    try {
      const orders = await window.SmartCanteenAPI.getVendorOrders();
      renderOrders(orders);
    } catch (error) {
      columns.forEach((col) => {
        const body = col.querySelector(".kanban-body");
        body.innerHTML = `<p>${safeText(error.message || "Could not load orders")}</p>`;
      });
      updateCounts();
    }
  }

  async function bootstrap() {
    await window.SmartCanteenAPI.ensureSession();
    const session = window.SmartCanteenAPI.requireRole(["vendor"], ROLE_ROUTES);
    if (!session) return;

    document.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-action][data-order-id]");
      if (!button) return;

      const card = button.closest(".order-card");
      const column = button.closest(".kanban-col");
      if (!card || !column) return;

      const orderId = Number(button.dataset.orderId || 0);
      if (!orderId) return;

      const status = column.dataset.status;
      moveOrder(orderId, button.dataset.action, status);
    });

    await loadOrders();
  }

  bootstrap();
})();
