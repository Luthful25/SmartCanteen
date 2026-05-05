(function vendorDashboardPage() {
  const ROLE_ROUTES = {
    student: "home.html",
    faculty: "home.html",
    vendor: "vendor-dasboard.html",
    admin: "admin-panel.html"
  };

  function currency(value) {
    return `BDT ${Number(value || 0).toLocaleString("en-US")}`;
  }

  function escapeHTML(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderSummary(summary) {
    document.getElementById("ordersValue").textContent = String(summary.orders || 0);
    document.getElementById("ordersFoot").textContent = summary.ordersNote || "Orders from today's data";
    document.getElementById("pendingValue").textContent = String(summary.pending || 0);
    document.getElementById("pendingFoot").textContent = summary.pendingNote || "Track live queue";
    document.getElementById("revenueValue").textContent = currency(summary.revenue || 0);

    const avgTicket = Number(summary.orders || 0) > 0
      ? Number(summary.revenue || 0) / Number(summary.orders || 1)
      : 0;

    document.getElementById("revenueFoot").textContent = `Average ticket: ${currency(avgTicket)}`;
    document.getElementById("prepValue").textContent = `${Number(summary.prepTime || 0)} min`;
    document.getElementById("prepFoot").textContent = summary.prepNote || "Prep-time trend";
  }

  function renderTopItems(items, vendorName) {
    const list = document.getElementById("topItemsList");
    const safeVendorName = escapeHTML(vendorName || "Vendor");

    if (!items.length) {
      list.innerHTML = `
        <div class="top-item-row">
          <div>
            <p class="item-name">No item data yet</p>
            <p class="item-meta">Vendor: ${safeVendorName} • Sales will appear once orders are placed.</p>
          </div>
          <span class="pill warn">0 sales</span>
        </div>
      `;
      return;
    }

    list.innerHTML = items.map((item) => {
      const tone = item.tone === "ok" ? "ok" : "warn";
      return `
        <div class="top-item-row">
          <div>
            <p class="item-name">${escapeHTML(item.name)}</p>
            <p class="item-meta">Vendor: ${safeVendorName} • Sales performance</p>
          </div>
          <span class="pill ${tone}">${Number(item.sales || 0)} sales</span>
        </div>
      `;
    }).join("");
  }

  async function bootstrap() {
    await window.SmartCanteenAPI.ensureSession();
    const session = window.SmartCanteenAPI.requireRole(["vendor"], ROLE_ROUTES);
    if (!session) return;

    try {
      const dashboard = await window.SmartCanteenAPI.getVendorDashboard();
      document.getElementById("vendorContext").textContent = `Signed in as ${dashboard.shopName || session.name || session.userId}`;

      renderSummary({
        orders: dashboard.summary.orders,
        ordersNote: `Today's recorded orders`,
        pending: dashboard.summary.pending,
        pendingNote: dashboard.summary.pending > 0 ? "Needs quick processing" : "No pending orders",
        revenue: dashboard.summary.revenue,
        prepTime: dashboard.summary.prepTime,
        prepNote: "Kitchen SLA target: 10 min"
      });

      renderTopItems(dashboard.topItems || [], dashboard.shopName || session.name);
    } catch (error) {
      document.getElementById("vendorContext").textContent = error.message || "Could not load dashboard";
      renderSummary({ orders: 0, pending: 0, revenue: 0, prepTime: 0 });
      renderTopItems([], session.name || session.userId);
    }
  }

  bootstrap();
})();
