const express = require("express");
const bcrypt = require("bcryptjs");
const pool = require("../db/pool");
const { requireAuth } = require("../middleware/auth");
const { signToken, toPublicUser } = require("../utils/authToken");

const router = express.Router();
const ROLES = new Set(["student", "faculty", "vendor", "admin"]);

function normalizeName(input) {
  return String(input || "")
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

async function ensureVendorProfile(userRecord) {
  if (userRecord.role !== "vendor") {
    return;
  }

  await pool.query(
    `INSERT INTO vendors (user_ref, shop_name, description)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE
      shop_name = VALUES(shop_name),
      description = VALUES(description)`,
    [userRecord.id, userRecord.full_name, "Vendor account"]
  );
}

router.post("/register", async (req, res) => {
  try {
    const userId = String(req.body.userId || "").trim();
    const password = String(req.body.password || "");
    const role = String(req.body.role || "").trim().toLowerCase();
    const displayName = normalizeName(req.body.name || userId);

    if (userId.length < 3) {
      return res.status(400).json({ message: "User ID must be at least 3 characters." });
    }

    if (password.length < 4) {
      return res.status(400).json({ message: "Password must be at least 4 characters." });
    }

    if (!ROLES.has(role)) {
      return res.status(400).json({ message: "Invalid role selected." });
    }

    const walletBalance = role === "student" || role === "faculty" ? 500 : 0;
    const passwordHash = await bcrypt.hash(password, 10);

    await pool.query(
      `INSERT INTO users (user_id, role, full_name, password_hash, wallet_balance)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, role, displayName, passwordHash, walletBalance]
    );

    const [rows] = await pool.query(
      `SELECT id, user_id, role, full_name, wallet_balance, created_at
       FROM users
       WHERE user_id = ? AND role = ?
       LIMIT 1`,
      [userId, role]
    );

    const user = rows[0];
    await ensureVendorProfile(user);

    const publicUser = toPublicUser(user);
    const token = signToken(publicUser);
    return res.status(201).json({
      message: "Account created successfully.",
      token,
      user: publicUser
    });
  } catch (error) {
    if (error && error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "This user already exists for the selected role." });
    }

    return res.status(500).json({ message: "Failed to register account." });
  }
});

router.post("/login", async (req, res) => {
  try {
    const userId = String(req.body.userId || "").trim();
    const password = String(req.body.password || "");
    const role = String(req.body.role || "").trim().toLowerCase();

    const [rows] = await pool.query(
      `SELECT id, user_id, role, full_name, wallet_balance, created_at, password_hash
       FROM users
       WHERE user_id = ? AND role = ?
       LIMIT 1`,
      [userId, role]
    );

    if (!rows.length) {
      return res.status(401).json({ message: "Invalid user ID, password, or role." });
    }

    const account = rows[0];
    const isValid = await bcrypt.compare(password, account.password_hash);
    if (!isValid) {
      return res.status(401).json({ message: "Invalid user ID, password, or role." });
    }

    const publicUser = toPublicUser(account);
    const token = signToken(publicUser);
    return res.json({ token, user: publicUser });
  } catch (error) {
    return res.status(500).json({ message: "Login failed." });
  }
});

router.get("/me", requireAuth, async (req, res) => {
  return res.json({ user: req.user });
});

router.patch("/me", requireAuth, async (req, res) => {
  try {
    const name = normalizeName(req.body.name);
    if (!name) {
      return res.status(400).json({ message: "Name is required." });
    }

    await pool.query(`UPDATE users SET full_name = ? WHERE id = ?`, [name, req.user.id]);

    if (req.user.role === "vendor") {
      await pool.query(`UPDATE vendors SET shop_name = ? WHERE user_ref = ?`, [name, req.user.id]);
    }

    const [rows] = await pool.query(
      `SELECT id, user_id, role, full_name, wallet_balance, created_at
       FROM users
       WHERE id = ? LIMIT 1`,
      [req.user.id]
    );

    return res.json({ user: toPublicUser(rows[0]) });
  } catch (error) {
    return res.status(500).json({ message: "Could not update profile." });
  }
});

router.post("/logout", (_req, res) => {
  return res.json({ message: "Logged out." });
});

module.exports = router;
