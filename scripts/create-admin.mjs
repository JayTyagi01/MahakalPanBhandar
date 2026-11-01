import { randomBytes, scryptSync } from "node:crypto";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());

const email = process.argv[2]?.trim().toLowerCase() || "";
const allowedEmails = new Set((process.env.ADMIN_EMAILS || "").split(",").map((value) => value.trim().toLowerCase()).filter(Boolean));

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !allowedEmails.has(email)) {
  console.error("Usage: node scripts/create-admin.mjs <email in ADMIN_EMAILS>");
  process.exit(1);
}

const password = randomBytes(32).toString("base64url");
const salt = randomBytes(16).toString("hex");
const passwordHash = scryptSync(password, Buffer.from(salt, "hex"), 64).toString("hex");
const pool = process.env.MYSQL_URL
  ? mysql.createPool(process.env.MYSQL_URL)
  : mysql.createPool({
      host: process.env.MYSQL_HOST,
      port: Number(process.env.MYSQL_PORT || 3306),
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD || "",
      database: process.env.MYSQL_DATABASE,
      waitForConnections: true,
      connectionLimit: 1,
    });

try {
  await pool.execute(`CREATE TABLE IF NOT EXISTS admin_credentials (
    email VARCHAR(254) NOT NULL PRIMARY KEY,
    password_salt CHAR(32) NOT NULL,
    password_hash CHAR(128) NOT NULL,
    failed_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
    locked_until DATETIME NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  await pool.execute(
    `INSERT INTO admin_credentials (email, password_salt, password_hash, failed_attempts, locked_until)
     VALUES (?, ?, ?, 0, NULL)
     ON DUPLICATE KEY UPDATE password_salt = VALUES(password_salt), password_hash = VALUES(password_hash),
       failed_attempts = 0, locked_until = NULL`,
    [email, salt, passwordHash],
  );
  console.log(`Admin account: ${email}`);
  console.log(`Generated password: ${password}`);
  console.log("Save this password now; it will not be shown again.");
} finally {
  await pool.end();
}
