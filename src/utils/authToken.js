const jwt = require("jsonwebtoken");

const TOKEN_TTL = "7d";

function getJwtSecret() {
  return process.env.JWT_SECRET || "change-this-in-production";
}

function toPublicUser(row) {
  return {
    id: row.id,
    userId: row.user_id,
    role: row.role,
    name: row.full_name,
    wallet: Number(row.wallet_balance || 0),
    createdAt: row.created_at
  };
}

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      userId: user.userId,
      role: user.role
    },
    getJwtSecret(),
    { expiresIn: TOKEN_TTL }
  );
}

function verifyToken(token) {
  return jwt.verify(token, getJwtSecret());
}

module.exports = {
  signToken,
  toPublicUser,
  verifyToken
};
