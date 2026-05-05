(function homePage() {
  const ROLE_ROUTES = {
    student: "home.html",
    faculty: "home.html",
    vendor: "vendor-dasboard.html",
    admin: "admin-panel.html"
  };

  const HOME_ALLOWED_ROLES = ["student", "faculty"];

  const imageFallback = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 180'%3E%3Crect width='320' height='180' fill='%23e6f1f8'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23638295' font-family='Arial' font-size='18'%3EFood image%3C/text%3E%3C/svg%3E";

  const comboSuggestion = {
    name: "AI Lunch Combo",
    items: ["Chicken Wrap", "French Fries", "Iced Tea"],
    price: 299,
    oldPrice: 360,
    description: "Suggested from your recent orders and today's canteen rush."
  };

  const crowdSlots = [35, 42, 56, 64, 78, 40];
  const notifications = [
    "Your meal slot starts in 20 minutes.",
    "Kitchen is less crowded now. Good time to place an order.",
    "Combo deal is live for the next 45 minutes."
  ];

  const userGreeting = document.getElementById("userGreeting");
  const greetingHint = document.getElementById("greetingHint");
  const walletAmount = document.getElementById("walletAmount");
  const searchInput = document.getElementById("searchInput");
  const searchHint = document.getElementById("searchHint");
  const seeAllBtn = document.getElementById("seeAllBtn");
  const foodTrack = document.getElementById("foodTrack");
  const comboTitle = document.getElementById("comboTitle");
  const comboDesc = document.getElementById("comboDesc");
  const comboList = document.getElementById("comboList");
  const comboPrice = document.getElementById("comboPrice");
  const comboAddBtn = document.getElementById("comboAddBtn");
  const crowdStatus = document.getElementById("crowdStatus");
  const crowdBars = document.getElementById("crowdBars");
  const notifyBtn = document.getElementById("notifyBtn");
  const cartCount = document.getElementById("cartCount");
  const actionButtons = document.querySelectorAll(".action-btn[data-target]");
  const navItems = document.querySelectorAll(".nav-item[data-target]");
  const quickStars = document.querySelectorAll(".star-pill");
  const quickReviewInput = document.getElementById("quickReviewInput");
  const quickReviewSubmit = document.getElementById("quickReviewSubmit");
  const quickReviewFeedback = document.getElementById("quickReviewFeedback");
  const voteDeadline = document.getElementById("voteDeadline");
  const voteOptions = document.getElementById("voteOptions");
  const voteTotal = document.getElementById("voteTotal");
  const voteFeedback = document.getElementById("voteFeedback");

  let quickRating = 0;
  let notificationIndex = 0;
  let currentMenu = [];

  function escapeHTML(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeUserName(userId) {
    if (!userId) return "Student";
    return String(userId)
      .replace(/[_-]+/g, " ")
      .trim()
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  function renderHeader(session) {
    const name = normalizeUserName(session.name || session.userId);
    userGreeting.textContent = `Hello, ${name} ??`;
    walletAmount.textContent = `BDT ${Number(session.wallet || 0).toFixed(0)}`;
    greetingHint.textContent = "Your lunch slot is open. Pre-order now to skip the line.";
  }

  function renderCombo() {
    comboTitle.textContent = comboSuggestion.name;
    comboDesc.textContent = comboSuggestion.description;
    comboList.innerHTML = comboSuggestion.items.map((item) => `<span class="combo-item">${escapeHTML(item)}</span>`).join("");
    comboPrice.innerHTML = `BDT ${comboSuggestion.price} <small>BDT ${comboSuggestion.oldPrice}</small>`;
  }

  function getCrowdLabel(value) {
    if (value <= 45) return { text: "Low Crowd", className: "" };
    if (value <= 70) return { text: "Medium Crowd", className: "med" };
    return { text: "High Crowd", className: "high" };
  }

  function renderCrowd() {
    const peak = Math.max.apply(null, crowdSlots);
    const peakLabel = getCrowdLabel(peak);
    crowdStatus.className = `status ${peakLabel.className}`;
    crowdStatus.innerHTML = `<span class="status-dot"></span>${peakLabel.text}`;

    crowdBars.innerHTML = crowdSlots.map((height) => {
      const level = getCrowdLabel(height).className;
      return `<div class="bar ${level}" style="height: ${height}%;"></div>`;
    }).join("");
  }

  async function refreshCartCount() {
    try {
      const cart = await window.SmartCanteenAPI.getCart();
      const count = (cart.items || []).reduce((sum, item) => sum + Number(item.qty || 0), 0);
      cartCount.textContent = String(count);
    } catch (_error) {
      cartCount.textContent = "0";
    }
  }

  async function addItemToCart(menuItemId, button) {
    try {
      await window.SmartCanteenAPI.addCartItem(menuItemId, 1);
      await refreshCartCount();

      const initialText = button.textContent;
      button.classList.add("added");
      button.textContent = "Added";
      setTimeout(() => {
        button.classList.remove("added");
        button.textContent = initialText;
      }, 900);
    } catch (error) {
      searchHint.textContent = error.message || "Could not add to cart.";
    }
  }

  function bindFoodButtons() {
    const addButtons = document.querySelectorAll(".add-btn[data-food-id]");
    const images = document.querySelectorAll(".food-image");

    images.forEach((image) => {
      image.addEventListener("error", () => {
        image.src = imageFallback;
      });
    });

    addButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const id = Number(button.dataset.foodId || 0);
        if (!id) return;
        addItemToCart(id, button);
      });
    });
  }

  function renderFoodCards(items, query) {
    const normalizedQuery = String(query || "").trim().toLowerCase();
    if (!items.length) {
      const safeQuery = escapeHTML(query || "");
      foodTrack.innerHTML = `<p class="food-empty">No item found for "${safeQuery}".</p>`;
      searchHint.textContent = "Try another keyword";
      return;
    }

    foodTrack.innerHTML = items.map((food) => {
      const safeName = escapeHTML(food.name);
      const safeVendor = escapeHTML(food.vendor || "Unknown Vendor");
      const image = food.image || imageFallback;
      return `
        <article class="food-card">
          <img class="food-image" src="${image}" alt="${safeName}" loading="lazy" decoding="async">
          <div class="food-body">
            <p class="food-name">${safeName}</p>
            <p class="food-vendor">Vendor: ${safeVendor}</p>
            <div class="food-row">
              <p class="price">BDT ${Number(food.price || 0)}</p>
              <button class="add-btn" data-food-id="${food.id}" type="button">Add</button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    searchHint.textContent = normalizedQuery
      ? `${items.length} item${items.length > 1 ? "s" : ""} found`
      : "Showing popular items";

    bindFoodButtons();
  }

  async function loadAndRenderFood(query) {
    try {
      currentMenu = await window.SmartCanteenAPI.getMenu({ search: query || "" });
      renderFoodCards(currentMenu, query);
    } catch (error) {
      foodTrack.innerHTML = `<p class="food-empty">${escapeHTML(error.message || "Could not load food list")}</p>`;
    }
  }

  function formatVoteLabel(dayKey) {
    const date = new Date(`${dayKey}T00:00:00`);
    if (Number.isNaN(date.getTime())) return dayKey;
    return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }

  async function renderVotingZone() {
    try {
      const voteData = await window.SmartCanteenAPI.getNextDayVotes();
      voteDeadline.textContent = `For ${formatVoteLabel(voteData.dayKey)}`;
      voteTotal.textContent = `${voteData.totalVotes} total vote${voteData.totalVotes === 1 ? "" : "s"}`;

      const selected = voteData.options.find((option) => option.id === voteData.selectedOptionId);
      voteFeedback.textContent = selected ? `Your vote: ${selected.name}` : "You have not voted yet.";

      voteOptions.innerHTML = voteData.options.map((option) => {
        const isSelected = voteData.selectedOptionId === option.id;
        return `
          <button class="vote-option ${isSelected ? "selected" : ""}" data-vote-option-id="${option.id}" type="button">
            <span class="vote-option-name">${escapeHTML(option.name)}</span>
            <span class="vote-option-vendor">Vendor: ${escapeHTML(option.vendor)}</span>
            <span class="vote-option-count">${option.votes} vote${option.votes === 1 ? "" : "s"}</span>
          </button>
        `;
      }).join("");

      voteOptions.querySelectorAll("[data-vote-option-id]").forEach((button) => {
        button.addEventListener("click", async () => {
          const optionId = Number(button.dataset.voteOptionId || 0);
          if (!optionId) return;

          try {
            await window.SmartCanteenAPI.voteNextDay(optionId);
            voteFeedback.textContent = "Vote recorded for tomorrow's menu.";
            await renderVotingZone();
          } catch (error) {
            voteFeedback.textContent = error.message || "Could not record vote.";
          }
        });
      });
    } catch (error) {
      voteFeedback.textContent = error.message || "Could not load voting section.";
    }
  }

  function routeToTarget(target) {
    if (!target) return;
    window.location.href = target;
  }

  async function submitQuickReview() {
    const comment = quickReviewInput.value.trim();

    if (quickRating === 0) {
      quickReviewFeedback.textContent = "Select a rating from 1 to 5 stars.";
      return;
    }

    if (comment.length < 4) {
      quickReviewFeedback.textContent = "Please write a short comment.";
      return;
    }

    try {
      await window.SmartCanteenAPI.saveReview(quickRating, comment);
      quickReviewFeedback.textContent = "Review saved. Thanks!";
      quickReviewInput.value = "";
      quickRating = 0;
      quickStars.forEach((star) => star.classList.remove("active"));
    } catch (error) {
      quickReviewFeedback.textContent = error.message || "Could not save review.";
    }
  }

  async function bootstrap() {
    await window.SmartCanteenAPI.ensureSession();
    const session = window.SmartCanteenAPI.requireRole(HOME_ALLOWED_ROLES, ROLE_ROUTES);
    if (!session) return;

    renderHeader(session);
    renderCombo();
    renderCrowd();
    await loadAndRenderFood("");
    await renderVotingZone();
    await refreshCartCount();

    comboAddBtn.addEventListener("click", async () => {
      if (!currentMenu.length) return;
      const candidate = currentMenu[0];
      await addItemToCart(candidate.id, comboAddBtn);
    });

    searchInput.addEventListener("input", (event) => {
      loadAndRenderFood(event.target.value);
    });

    searchInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
      }
    });

    seeAllBtn.addEventListener("click", () => {
      routeToTarget("menu.html");
    });

    notifyBtn.addEventListener("click", () => {
      greetingHint.textContent = notifications[notificationIndex % notifications.length];
      notificationIndex += 1;
    });

    actionButtons.forEach((button) => {
      button.addEventListener("click", () => {
        routeToTarget(button.dataset.target);
      });
    });

    navItems.forEach((item) => {
      item.addEventListener("click", () => {
        routeToTarget(item.dataset.target);
      });
    });

    quickStars.forEach((star) => {
      star.addEventListener("click", () => {
        quickRating = Number(star.dataset.rating);
        quickStars.forEach((entry) => {
          entry.classList.toggle("active", Number(entry.dataset.rating) <= quickRating);
        });
      });
    });

    quickReviewSubmit.addEventListener("click", submitQuickReview);
  }

  bootstrap();
})();
