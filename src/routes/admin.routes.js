const express = require("express");
const pool = require("../db/pool");
const { requireAuth, allowRoles } = require("../middleware/auth");

const router = express.Router();

router.use(requireAuth, allowRoles("admin"));

function deriveCrowdLevel(orderCount) {
  if (orderCount < 200) {
    return { level: "Low", note: "Queue normal" };
  }
  if (orderCount < 600) {
    return { level: "Medium", note: "Queue stabilizing" };
  }
  return { level: "High", note: "Crowd peak" };
}

router.get("/dashboard", async (_req, res) => {
  try {
    const [[ordersRow]] = await pool.query(
      `SELECT COUNT(*) AS today_orders
       FROM orders
       WHERE DATE(placed_at) = CURDATE()`
    );

    const [[studentsRow]] = await pool.query(
      `SELECT COUNT(*) AS total_students
       FROM users
       WHERE role IN ('student', 'faculty')`
    );

    const [[vendorRow]] = await pool.query(
      `SELECT COUNT(*) AS active_vendors
       FROM vendors
       WHERE is_active = 1`
    );

    const crowd = deriveCrowdLevel(Number(ordersRow.today_orders || 0));

    return res.json({
      metrics: {
        totalOrdersToday: Number(ordersRow.today_orders || 0),
        totalStudents: Number(studentsRow.total_students || 0),
        activeVendors: Number(vendorRow.active_vendors || 0),
        crowdLevel: crowd.level,
        crowdNote: crowd.note
      }
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not load admin dashboard." });
  }
});

router.get("/policy", async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT booking_limit, no_show_penalty, seating_limit, grace_period, updated_at
       FROM admin_policies
       WHERE id = 1
       LIMIT 1`
    );

    if (!rows.length) {
      return res.status(404).json({ message: "Policy data not found." });
    }

    const policy = rows[0];
    return res.json({
      policy: {
        bookingLimit: Number(policy.booking_limit),
        noShowPenalty: Number(policy.no_show_penalty),
        seatingLimit: Number(policy.seating_limit),
        gracePeriod: Number(policy.grace_period),
        updatedAt: policy.updated_at
      }
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not load policy settings." });
  }
});

router.put("/policy", async (req, res) => {
  try {
    const bookingLimit = Number(req.body.bookingLimit);
    const noShowPenalty = Number(req.body.noShowPenalty);
    const seatingLimit = Number(req.body.seatingLimit);
    const gracePeriod = Number(req.body.gracePeriod);

    if (![bookingLimit, noShowPenalty, seatingLimit, gracePeriod].every(Number.isFinite)) {
      return res.status(400).json({ message: "Policy values must be valid numbers." });
    }

    await pool.query(
      `UPDATE admin_policies
       SET booking_limit = ?,
           no_show_penalty = ?,
           seating_limit = ?,
           grace_period = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 1`,
      [bookingLimit, noShowPenalty, seatingLimit, gracePeriod]
    );

    return res.json({ message: "Policy updated successfully." });
  } catch (error) {
    return res.status(500).json({ message: "Could not update policy." });
  }
});

module.exports = router;
