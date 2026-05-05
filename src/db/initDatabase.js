const bcrypt = require("bcryptjs");
const mysql = require("mysql2/promise");
const pool = require("./pool");

const ROLES = ["student", "faculty", "vendor", "admin"];

async function ensureDatabaseExists() {
  const bootstrap = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    multipleStatements: true
  });

  const dbName = process.env.DB_NAME || "smart_canteen";
  await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await bootstrap.end();
}

async function createTables() {
  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(64) NOT NULL,
      role ENUM('student','faculty','vendor','admin') NOT NULL,
      full_name VARCHAR(120) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      wallet_balance DECIMAL(10,2) NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_user_role (user_id, role)
    )`,
    `CREATE TABLE IF NOT EXISTS vendors (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_ref INT NOT NULL,
      shop_name VARCHAR(120) NOT NULL,
      description VARCHAR(255) NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_vendor_user_ref (user_ref),
      CONSTRAINT fk_vendors_user_ref FOREIGN KEY (user_ref) REFERENCES users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS menu_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      vendor_id INT NOT NULL,
      category VARCHAR(48) NOT NULL DEFAULT 'other',
      name VARCHAR(160) NOT NULL,
      description VARCHAR(255) NULL,
      price DECIMAL(10,2) NOT NULL,
      image_url VARCHAR(500) NULL,
      is_available TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_vendor_item_name (vendor_id, name),
      CONSTRAINT fk_menu_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS cart_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      menu_item_id INT NOT NULL,
      quantity INT NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_cart_item (user_id, menu_item_id),
      CONSTRAINT fk_cart_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_cart_menu_item FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      order_code VARCHAR(40) NOT NULL,
      student_id INT NOT NULL,
      vendor_id INT NOT NULL,
      status ENUM('new','preparing','ready','completed','cancelled') NOT NULL DEFAULT 'new',
      payment_method VARCHAR(32) NOT NULL DEFAULT 'wallet',
      slot_time VARCHAR(64) NULL,
      total_amount DECIMAL(10,2) NOT NULL,
      placed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_order_code (order_code),
      CONSTRAINT fk_orders_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_orders_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS order_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      order_id INT NOT NULL,
      menu_item_id INT NOT NULL,
      item_name VARCHAR(160) NOT NULL,
      unit_price DECIMAL(10,2) NOT NULL,
      quantity INT NOT NULL,
      line_total DECIMAL(10,2) NOT NULL,
      CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      CONSTRAINT fk_order_items_menu FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE RESTRICT
    )`,
    `CREATE TABLE IF NOT EXISTS wallet_transactions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      tx_type ENUM('credit','debit') NOT NULL,
      amount DECIMAL(10,2) NOT NULL,
      method VARCHAR(32) NOT NULL,
      reference_text VARCHAR(120) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_wallet_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS reviews (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      rating TINYINT NOT NULL,
      comment VARCHAR(500) NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS vote_options (
      id INT AUTO_INCREMENT PRIMARY KEY,
      option_key VARCHAR(80) NOT NULL,
      option_name VARCHAR(160) NOT NULL,
      vendor_name VARCHAR(120) NOT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      UNIQUE KEY uq_vote_option_key (option_key)
    )`,
    `CREATE TABLE IF NOT EXISTS next_day_votes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      day_key DATE NOT NULL,
      user_id INT NOT NULL,
      option_id INT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_vote_day_user (day_key, user_id),
      CONSTRAINT fk_next_day_vote_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_next_day_vote_option FOREIGN KEY (option_id) REFERENCES vote_options(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS inventory_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      vendor_id INT NOT NULL,
      item_name VARCHAR(160) NOT NULL,
      quantity INT NOT NULL DEFAULT 0,
      unit_label VARCHAR(24) NOT NULL DEFAULT 'units',
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_vendor_inventory_item (vendor_id, item_name),
      CONSTRAINT fk_inventory_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS admin_policies (
      id INT PRIMARY KEY,
      booking_limit INT NOT NULL,
      no_show_penalty INT NOT NULL,
      seating_limit INT NOT NULL,
      grace_period INT NOT NULL,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`
  ];

  for (const statement of statements) {
    await pool.query(statement);
  }
}

async function upsertUser({ userId, role, name, plainPassword, walletBalance }) {
  if (!ROLES.includes(role)) {
    throw new Error(`Unsupported role: ${role}`);
  }

  const passwordHash = await bcrypt.hash(plainPassword, 10);
  await pool.query(
    `INSERT INTO users (user_id, role, full_name, password_hash, wallet_balance)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      id = LAST_INSERT_ID(id),
      full_name = VALUES(full_name),
      password_hash = VALUES(password_hash),
      wallet_balance = VALUES(wallet_balance)`,
    [userId, role, name, passwordHash, walletBalance]
  );

  const [rows] = await pool.query(
    `SELECT id, full_name FROM users WHERE user_id = ? AND role = ? LIMIT 1`,
    [userId, role]
  );
  return rows[0];
}

async function seedUsersAndVendors() {
  const defaults = [
    { userId: "student1", role: "student", name: "Student One", plainPassword: "1234", walletBalance: 500 },
    { userId: "faculty1", role: "faculty", name: "Faculty One", plainPassword: "1234", walletBalance: 500 },
    { userId: "vendor1", role: "vendor", name: "Vendor One", plainPassword: "1234", walletBalance: 0 },
    { userId: "admin1", role: "admin", name: "Admin One", plainPassword: "1234", walletBalance: 0 }
  ];

  let vendorUser = null;
  for (const account of defaults) {
    const created = await upsertUser(account);
    if (account.role === "vendor") {
      vendorUser = created;
    }
  }

  if (vendorUser) {
    await pool.query(
      `INSERT INTO vendors (user_ref, shop_name, description)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
        id = LAST_INSERT_ID(id),
        shop_name = VALUES(shop_name),
        description = VALUES(description)`,
      [vendorUser.id, "Vendor One", "Main canteen vendor"]
    );
  }
}

async function seedMenuAndInventory() {
  const [vendorRows] = await pool.query(`SELECT id FROM vendors ORDER BY id ASC LIMIT 1`);
  if (!vendorRows.length) {
    return;
  }

  const vendorId = vendorRows[0].id;

  const defaultItems = [
    [vendorId, "burger", "Classic Burger", "Grilled patty burger", 220, "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=700&q=80", 1],
    [vendorId, "rice", "Chicken Rice", "Steamed rice with chicken", 180, "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=700&q=80", 1],
    [vendorId, "drinks", "Lemon Iced Tea", "Fresh lemon iced tea", 60, "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=700&q=80", 1],
    [vendorId, "snacks", "French Fries", "Crispy potato fries", 90, "https://images.unsplash.com/photo-1625944525533-473f1b53d54c?auto=format&fit=crop&w=700&q=80", 1],
    [vendorId, "rice", "Veg Fried Rice", "Mixed veggie fried rice", 150, "https://images.unsplash.com/photo-1515003197210-e0cd71810b5f?auto=format&fit=crop&w=700&q=80", 1],
    [vendorId, "burger", "Double Beef Burger", "Double patty burger", 280, "https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=700&q=80", 1]
  ];

  for (const item of defaultItems) {
    await pool.query(
      `INSERT INTO menu_items (vendor_id, category, name, description, price, image_url, is_available)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        category = VALUES(category),
        description = VALUES(description),
        price = VALUES(price),
        image_url = VALUES(image_url),
        is_available = VALUES(is_available)`,
      item
    );
  }

  const defaultInventory = [
    [vendorId, "Chicken", 22, "kg"],
    [vendorId, "Rice", 48, "kg"],
    [vendorId, "Burger Bun", 8, "pcs"],
    [vendorId, "Cooking Oil", 6, "liters"],
    [vendorId, "Lemon Syrup", 12, "bottles"]
  ];

  for (const inventory of defaultInventory) {
    await pool.query(
      `INSERT INTO inventory_items (vendor_id, item_name, quantity, unit_label)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        quantity = VALUES(quantity),
        unit_label = VALUES(unit_label)`,
      inventory
    );
  }
}

async function seedVotingOptions() {
  const options = [
    ["chicken-biryani", "Chicken Biryani", "Byte Bistro"],
    ["beef-khichuri", "Beef Khichuri", "Grill Factory"],
    ["paneer-rice-bowl", "Paneer Rice Bowl", "Green Corner"],
    ["chicken-wrap-combo", "Chicken Wrap Combo", "Snack Hub"]
  ];

  for (const option of options) {
    await pool.query(
      `INSERT INTO vote_options (option_key, option_name, vendor_name)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
        option_name = VALUES(option_name),
        vendor_name = VALUES(vendor_name),
        is_active = 1`,
      option
    );
  }
}

async function seedPolicies() {
  await pool.query(
    `INSERT INTO admin_policies (id, booking_limit, no_show_penalty, seating_limit, grace_period)
     VALUES (1, 120, 50, 20, 5)
     ON DUPLICATE KEY UPDATE
      booking_limit = VALUES(booking_limit),
      no_show_penalty = VALUES(no_show_penalty),
      seating_limit = VALUES(seating_limit),
      grace_period = VALUES(grace_period)`
  );
}

async function initDatabase() {
  await ensureDatabaseExists();
  await createTables();
  await seedUsersAndVendors();
  await seedMenuAndInventory();
  await seedVotingOptions();
  await seedPolicies();
}

module.exports = {
  initDatabase
};
