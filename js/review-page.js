(function reviewPage() {
  const ROLE_ROUTES = {
    student: "home.html",
    faculty: "home.html",
    vendor: "vendor-dasboard.html",
    admin: "admin-panel.html"
  };

  const profileName = document.getElementById("profileName");
  const profileUserId = document.getElementById("profileUserId");
  const profileRole = document.getElementById("profileRole");
  const avatarBadge = document.getElementById("avatarBadge");
  const walletValue = document.getElementById("walletValue");
  const memberSince = document.getElementById("memberSince");
  const profileNotice = document.getElementById("profileNotice");
  const ordersCount = document.getElementById("ordersCount");
  const cartCount = document.getElementById("cartCount");
  const reviewsCount = document.getElementById("reviewsCount");
  const reviewsList = document.getElementById("reviewsList");
  const logoutBtn = document.getElementById("logoutBtn");
  const editBtn = document.getElementById("editBtn");
  const notifyToggleBtn = document.getElementById("notifyToggleBtn");
  const notifyState = document.getElementById("notifyState");
  const routeButtons = document.querySelectorAll(".menu-item[data-target]");
  const mobileShell = document.querySelector(".mobile-shell");
  const topbar = document.querySelector(".topbar");
  const pageContent = document.querySelector(".page-content");
  const bottomNav = document.querySelector(".bottom-nav");

  const NOTIFY_KEY = "smartCanteenNotificationEnabled";

  function escapeHTML(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatRole(role) {
    if (!role) return "Student";
    return role.charAt(0).toUpperCase() + role.slice(1);
  }

  function formatDate(isoDate) {
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return "May 2026";
    return date.toLocaleDateString("en-US", { year: "numeric", month: "short" });
  }

  function relativeDate(isoDate) {
    const value = new Date(isoDate);
    if (Number.isNaN(value.getTime())) return "Unknown";

    const now = new Date();
    const delta = now.getTime() - value.getTime();
    const day = 24 * 60 * 60 * 1000;

    if (delta < day) return "Today";
    if (delta < 2 * day) return "Yesterday";
    return `${Math.floor(delta / day)} days ago`;
  }

  function reviewLabel(rating) {
    if (rating <= 1) return "Needs improvement";
    if (rating === 2) return "Fair";
    if (rating === 3) return "Good";
    if (rating === 4) return "Very good";
    return "Excellent";
  }

  function renderProfile(session) {
    const displayName = session.name || "Student";
    const firstChar = (displayName[0] || "S").toUpperCase();

    profileName.textContent = displayName;
    profileUserId.textContent = `ID: ${session.userId || "student"}`;
    profileRole.textContent = formatRole(session.role);
    avatarBadge.textContent = firstChar;
    walletValue.textContent = `BDT ${Number(session.wallet || 0).toFixed(0)}`;
    memberSince.textContent = formatDate(session.createdAt);
    profileNotice.textContent = "Your profile is synced from backend.";
  }

  function initNotificationPreference() {
    const raw = localStorage.getItem(NOTIFY_KEY);
    const enabled = raw === null ? true : raw === "true";
    notifyState.textContent = enabled ? "Enabled" : "Disabled";
    notifyToggleBtn.dataset.enabled = String(enabled);
  }

  function toggleNotifications() {
    const current = notifyToggleBtn.dataset.enabled === "true";
    const next = !current;
    localStorage.setItem(NOTIFY_KEY, String(next));
    notifyToggleBtn.dataset.enabled = String(next);
    notifyState.textContent = next ? "Enabled" : "Disabled";
    profileNotice.textContent = next
      ? "Notifications are enabled for your account."
      : "Notifications are currently disabled.";
  }

  function syncScrollableArea() {
    if (!mobileShell || !topbar || !pageContent || !bottomNav) return;
    const availableHeight = mobileShell.clientHeight - topbar.offsetHeight - bottomNav.offsetHeight;
    if (availableHeight > 120) {
      pageContent.style.height = `${availableHeight}px`;
    }
  }

  async function renderStats() {
    try {
      const [cart, reviews, orders] = await Promise.all([
        window.SmartCanteenAPI.getCart(),
        window.SmartCanteenAPI.getMyReviews(4),
        window.SmartCanteenAPI.getMyOrders()
      ]);

      const totalCartItems = (cart.items || []).reduce((sum, item) => sum + Number(item.qty || 0), 0);
      cartCount.textContent = String(totalCartItems);
      reviewsCount.textContent = String((reviews || []).length);
      ordersCount.textContent = String((orders || []).length);

      renderReviews(reviews || []);
    } catch (error) {
      profileNotice.textContent = error.message || "Could not load profile stats.";
    }
  }

  function renderReviews(reviews) {
    if (!reviews.length) {
      reviewsList.innerHTML = `<p class="empty-note">No review yet. Add feedback from home quick review section.</p>`;
      return;
    }

    reviewsList.innerHTML = reviews.slice(0, 4).map((review) => {
      const rating = Number(review.rating || 0);
      const stars = "?".repeat(Math.max(1, Math.min(5, rating)));
      return `
        <article class="review-item">
          <div class="review-item-top">
            <strong>${stars} ${reviewLabel(rating)}</strong>
            <span>${relativeDate(review.createdAt)}</span>
          </div>
          <p>${escapeHTML(review.comment || "")}</p>
        </article>
      `;
    }).join("");
  }

  async function editProfileName() {
    const current = profileName.textContent.trim();
    const updated = window.prompt("Enter your display name", current);
    if (!updated) return;

    try {
      const user = await window.SmartCanteenAPI.updateProfile({ name: updated });
      renderProfile(user);
      profileNotice.textContent = "Profile updated successfully.";
    } catch (error) {
      profileNotice.textContent = error.message || "Could not update profile name.";
    }
  }

  async function bootstrap() {
    await window.SmartCanteenAPI.ensureSession();
    const session = window.SmartCanteenAPI.requireRole(["student", "faculty"], ROLE_ROUTES);
    if (!session) return;

    renderProfile(session);
    initNotificationPreference();
    syncScrollableArea();
    await renderStats();

    routeButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const target = button.dataset.target;
        if (target) {
          window.location.href = target;
        }
      });
    });

    editBtn.addEventListener("click", editProfileName);
    notifyToggleBtn.addEventListener("click", toggleNotifications);

    logoutBtn.addEventListener("click", () => {
      window.SmartCanteenAPI.clearAuth();
      window.location.href = "index.html";
    });

    window.addEventListener("resize", syncScrollableArea);
  }

  bootstrap();
})();
