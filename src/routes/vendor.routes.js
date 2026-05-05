const express = require("express");
const pool = require("../db/pool");
const { requireAuth, allowRoles } = require("../middleware/auth");

const router = express.Router();
const STATUS_FLOW = ["new", "preparing", "ready", "completed"];

router.use(requireAuth, allowRoles("vendor"));

async function findVendorIdByUserId(userId) {
  const [rows] = await pool.query(
    `SELECT id, shop_name
     FROM vendors
     WHERE user_ref = ?
     LIMIT 1`,
    [userId]
  );

  return rows.length ? rows[0] : null;
}

function toMoney(value) {
  return Number(Number(value || 0).toFixed(2));
}

router.get("/dashboard", async (req, res) => {
  try {
    const vendor = await findVendorIdByUserId(req.user.id);
    if (!vendor) {
      return res.status(404).json({ message: "Vendor profile not found." });
    }

    const vendorId = vendor.id;

    const [metricRows] = await pool.query(
      `SELECT
         COUNT(*) AS total_orders,
         SUM(CASE WHEN status IN ('new', 'preparing') THEN 1 ELSE 0 END) AS pending_orders,
         COALESCE(SUM(total_amount), 0) AS total_revenue,
         COALESCE(AVG(TIMESTAMPDIFF(MINUTE, placed_at, updated_at)), 0) AS avg_prep_time
       FROM orders
       WHERE vendor_id = ? AND DATE(placed_at) = CURDATE()`,
      [vendorId]
    );

    const metrics = metricRows[0] || {};

    const [topRows] = await pool.query(
      `SELECT
         oi.item_name,
         SUM(oi.quantity) AS total_sales
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       WHERE o.vendor_id = ?
       GROUP BY oi.item_name
       ORDER BY total_sales DESC
       LIMIT 5`,
      [vendorId]
    );

    return res.json({
      shopName: vendor.shop_name,
      summary: {
        orders: Number(metrics.total_orders || 0),
        pending: Number(metrics.pending_orders || 0),
        revenue: toMoney(metrics.total_revenue || 0),
        prepTime: Number(Number(metrics.avg_prep_time || 0).toFixed(1))
      },
      topItems: topRows.map((row, idx) => ({
        name: row.item_name,
        sales: Number(row.total_sales || 0),
        tone: idx < 2 ? "ok" : "warn"
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not load vendor dashboard." });
  }
});

router.get("/menu", async (req, res) => {
  try {
    const vendor = await findVendorIdByUserId(req.user.id);
    if (!vendor) {
      return res.status(404).json({ message: "Vendor profile not found." });
    }

    const [rows] = await pool.query(
      `SELECT id, name, category, price, is_available
       FROM menu_items
       WHERE vendor_id = ?
       ORDER BY updated_at DESC`,
      [vendor.id]
    );

    return res.json({
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        category: row.category,
        price: toMoney(row.price),
        isAvailable: Boolean(row.is_available)
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not load vendor menu." });
  }
});

router.post("/menu", async (req, res) => {
  try {
    const vendor = await findVendorIdByUserId(req.user.id);
    if (!vendor) {
      return res.status(404).json({ message: "Vendor profile not found." });
    }

    const name = String(req.body.name || "").trim();
    const category = String(req.body.category || "other").trim().toLowerCase();
    const price = Number(req.body.price || 0);

    if (!name) {
      return res.status(400).json({ message: "Food name is required." });
    }

    if (!Number.isFinite(price) || price <= 0) {
      return res.status(400).json({ message: "Price must be greater than 0." });
    }

    await pool.query(
      `INSERT INTO menu_items (vendor_id, category, name, description, price, image_url, is_available)
       VALUES (?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
        category = VALUES(category),
        description = VALUES(description),
        price = VALUES(price),
        is_available = 1,
        updated_at = CURRENT_TIMESTAMP`,
      [vendor.id, category, name, req.body.description || null, price, req.body.image || null]
    );

    return res.status(201).json({ message: "Food item saved." });
  } catch (error) {
    return res.status(500).json({ message: "Could not save food item." });
  }
});

router.patch("/menu/:id", async (req, res) => {
  try {
    const vendor = await findVendorIdByUserId(req.user.id);
    if (!vendor) {
      return res.status(404).json({ message: "Vendor profile not found." });
    }

    const itemId = Number(req.params.id || 0);
    const nextPrice = req.body.price;
    const nextAvailability = req.body.isAvailable;

    if (!Number.isFinite(itemId) || itemId <= 0) {
      return res.status(400).json({ message: "Invalid menu item id." });
    }

    const updates = [];
    const params = [];

    if (nextPrice !== undefined) {
      const numericPrice = Number(nextPrice);
      if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
        return res.status(400).json({ message: "Price must be greater than 0." });
      }
      updates.push("price = ?");
      params.push(numericPrice);
    }

    if (nextAvailability !== undefined) {
      updates.push("is_available = ?");
      params.push(nextAvailability ? 1 : 0);
    }

    if (!updates.length) {
      return res.status(400).json({ message: "No updates were provided." });
    }

    params.push(itemId, vendor.id);

    const [result] = await pool.query(
      `UPDATE menu_items
       SET ${updates.join(", ")}, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND vendor_id = ?`,
      params
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Menu item not found for this vendor." });
    }

    return res.json({ message: "Menu item updated." });
  } catch (error) {
    return res.status(500).json({ message: "Could not update menu item." });
  }
});

router.get("/orders", async (req, res) => {
  try {
    const vendor = await findVendorIdByUserId(req.user.id);
    if (!vendor) {
      return res.status(404).json({ message: "Vendor profile not found." });
    }

    const [rows] = await pool.query(
      `SELECT
        o.id,
        o.order_code,
        o.status,
        o.placed_at,
        o.total_amount,
        GROUP_CONCAT(CONCAT(oi.quantity, 'x ', oi.item_name) ORDER BY oi.id SEPARATOR ', ') AS item_text
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.vendor_id = ?
       GROUP BY o.id
       ORDER BY o.placed_at DESC
       LIMIT 40`,
      [vendor.id]
    );

    return res.json({
      orders: rows.map((row) => ({
        id: row.id,
        code: row.order_code,
        status: row.status,
        total: toMoney(row.total_amount),
        placedAt: row.placed_at,
        items: row.item_text || ""
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not load vendor orders." });
  }
});

router.patch("/orders/:id/status", async (req, res) => {
  try {
    const vendor = await findVendorIdByUserId(req.user.id);
    if (!vendor) {
      return res.status(404).json({ message: "Vendor profile not found." });
    }

    const orderId = Number(req.params.id || 0);
    const nextStatus = String(req.body.status || "").trim().toLowerCase();

    if (!Number.isFinite(orderId) || orderId <= 0) {
      return res.status(400).json({ message: "Invalid order id." });
    }

    if (!STATUS_FLOW.includes(nextStatus)) {
      return res.status(400).json({ message: "Invalid status." });
    }

    const [rows] = await pool.query(
      `SELECT status
       FROM orders
       WHERE id = ? AND vendor_id = ?
       LIMIT 1`,
      [orderId, vendor.id]
    );

    if (!rows.length) {
      return res.status(404).json({ message: "Order not found." });
    }

    const currentIndex = STATUS_FLOW.indexOf(rows[0].status);
    const nextIndex = STATUS_FLOW.indexOf(nextStatus);

    if (Math.abs(nextIndex - currentIndex) > 1) {
      return res.status(400).json({ message: "Status change is too large. Move one step at a time." });
    }

    await pool.query(
      `UPDATE orders
       SET status = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND vendor_id = ?`,
      [nextStatus, orderId, vendor.id]
    );

    return res.json({ message: "Order status updated." });
  } catch (error) {
    return res.status(500).json({ message: "Could not update order status." });
  }
});

router.get("/inventory", async (req, res) => {
  try {
    const vendor = await findVendorIdByUserId(req.user.id);
    if (!vendor) {
      return res.status(404).json({ message: "Vendor profile not found." });
    }

    const [rows] = await pool.query(
      `SELECT id, item_name, quantity, unit_label
       FROM inventory_items
       WHERE vendor_id = ?
       ORDER BY item_name ASC`,
      [vendor.id]
    );

    return res.json({
      items: rows.map((row) => ({
        id: row.id,
        name: row.item_name,
        quantity: Number(row.quantity),
        unit: row.unit_label
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not load inventory." });
  }
});

router.post("/inventory", async (req, res) => {
  try {
    const vendor = await findVendorIdByUserId(req.user.id);
    if (!vendor) {
      return res.status(404).json({ message: "Vendor profile not found." });
    }

    const name = String(req.body.name || "").trim();
    const quantity = Math.max(0, Number(req.body.quantity || 0));
    const unit = String(req.body.unit || "units").trim() || "units";

    if (!name) {
      return res.status(400).json({ message: "Ingredient name is required." });
    }

    await pool.query(
      `INSERT INTO inventory_items (vendor_id, item_name, quantity, unit_label)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        quantity = VALUES(quantity),
        unit_label = VALUES(unit_label),
        updated_at = CURRENT_TIMESTAMP`,
      [vendor.id, name, quantity, unit]
    );

    return res.status(201).json({ message: "Inventory updated." });
  } catch (error) {
    return res.status(500).json({ message: "Could not update inventory." });
  }
});

router.post("/inventory/:id/restock", async (req, res) => {
  try {
    const vendor = await findVendorIdByUserId(req.user.id);
    if (!vendor) {
      return res.status(404).json({ message: "Vendor profile not found." });
    }

    const inventoryId = Number(req.params.id || 0);
    const amount = Math.max(1, Number(req.body.amount || 10));

    if (!Number.isFinite(inventoryId) || inventoryId <= 0) {
      return res.status(400).json({ message: "Invalid inventory id." });
    }

    const [result] = await pool.query(
      `UPDATE inventory_items
       SET quantity = quantity + ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND vendor_id = ?`,
      [amount, inventoryId, vendor.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Inventory item not found." });
    }

    return res.json({ message: "Inventory restocked." });
  } catch (error) {
    return res.status(500).json({ message: "Could not restock inventory item." });
  }
});

module.exports = router;
