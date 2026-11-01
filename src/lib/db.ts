import mysql, { type Pool } from "mysql2/promise";

declare global {
  var mahakalDatabasePool: Pool | undefined;
}

function createPool() {
  const uri = process.env.MYSQL_URL;
  if (uri) return mysql.createPool(uri);

  const { MYSQL_HOST, MYSQL_USER, MYSQL_DATABASE } = process.env;
  if (!MYSQL_HOST || !MYSQL_USER || !MYSQL_DATABASE) {
    throw new Error("MySQL is not configured. Set MYSQL_URL or MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD, and MYSQL_DATABASE.");
  }

  return mysql.createPool({
    host: MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT || 3306),
    user: MYSQL_USER,
    password: process.env.MYSQL_PASSWORD || "",
    database: MYSQL_DATABASE,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: "utf8mb4",
    timezone: "Z",
  });
}

export function getDatabase() {
  globalThis.mahakalDatabasePool ??= createPool();
  return globalThis.mahakalDatabasePool;
}
