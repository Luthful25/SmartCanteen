const pool = require("../db/pool");
const { verifyToken, toPublicUser } = require("../utils/authToken");

function getBearerToken(req) {
  const authHeader = req.headers.authorization || "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }

  const altToken = req.headers["x-session-token"];
  return typeof altToken === "string" ? altToken : "";
}

async function requireAuth(req, res, next) {
  const token = getBearerToken(req);
  if (!token) {
    return res.status(401).json({ message: "Authentication required." });
  }

  try {
    const payload = verifyToken(token);
    const [rows] = await pool.query(
      `SELECT id, user_id, role, full_name, wallet_balance, created_at
       FROM users
       WHERE id = ? LIMIT 1`,
      [payload.id]
    );

    if (!rows.length) {
      return res.status(401).json({ message: "Session is no longer valid." });
    }

    req.user = toPublicUser(rows[0]);
    req.token = token;
    return next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired token." });
  }
}

function allowRoles(...roles) {
  const allowed = new Set(roles);

  return (req, res, next) => {
    if (!req.user || !allowed.has(req.user.role)) {
      return res.status(403).json({ message: "You do not have permission for this action." });
    }

    return next();
  };
}

module.exports = {
  requireAuth,
  allowRoles
};
