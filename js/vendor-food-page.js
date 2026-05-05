(function vendorFoodPage() {
  const ROLE_ROUTES = {
    student: "home.html",
    faculty: "home.html",
    vendor: "vendor-dasboard.html",
    admin: "admin-panel.html"
  };

  const addFoodBtn = document.getElementById("addFoodBtn");
  const addFoodForm = document.getElementById("addFoodForm");
  const foodTableBody = document.getElementById("foodTableBody");
  const newFoodName = document.getElementById("newFoodName");
  const newFoodPrice = document.getElementById("newFoodPrice");

  let vendorItems = [];

  function escapeHTML(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  async function loadVendorMenu() {
    try {
      vendorItems = await window.SmartCanteenAPI.getVendorMenu();
      renderTable();
    } catch (error) {
      foodTableBody.innerHTML = `<tr><td colspan="5">${escapeHTML(error.message || "Could not load items")}</td></tr>`;
    }
  }

  async function updatePrice(itemId, price) {
    try {
      await window.SmartCanteenAPI.updateVendorMenuItem(itemId, { price });
      await loadVendorMenu();
    } catch (_error) {
      // ignore for now
    }
  }

  async function updateAvailability(itemId, isAvailable) {
    try {
      await window.SmartCanteenAPI.updateVendorMenuItem(itemId, { isAvailable });
      await loadVendorMenu();
    } catch (_error) {
      // ignore for now
    }
  }

  function bindRowEvents() {
    foodTableBody.querySelectorAll("tr[data-item-id]").forEach((row) => {
      const itemId = Number(row.dataset.itemId || 0);
      const toggle = row.querySelector('input[type="checkbox"]');
      const updateBtn = row.querySelector('button[data-action="update-price"]');
      const priceInput = row.querySelector(".price-input");

      if (toggle) {
        toggle.addEventListener("change", () => {
          updateAvailability(itemId, toggle.checked);
        });
      }

      if (updateBtn) {
        updateBtn.addEventListener("click", () => {
          const value = Number(priceInput.value || 0);
          if (value > 0) {
            updatePrice(itemId, value);
          }
        });
      }
    });
  }

  function renderTable() {
    if (!vendorItems.length) {
      foodTableBody.innerHTML = `<tr><td colspan="5">No menu item found. Add your first item.</td></tr>`;
      return;
    }

    foodTableBody.innerHTML = vendorItems.map((item) => {
      const available = Boolean(item.isAvailable);
      return `
        <tr data-item-id="${item.id}">
          <td>
            <span class="food-name-cell">${escapeHTML(item.name)}</span>
            <span class="vendor-note">Category: ${escapeHTML(item.category || "other")}</span>
          </td>
          <td><span class="current-price">${Number(item.price || 0).toFixed(0)}</span></td>
          <td><span class="status-label ${available ? "available" : "unavailable"}">${available ? "Available" : "Unavailable"}</span></td>
          <td>
            <input class="price-input" type="number" min="1" value="${Number(item.price || 0).toFixed(0)}">
            <button class="btn" data-action="update-price" type="button">Update</button>
          </td>
          <td>
            <label class="switch">
              <input type="checkbox" ${available ? "checked" : ""}>
              <span class="slider"></span>
            </label>
          </td>
        </tr>
      `;
    }).join("");

    bindRowEvents();
  }

  async function bootstrap() {
    await window.SmartCanteenAPI.ensureSession();
    const session = window.SmartCanteenAPI.requireRole(["vendor"], ROLE_ROUTES);
    if (!session) return;

    addFoodBtn.addEventListener("click", () => {
      addFoodForm.classList.toggle("active");
    });

    addFoodForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const name = newFoodName.value.trim();
      const price = Number(newFoodPrice.value || 0);
      if (!name || price <= 0) return;

      try {
        await window.SmartCanteenAPI.saveVendorMenuItem({ name, price, category: "other" });
        addFoodForm.reset();
        addFoodForm.classList.remove("active");
        await loadVendorMenu();
      } catch (_error) {
        // ignore for now
      }
    });

    await loadVendorMenu();
  }

  bootstrap();
})();
