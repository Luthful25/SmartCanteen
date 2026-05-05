(function adminDashboardPage() {
  const ROLE_ROUTES = {
    student: "home.html",
    faculty: "home.html",
    vendor: "vendor-dasboard.html",
    admin: "admin-panel.html"
  };

  async function bootstrap() {
    await window.SmartCanteenAPI.ensureSession();
    const session = window.SmartCanteenAPI.requireRole(["admin"], ROLE_ROUTES);
    if (!session) return;

    try {
      const payload = await window.SmartCanteenAPI.getAdminDashboard();
      const metrics = payload.metrics || {};

      const totalOrders = document.getElementById("adminTotalOrders");
      const totalStudents = document.getElementById("adminTotalStudents");
      const activeVendors = document.getElementById("adminActiveVendors");
      const crowdLevel = document.getElementById("adminCrowdLevel");
      const crowdNote = document.getElementById("adminCrowdNote");

      if (totalOrders) totalOrders.textContent = Number(metrics.totalOrdersToday || 0).toLocaleString("en-US");
      if (totalStudents) totalStudents.textContent = Number(metrics.totalStudents || 0).toLocaleString("en-US");
      if (activeVendors) activeVendors.textContent = Number(metrics.activeVendors || 0).toLocaleString("en-US");
      if (crowdLevel) crowdLevel.textContent = metrics.crowdLevel || "Low";
      if (crowdNote) crowdNote.textContent = metrics.crowdNote || "Queue normal";
    } catch (_error) {
      // keep existing fallback values in markup
    }
  }

  bootstrap();
})();
