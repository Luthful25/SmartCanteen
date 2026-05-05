(function vendorInventoryPage() {
  const ROLE_ROUTES = {
    student: "home.html",
    faculty: "home.html",
    vendor: "vendor-dasboard.html",
    admin: "admin-panel.html"
  };

  const LOW_THRESHOLD = 10;
  const WATCH_THRESHOLD = 15;
  const banner = document.getElementById("restockBanner");
  const tableBody = document.getElementById("inventoryTableBody");
  const ingredientForm = document.getElementById("ingredientForm");
  const ingredientName = document.getElementById("ingredientName");
  const ingredientQty = document.getElementById("ingredientQty");

  let inventoryItems = [];

  function escapeHTML(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function rowState(qty) {
    const quantity = Number(qty || 0);
    if (quantity <= LOW_THRESHOLD) {
      return { rowClass: "row-low", qtyClass: "low", pillClass: "danger", label: "Low", btnClass: "btn danger" };
    }
    if (quantity <= WATCH_THRESHOLD) {
      return { rowClass: "", qtyClass: "", pillClass: "warn", label: "Watch", btnClass: "btn" };
    }
    return { rowClass: "", qtyClass: "", pillClass: "ok", label: "Healthy", btnClass: "btn" };
  }

  function renderBanner() {
    const lowRows = inventoryItems.filter((item) => Number(item.quantity || 0) <= LOW_THRESHOLD);
    if (!lowRows.length) {
      banner.textContent = "All good: no low stock ingredients right now.";
      banner.style.background = "#ecfaf2";
      banner.style.borderColor = "#bfe4d0";
      banner.style.color = "#1a7b51";
    } else {
      const names = lowRows.map((item) => item.name).join(", ");
      banner.textContent = `Restock reminder: ${lowRows.length} low stock items (${names}).`;
      banner.style.background = "#ffecec";
      banner.style.borderColor = "#f0c3c3";
      banner.style.color = "#a44747";
    }
  }

  function renderTable() {
    if (!inventoryItems.length) {
      tableBody.innerHTML = `<tr><td colspan="5">No inventory data found.</td></tr>`;
      renderBanner();
      return;
    }

    tableBody.innerHTML = inventoryItems.map((item) => {
      const state = rowState(item.quantity);
      return `
        <tr class="${state.rowClass}" data-item-id="${item.id}">
          <td>${escapeHTML(item.name)}</td>
          <td class="qty-cell"><span class="qty ${state.qtyClass}">${Number(item.quantity || 0)}</span></td>
          <td>${escapeHTML(item.unit || "units")}</td>
          <td><span class="pill ${state.pillClass}">${state.label}</span></td>
          <td><button class="${state.btnClass}" data-action="restock" type="button">Restock +10</button></td>
        </tr>
      `;
    }).join("");

    tableBody.querySelectorAll('button[data-action="restock"]').forEach((button) => {
      button.addEventListener("click", async () => {
        const row = button.closest("tr");
        const itemId = Number(row.dataset.itemId || 0);
        if (!itemId) return;

        try {
          await window.SmartCanteenAPI.restockVendorInventory(itemId, 10);
          await loadInventory();
        } catch (_error) {
          // ignore
        }
      });
    });

    renderBanner();
  }

  async function loadInventory() {
    try {
      inventoryItems = await window.SmartCanteenAPI.getVendorInventory();
      renderTable();
    } catch (error) {
      tableBody.innerHTML = `<tr><td colspan="5">${escapeHTML(error.message || "Could not load inventory")}</td></tr>`;
    }
  }

  async function bootstrap() {
    await window.SmartCanteenAPI.ensureSession();
    const session = window.SmartCanteenAPI.requireRole(["vendor"], ROLE_ROUTES);
    if (!session) return;

    ingredientForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      const name = ingredientName.value.trim();
      const quantity = Number(ingredientQty.value || 0);
      if (!name || !Number.isFinite(quantity)) return;

      try {
        await window.SmartCanteenAPI.upsertVendorInventory({ name, quantity, unit: "units" });
        ingredientForm.reset();
        await loadInventory();
      } catch (_error) {
        // ignore
      }
    });

    await loadInventory();
  }

  bootstrap();
})();
