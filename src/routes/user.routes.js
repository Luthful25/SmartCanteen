const express = require("express");
const pool = require("../db/pool");
const { requireAuth, allowRoles } = require("../middleware/auth");

const router = express.Router();

const STUDENT_ROLES = ["student", "faculty"];
const SERVICE_FEE = 10;

function toMoney(value) {
  return Number(Number(value || 0).toFixed(2));
}

function nextDayKey() {
  const target = new Date();
  target.setDate(target.getDate() + 1);
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, "0");
  const day = String(target.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function getCartPayload(userId) {
  const [rows] = await pool.query(
    `SELECT
      c.menu_item_id AS id,
      m.name,
      m.category,
      m.price,
      m.image_url AS image,
      v.shop_name AS vendor,
      c.quantity AS qty,
      m.vendor_id AS vendorId
    FROM cart_items c
    INNER JOIN menu_items m ON m.id = c.menu_item_id
    INNER JOIN vendors v ON v.id = m.vendor_id
    WHERE c.user_id = ?
    ORDER BY c.updated_at DESC`,
    [userId]
  );

  const items = rows.map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    vendor: row.vendor,
    price: toMoney(row.price),
    qty: Number(row.qty),
    image: row.image,
    vendorId: Number(row.vendorId)
  }));

  const subtotal = toMoney(items.reduce((sum, item) => sum + item.price * item.qty, 0));
  const total = toMoney(subtotal + SERVICE_FEE);

  return {
    items,
    summary: {
      subtotal,
      serviceFee: SERVICE_FEE,
      total
    }
  };
}

router.get("/menu", async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const category = String(req.query.category || "all").trim().toLowerCase();

    const where = ["m.is_available = 1"];
    const params = [];

    if (search) {
      where.push("LOWER(m.name) LIKE ?");
      params.push(`%${search.toLowerCase()}%`);
    }

    if (category && category !== "all") {
      where.push("LOWER(m.category) = ?");
      params.push(category);
    }

    const [rows] = await pool.query(
      `SELECT
        m.id,
        m.name,
        m.description,
        m.category,
        m.price,
        m.image_url AS image,
        v.shop_name AS vendor
       FROM menu_items m
       INNER JOIN vendors v ON v.id = m.vendor_id
       WHERE ${where.join(" AND ")}
       ORDER BY m.name ASC`,
      params
    );

    return res.json({
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        category: row.category,
        price: toMoney(row.price),
        image: row.image,
        vendor: row.vendor
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not load menu items." });
  }
});

router.get("/cart", requireAuth, allowRoles(...STUDENT_ROLES), async (req, res) => {
  try {
    const payload = await getCartPayload(req.user.id);
    return res.json(payload);
  } catch (error) {
    return res.status(500).json({ message: "Could not load cart." });
  }
});

router.post("/cart/items", requireAuth, allowRoles(...STUDENT_ROLES), async (req, res) => {
  try {
    const menuItemId = Number(req.body.menuItemId);
    const qty = Math.max(1, Number(req.body.qty || 1));

    if (!Number.isFinite(menuItemId) || menuItemId <= 0) {
      return res.status(400).json({ message: "Invalid menu item." });
    }

    const [itemRows] = await pool.query(
      `SELECT id FROM menu_items WHERE id = ? AND is_available = 1 LIMIT 1`,
      [menuItemId]
    );

    if (!itemRows.length) {
      return res.status(404).json({ message: "Menu item not found or unavailable." });
    }

    await pool.query(
      `INSERT INTO cart_items (user_id, menu_item_id, quantity)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
        quantity = quantity + VALUES(quantity),
        updated_at = CURRENT_TIMESTAMP`,
      [req.user.id, menuItemId, qty]
    );

    const payload = await getCartPayload(req.user.id);
    return res.status(201).json(payload);
  } catch (error) {
    return res.status(500).json({ message: "Could not add item to cart." });
  }
});

router.patch("/cart/items/:menuItemId", requireAuth, allowRoles(...STUDENT_ROLES), async (req, res) => {
  try {
    const menuItemId = Number(req.params.menuItemId);
    const qty = Number(req.body.qty || 0);

    if (!Number.isFinite(menuItemId) || menuItemId <= 0) {
      return res.status(400).json({ message: "Invalid menu item." });
    }

    if (qty <= 0) {
      await pool.query(`DELETE FROM cart_items WHERE user_id = ? AND menu_item_id = ?`, [req.user.id, menuItemId]);
    } else {
      await pool.query(
        `UPDATE cart_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND menu_item_id = ?`,
        [Math.floor(qty), req.user.id, menuItemId]
      );
    }

    const payload = await getCartPayload(req.user.id);
    return res.json(payload);
  } catch (error) {
    return res.status(500).json({ message: "Could not update cart item." });
  }
});

router.delete("/cart/items/:menuItemId", requireAuth, allowRoles(...STUDENT_ROLES), async (req, res) => {
  try {
    const menuItemId = Number(req.params.menuItemId);
    await pool.query(`DELETE FROM cart_items WHERE user_id = ? AND menu_item_id = ?`, [req.user.id, menuItemId]);
    const payload = await getCartPayload(req.user.id);
    return res.json(payload);
  } catch (error) {
    return res.status(500).json({ message: "Could not remove cart item." });
  }
});

router.post("/wallet/add", requireAuth, allowRoles(...STUDENT_ROLES), async (req, res) => {
  try {
    const amount = Number(req.body.amount || 0);
    const gateway = String(req.body.gateway || "wallet").trim().toLowerCase();
    const reference = String(req.body.reference || "").trim();

    if (!Number.isFinite(amount) || amount < 50) {
      return res.status(400).json({ message: "Minimum add amount is BDT 50." });
    }

    await pool.query(
      `UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?`,
      [amount, req.user.id]
    );

    await pool.query(
      `INSERT INTO wallet_transactions (user_id, tx_type, amount, method, reference_text)
       VALUES (?, 'credit', ?, ?, ?)`,
      [req.user.id, amount, gateway, reference || null]
    );

    const [rows] = await pool.query(
      `SELECT id, user_id, role, full_name, wallet_balance, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [req.user.id]
    );

    return res.json({
      user: {
        id: rows[0].id,
        userId: rows[0].user_id,
        role: rows[0].role,
        name: rows[0].full_name,
        wallet: toMoney(rows[0].wallet_balance),
        createdAt: rows[0].created_at
      }
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not add money." });
  }
});

router.post("/orders/checkout", requireAuth, allowRoles(...STUDENT_ROLES), async (req, res) => {
  const connection = await pool.getConnection();

  try {
    const paymentMethod = String(req.body.paymentMethod || "wallet").trim().toLowerCase();
    const slotTime = String(req.body.slotTime || "").trim() || null;

    const [cartRows] = await connection.query(
      `SELECT
        c.menu_item_id,
        c.quantity,
        m.name,
        m.price,
        m.vendor_id
       FROM cart_items c
       INNER JOIN menu_items m ON m.id = c.menu_item_id
       WHERE c.user_id = ?`,
      [req.user.id]
    );

    if (!cartRows.length) {
      connection.release();
      return res.status(400).json({ message: "Cart is empty." });
    }

    const vendorIds = [...new Set(cartRows.map((item) => Number(item.vendor_id)))];
    if (vendorIds.length !== 1) {
      connection.release();
      return res.status(400).json({ message: "Please checkout items from one vendor at a time." });
    }

    const subtotal = toMoney(cartRows.reduce((sum, row) => sum + Number(row.price) * Number(row.quantity), 0));
    const total = toMoney(subtotal + SERVICE_FEE);

    await connection.beginTransaction();

    const [walletRows] = await connection.query(
      `SELECT wallet_balance FROM users WHERE id = ? FOR UPDATE`,
      [req.user.id]
    );

    const currentWallet = toMoney(walletRows[0].wallet_balance);
    if (currentWallet < total) {
      await connection.rollback();
      connection.release();
      return res.status(400).json({ message: "Insufficient wallet balance." });
    }

    await connection.query(
      `UPDATE users SET wallet_balance = wallet_balance - ? WHERE id = ?`,
      [total, req.user.id]
    );

    const orderCode = `ORD-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
    const [orderInsert] = await connection.query(
      `INSERT INTO orders (order_code, student_id, vendor_id, status, payment_method, slot_time, total_amount)
       VALUES (?, ?, ?, 'new', ?, ?, ?)`,
      [orderCode, req.user.id, vendorIds[0], paymentMethod, slotTime, total]
    );

    const orderId = orderInsert.insertId;

    for (const row of cartRows) {
      const lineTotal = toMoney(Number(row.price) * Number(row.quantity));
      await connection.query(
        `INSERT INTO order_items (order_id, menu_item_id, item_name, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [orderId, row.menu_item_id, row.name, row.price, row.quantity, lineTotal]
      );
    }

    await connection.query(
      `INSERT INTO wallet_transactions (user_id, tx_type, amount, method, reference_text)
       VALUES (?, 'debit', ?, ?, ?)`,
      [req.user.id, total, paymentMethod, orderCode]
    );

    await connection.query(`DELETE FROM cart_items WHERE user_id = ?`, [req.user.id]);

    await connection.commit();

    return res.status(201).json({
      message: "Payment successful. Your order is confirmed.",
      order: {
        id: orderId,
        code: orderCode,
        status: "new",
        total
      }
    });
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      // ignore rollback error
    }

    return res.status(500).json({ message: "Checkout failed." });
  } finally {
    connection.release();
  }
});

router.get("/orders/me", requireAuth, allowRoles(...STUDENT_ROLES), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, order_code, status, total_amount, placed_at, slot_time
       FROM orders
       WHERE student_id = ?
       ORDER BY placed_at DESC
       LIMIT 25`,
      [req.user.id]
    );

    return res.json({
      orders: rows.map((row) => ({
        id: row.id,
        code: row.order_code,
        status: row.status,
        total: toMoney(row.total_amount),
        placedAt: row.placed_at,
        slotTime: row.slot_time
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not fetch order history." });
  }
});

router.get("/reviews/me", requireAuth, allowRoles(...STUDENT_ROLES), async (req, res) => {
  try {
    const limit = Math.max(1, Math.min(20, Number(req.query.limit || 4)));
    const [rows] = await pool.query(
      `SELECT rating, comment, created_at
       FROM reviews
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
      [req.user.id, limit]
    );

    return res.json({
      reviews: rows.map((row) => ({
        rating: Number(row.rating),
        comment: row.comment,
        createdAt: row.created_at
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not load reviews." });
  }
});

router.post("/reviews", requireAuth, allowRoles(...STUDENT_ROLES), async (req, res) => {
  try {
    const rating = Number(req.body.rating || 0);
    const comment = String(req.body.comment || "").trim();

    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: "Rating must be between 1 and 5." });
    }

    if (comment.length < 4) {
      return res.status(400).json({ message: "Please provide a short review comment." });
    }

    await pool.query(
      `INSERT INTO reviews (user_id, rating, comment)
       VALUES (?, ?, ?)`,
      [req.user.id, rating, comment]
    );

    return res.status(201).json({ message: "Review saved." });
  } catch (error) {
    return res.status(500).json({ message: "Could not save review." });
  }
});

router.get("/votes/next-day", requireAuth, allowRoles(...STUDENT_ROLES), async (req, res) => {
  try {
    const dayKey = nextDayKey();

    const [options] = await pool.query(
      `SELECT id, option_key, option_name, vendor_name
       FROM vote_options
       WHERE is_active = 1
       ORDER BY id ASC`
    );

    const [counts] = await pool.query(
      `SELECT option_id, COUNT(*) AS total_votes
       FROM next_day_votes
       WHERE day_key = ?
       GROUP BY option_id`,
      [dayKey]
    );

    const countMap = new Map(counts.map((entry) => [Number(entry.option_id), Number(entry.total_votes)]));

    const [userVoteRows] = await pool.query(
      `SELECT option_id
       FROM next_day_votes
       WHERE day_key = ? AND user_id = ?
       LIMIT 1`,
      [dayKey, req.user.id]
    );

    const selectedOptionId = userVoteRows.length ? Number(userVoteRows[0].option_id) : null;

    return res.json({
      dayKey,
      selectedOptionId,
      totalVotes: counts.reduce((sum, entry) => sum + Number(entry.total_votes), 0),
      options: options.map((row) => ({
        id: row.id,
        key: row.option_key,
        name: row.option_name,
        vendor: row.vendor_name,
        votes: countMap.get(Number(row.id)) || 0
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not load vote options." });
  }
});

router.post("/votes/next-day", requireAuth, allowRoles(...STUDENT_ROLES), async (req, res) => {
  try {
    const optionId = Number(req.body.optionId || 0);
    const dayKey = nextDayKey();

    if (!Number.isFinite(optionId) || optionId <= 0) {
      return res.status(400).json({ message: "Invalid vote option." });
    }

    const [optionRows] = await pool.query(
      `SELECT id FROM vote_options WHERE id = ? AND is_active = 1 LIMIT 1`,
      [optionId]
    );

    if (!optionRows.length) {
      return res.status(404).json({ message: "Vote option not found." });
    }

    await pool.query(
      `INSERT INTO next_day_votes (day_key, user_id, option_id)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
        option_id = VALUES(option_id),
        updated_at = CURRENT_TIMESTAMP`,
      [dayKey, req.user.id, optionId]
    );

    return res.json({ message: "Vote recorded." });
  } catch (error) {
    return res.status(500).json({ message: "Could not save vote." });
  }
});

module.exports = router;
