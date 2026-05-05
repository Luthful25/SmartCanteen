(function initSmartCanteenAPI() {
  const AUTH_KEY = "smartCanteenAuth";
  const LEGACY_SESSION_KEY = "smartCanteenSession";

  function toJsonSafe(text) {
    try {
      return JSON.parse(text);
    } catch (_error) {
      return null;
    }
  }

  function readAuth() {
    const parsed = toJsonSafe(localStorage.getItem(AUTH_KEY) || "");
    if (!parsed || typeof parsed !== "object") {
      return { token: "", user: null };
    }
    return {
      token: String(parsed.token || ""),
      user: parsed.user || null
    };
  }

  function writeAuth(token, user) {
    const payload = { token: String(token || ""), user: user || null };
    localStorage.setItem(AUTH_KEY, JSON.stringify(payload));

    if (user) {
      localStorage.setItem(
        LEGACY_SESSION_KEY,
        JSON.stringify({
          userId: user.userId,
          role: user.role,
          name: user.name,
          wallet: Number(user.wallet || 0),
          createdAt: user.createdAt
        })
      );
    }
  }

  function clearAuth() {
    localStorage.removeItem(AUTH_KEY);
    localStorage.removeItem(LEGACY_SESSION_KEY);
  }

  function getToken() {
    return readAuth().token;
  }

  function getSession() {
    const auth = readAuth();
    if (auth.user) {
      return auth.user;
    }

    return toJsonSafe(localStorage.getItem(LEGACY_SESSION_KEY) || "") || null;
  }

  async function request(path, options) {
    const token = getToken();
    const headers = Object.assign({}, options && options.headers ? options.headers : {});

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    if (options && options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetch(path, Object.assign({}, options || {}, { headers }));
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await response.json()
      : { message: await response.text() };

    if (!response.ok) {
      const message = payload && payload.message ? payload.message : `Request failed (${response.status})`;
      throw new Error(message);
    }

    return payload;
  }

  async function login(credentials) {
    const payload = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials)
    });
    writeAuth(payload.token, payload.user);
    return payload.user;
  }

  async function register(data) {
    const payload = await request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(data)
    });
    writeAuth(payload.token, payload.user);
    return payload.user;
  }

  async function getMe() {
    const payload = await request("/api/auth/me", { method: "GET" });
    const auth = readAuth();
    writeAuth(auth.token, payload.user);
    return payload.user;
  }

  async function updateProfile(data) {
    const payload = await request("/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify(data)
    });
    const auth = readAuth();
    writeAuth(auth.token, payload.user);
    return payload.user;
  }

  async function ensureSession() {
    const auth = readAuth();
    if (!auth.token) {
      return null;
    }

    try {
      return await getMe();
    } catch (_error) {
      clearAuth();
      return null;
    }
  }

  function requireRole(allowedRoles, roleRoutes) {
    const session = getSession();

    if (!session || !session.role) {
      window.location.href = "index.html";
      return null;
    }

    if (!allowedRoles.includes(session.role)) {
      window.location.href = roleRoutes[session.role] || "index.html";
      return null;
    }

    return session;
  }

  async function getMenu(params) {
    const query = new URLSearchParams();
    if (params && params.search) query.set("search", params.search);
    if (params && params.category) query.set("category", params.category);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    const payload = await request(`/api/menu${suffix}`, { method: "GET" });
    return payload.items || [];
  }

  async function getCart() {
    return request("/api/cart", { method: "GET" });
  }

  async function addCartItem(menuItemId, qty) {
    return request("/api/cart/items", {
      method: "POST",
      body: JSON.stringify({ menuItemId, qty: qty || 1 })
    });
  }

  async function updateCartItem(menuItemId, qty) {
    return request(`/api/cart/items/${menuItemId}`, {
      method: "PATCH",
      body: JSON.stringify({ qty })
    });
  }

  async function removeCartItem(menuItemId) {
    return request(`/api/cart/items/${menuItemId}`, { method: "DELETE" });
  }

  async function addMoney(amount, gateway, reference) {
    const payload = await request("/api/wallet/add", {
      method: "POST",
      body: JSON.stringify({ amount, gateway, reference })
    });
    const auth = readAuth();
    writeAuth(auth.token, payload.user);
    return payload.user;
  }

  async function checkout(paymentMethod, slotTime) {
    return request("/api/orders/checkout", {
      method: "POST",
      body: JSON.stringify({ paymentMethod, slotTime })
    });
  }

  async function getMyOrders() {
    const payload = await request("/api/orders/me", { method: "GET" });
    return payload.orders || [];
  }

  async function saveReview(rating, comment) {
    return request("/api/reviews", {
      method: "POST",
      body: JSON.stringify({ rating, comment })
    });
  }

  async function getMyReviews(limit) {
    const payload = await request(`/api/reviews/me?limit=${Number(limit || 4)}`, { method: "GET" });
    return payload.reviews || [];
  }

  async function getNextDayVotes() {
    return request("/api/votes/next-day", { method: "GET" });
  }

  async function voteNextDay(optionId) {
    return request("/api/votes/next-day", {
      method: "POST",
      body: JSON.stringify({ optionId })
    });
  }

  async function getVendorDashboard() {
    return request("/api/vendor/dashboard", { method: "GET" });
  }

  async function getVendorMenu() {
    const payload = await request("/api/vendor/menu", { method: "GET" });
    return payload.items || [];
  }

  async function saveVendorMenuItem(item) {
    return request("/api/vendor/menu", {
      method: "POST",
      body: JSON.stringify(item)
    });
  }

  async function updateVendorMenuItem(id, patch) {
    return request(`/api/vendor/menu/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch)
    });
  }

  async function getVendorOrders() {
    const payload = await request("/api/vendor/orders", { method: "GET" });
    return payload.orders || [];
  }

  async function setVendorOrderStatus(orderId, status) {
    return request(`/api/vendor/orders/${orderId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status })
    });
  }

  async function getVendorInventory() {
    const payload = await request("/api/vendor/inventory", { method: "GET" });
    return payload.items || [];
  }

  async function upsertVendorInventory(payload) {
    return request("/api/vendor/inventory", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  async function restockVendorInventory(id, amount) {
    return request(`/api/vendor/inventory/${id}/restock`, {
      method: "POST",
      body: JSON.stringify({ amount })
    });
  }

  async function getAdminDashboard() {
    return request("/api/admin/dashboard", { method: "GET" });
  }

  async function getAdminPolicy() {
    return request("/api/admin/policy", { method: "GET" });
  }

  async function updateAdminPolicy(policy) {
    return request("/api/admin/policy", {
      method: "PUT",
      body: JSON.stringify(policy)
    });
  }

  window.SmartCanteenAPI = {
    clearAuth,
    ensureSession,
    getSession,
    login,
    register,
    request,
    requireRole,
    updateProfile,
    getMenu,
    getCart,
    addCartItem,
    updateCartItem,
    removeCartItem,
    addMoney,
    checkout,
    getMyOrders,
    saveReview,
    getMyReviews,
    getNextDayVotes,
    voteNextDay,
    getVendorDashboard,
    getVendorMenu,
    saveVendorMenuItem,
    updateVendorMenuItem,
    getVendorOrders,
    setVendorOrderStatus,
    getVendorInventory,
    upsertVendorInventory,
    restockVendorInventory,
    getAdminDashboard,
    getAdminPolicy,
    updateAdminPolicy
  };
})();
