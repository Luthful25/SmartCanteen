(function menuPage() {
  const ROLE_ROUTES = {
    student: "home.html",
    faculty: "home.html",
    vendor: "vendor-dasboard.html",
    admin: "admin-panel.html"
  };

  const chips = document.querySelectorAll(".chip");
  const menuGrid = document.getElementById("menuGrid");
  const cartLink = document.querySelector(".cart-link");

  let allItems = [];
  let currentCategory = "all";

  function escapeHTML(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fallbackImage() {
    return "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 180'%3E%3Crect width='320' height='180' fill='%23e6f1f8'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23638295' font-family='Arial' font-size='18'%3EFood image%3C/text%3E%3C/svg%3E";
  }

  function itemsForCategory(category) {
    if (!category || category === "all") {
      return allItems;
    }
    return allItems.filter((item) => String(item.category || "").toLowerCase() === category);
  }

  async function refreshCartCount() {
    try {
      const cart = await window.SmartCanteenAPI.getCart();
      const count = (cart.items || []).reduce((sum, item) => sum + Number(item.qty || 0), 0);
      if (cartLink) {
        cartLink.textContent = `Cart ${count}`;
      }
    } catch (_error) {
      if (cartLink) {
        cartLink.textContent = "Cart 0";
      }
    }
  }

  async function addToCart(menuItemId, button) {
    try {
      await window.SmartCanteenAPI.addCartItem(menuItemId, 1);
      await refreshCartCount();
      button.classList.add("added");
      button.textContent = "Added";
      setTimeout(() => {
        button.classList.remove("added");
        button.textContent = "Add to Cart";
      }, 900);
    } catch (error) {
      button.textContent = "Try again";
      setTimeout(() => {
        button.textContent = "Add to Cart";
      }, 1100);
    }
  }

  function bindAddButtons() {
    menuGrid.querySelectorAll(".add-btn[data-menu-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const menuId = Number(button.dataset.menuId || 0);
        if (!menuId) return;
        addToCart(menuId, button);
      });
    });

    menuGrid.querySelectorAll(".food-image").forEach((image) => {
      image.addEventListener("error", () => {
        image.src = fallbackImage();
      });
    });
  }

  function renderMenu() {
    const items = itemsForCategory(currentCategory);

    if (!items.length) {
      menuGrid.innerHTML = `<p class="food-empty">No items found in this category.</p>`;
      return;
    }

    menuGrid.innerHTML = items.map((item) => {
      const safeName = escapeHTML(item.name);
      const safeVendor = escapeHTML(item.vendor || "Unknown Vendor");
      return `
        <article class="card food-card fade-in" data-category="${escapeHTML(item.category || "other")}">
          <img class="food-image" src="${item.image || fallbackImage()}" alt="${safeName}">
          <div class="food-body">
            <h3 class="food-name">${safeName}</h3>
            <p class="food-vendor">Vendor: ${safeVendor}</p>
            <div class="food-row">
              <p class="price">BDT ${Number(item.price || 0)}</p>
              <button class="add-btn" data-menu-id="${item.id}" type="button">Add to Cart</button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    bindAddButtons();
  }

  async function loadMenu() {
    try {
      allItems = await window.SmartCanteenAPI.getMenu({});
      renderMenu();
    } catch (error) {
      menuGrid.innerHTML = `<p class="food-empty">${escapeHTML(error.message || "Could not load menu")}</p>`;
    }
  }

  async function bootstrap() {
    await window.SmartCanteenAPI.ensureSession();
    const session = window.SmartCanteenAPI.requireRole(["student", "faculty"], ROLE_ROUTES);
    if (!session) return;

    chips.forEach((chip) => {
      chip.addEventListener("click", () => {
        chips.forEach((item) => item.classList.remove("active"));
        chip.classList.add("active");
        currentCategory = String(chip.dataset.category || "all").toLowerCase();
        renderMenu();
      });
    });

    await loadMenu();
    await refreshCartCount();
  }

  bootstrap();
})();
