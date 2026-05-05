require("dotenv").config();

const express = require("express");
const path = require("path");
const { initDatabase } = require("./src/db/initDatabase");

const authRoutes = require("./src/routes/auth.routes");
const userRoutes = require("./src/routes/user.routes");
const vendorRoutes = require("./src/routes/vendor.routes");
const adminRoutes = require("./src/routes/admin.routes");

const app = express();
const port = Number(process.env.PORT || 4000);
const staticRoot = path.resolve(__dirname);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  res.setHeader("X-Powered-By", "SmartCanteen");
  next();
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.use("/api/auth", authRoutes);
app.use("/api", userRoutes);
app.use("/api/vendor", vendorRoutes);
app.use("/api/admin", adminRoutes);

app.use(express.static(staticRoot));

app.use((req, res) => {
  res.status(404).json({ message: "Route not found." });
});

app.use((error, _req, res, _next) => {
  // eslint-disable-next-line no-console
  console.error(error);
  res.status(500).json({ message: "Internal server error." });
});

async function start() {
  try {
    await initDatabase();
    app.listen(port, () => {
      // eslint-disable-next-line no-console
      console.log(`Smart Canteen backend running at http://localhost:${port}`);
    });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Failed to start backend:", error);
    process.exit(1);
  }
}

start();
