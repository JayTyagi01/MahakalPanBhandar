import { createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";
import { cookies } from "next/headers";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getDatabase } from "./db";

const sessionCookie = "mahakal_session";
const otpLifetimeMinutes = 10;

export type AuthRole = "customer" | "admin";
export type AuthPurpose = "login" | "signup";
export type AuthIdentity = { email: string; name: string; role: AuthRole };

function otpSecret() {
  const secret = process.env.EMAIL_OTP_SECRET;
  if (!secret || secret.length < 32) throw new Error("EMAIL_OTP_SECRET must contain at least 32 characters.");
  return secret;
}

function hash(value: string) {
  return createHmac("sha256", otpSecret()).update(value).digest("hex");
}

function adminEmails() {
  return new Set((process.env.ADMIN_EMAILS || "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean));
}

export function isAllowedAdmin(email: string) {
  return adminEmails().has(email.toLowerCase());
}

export function hasConfiguredAdmins() {
  return adminEmails().size > 0;
}

function createTransport() {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  const port = Number(process.env.SMTP_PORT || 587);
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !SMTP_FROM || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM must be configured.");
  }
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
}

export async function sendLoginCode(email: string, name: string | null, role: AuthRole, purpose: AuthPurpose) {
  const db = getDatabase();
  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const connection = await db.getConnection();
  let codeId = 0;
  try {
    await connection.beginTransaction();
    await connection.execute(
      "INSERT IGNORE INTO email_code_rate_limits (email, last_requested_at) VALUES (?, '2000-01-01 00:00:00')",
      [email],
    );
    const [rateRows] = await connection.execute<(RowDataPacket & { last_requested_at: Date | string })[]>(
      "SELECT last_requested_at FROM email_code_rate_limits WHERE email = ? FOR UPDATE",
      [email],
    );
    const lastSent = new Date(rateRows[0].last_requested_at).getTime();
    if (Date.now() - lastSent < 60_000) throw new Error("Please wait a minute before requesting another code.");

    await connection.execute(
      "DELETE FROM email_verification_codes WHERE email = ? AND role = ? AND purpose = ?",
      [email, role, purpose],
    );
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO email_verification_codes
       (email, display_name, role, purpose, code_hash, expires_at)
       VALUES (?, ?, ?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ${otpLifetimeMinutes} MINUTE))`,
      [email, name, role, purpose, hash(`${email}:${role}:${purpose}:${code}`)],
    );
    codeId = Number(result.insertId);
    await connection.execute("UPDATE email_code_rate_limits SET last_requested_at = UTC_TIMESTAMP() WHERE email = ?", [email]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  try {
    await createTransport().sendMail({
      from: process.env.SMTP_FROM,
      to: email,
      subject: "Your Mahakal Pan Bhandar sign-in code",
      text: `Your verification code is ${code}. It expires in ${otpLifetimeMinutes} minutes. If you did not request this, you can ignore this email.`,
      html: `<p>Your Mahakal Pan Bhandar verification code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:8px">${code}</p><p>It expires in ${otpLifetimeMinutes} minutes. If you did not request this, you can ignore this email.</p>`,
    });
  } catch (error) {
    await db.execute("DELETE FROM email_verification_codes WHERE id = ?", [codeId]);
    throw error;
  }
}

type CodeRow = RowDataPacket & {
  id: number; email: string; display_name: string | null; role: AuthRole; purpose: AuthPurpose;
  code_hash: string; attempts: number; expires_at: Date | string;
};

export async function verifyEmailCode(email: string, code: string, role: AuthRole, purpose: AuthPurpose) {
  const db = getDatabase();
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<CodeRow[]>(
      `SELECT id, email, display_name, role, purpose, code_hash, attempts, expires_at
       FROM email_verification_codes WHERE email = ? AND role = ? AND purpose = ?
       ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [email, role, purpose],
    );
    const record = rows[0];
    if (!record || new Date(record.expires_at).getTime() <= Date.now()) {
      throw new Error("That code has expired. Request a new one and try again.");
    }
    if (Number(record.attempts) >= 5) throw new Error("Too many incorrect attempts. Request a new code.");
    const suppliedHash = hash(`${email}:${role}:${purpose}:${code}`);
    const valid = timingSafeEqual(Buffer.from(record.code_hash), Buffer.from(suppliedHash));
    if (!valid) {
      await connection.execute("UPDATE email_verification_codes SET attempts = attempts + 1 WHERE id = ?", [record.id]);
      await connection.commit();
      throw new Error("That code doesn’t match. Check your email and try again.");
    }

    if (role === "admin" && !isAllowedAdmin(email)) throw new Error("This email is not allowed to access the admin dashboard.");
    let displayName = record.display_name || email.split("@")[0];
    if (role === "customer" && purpose === "signup") {
      if (!record.display_name) throw new Error("Enter your name to create an account.");
      await connection.execute("INSERT INTO customers (email, name) VALUES (?, ?)", [email, record.display_name]);
      displayName = record.display_name;
    } else if (role === "customer") {
      const [customerRows] = await connection.execute<(RowDataPacket & { name: string })[]>(
        "SELECT name FROM customers WHERE email = ? LIMIT 1",
        [email],
      );
      if (customerRows[0]) {
        displayName = customerRows[0].name;
      } else {
        displayName = record.display_name || email.split("@")[0];
        await connection.execute("INSERT INTO customers (email, name) VALUES (?, ?)", [email, displayName]);
      }
    }

    await connection.execute("DELETE FROM email_verification_codes WHERE email = ? AND role = ? AND purpose = ?", [email, role, purpose]);
    const sessionToken = randomBytes(32).toString("base64url");
    const tokenHash = hash(`session:${sessionToken}`);
    await connection.execute(
      "INSERT INTO auth_sessions (token_hash, email, role, expires_at) VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND))",
      [tokenHash, email, role, role === "admin" ? 8 * 60 * 60 : 30 * 24 * 60 * 60],
    );
    await connection.commit();

    (await cookies()).set(sessionCookie, sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: role === "admin" ? 8 * 60 * 60 : 30 * 24 * 60 * 60,
    });
    return { email, name: displayName, role };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function getAuthIdentity(requiredRole?: AuthRole): Promise<AuthIdentity | null> {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return null;
  const [rows] = await getDatabase().execute<(RowDataPacket & { email: string; role: AuthRole; name: string | null })[]>(
    `SELECT s.email, s.role, c.name FROM auth_sessions s
     LEFT JOIN customers c ON c.email = s.email
     WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP() LIMIT 1`,
    [hash(`session:${token}`)],
  );
  const identity = rows[0];
  if (!identity || (requiredRole && identity.role !== requiredRole)) return null;
  if (identity.role === "admin" && !isAllowedAdmin(identity.email)) return null;
  return { email: identity.email, name: identity.name || identity.email.split("@")[0], role: identity.role };
}

export async function clearAuthSession() {
  const jar = await cookies();
  const token = jar.get(sessionCookie)?.value;
  if (token) await getDatabase().execute("DELETE FROM auth_sessions WHERE token_hash = ?", [hash(`session:${token}`)]);
  jar.delete(sessionCookie);
}

export async function loginAdminWithPassword(email: string, password: string) {
  if (!isAllowedAdmin(email)) return false;
  const connection = await getDatabase().getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<(RowDataPacket & {
      password_salt: string; password_hash: string; failed_attempts: number; locked_until: Date | string | null;
    })[]>(
      "SELECT password_salt, password_hash, failed_attempts, locked_until FROM admin_credentials WHERE email = ? FOR UPDATE",
      [email],
    );
    const record = rows[0];
    if (!record) {
      await connection.rollback();
      return false;
    }
    if (record.locked_until && new Date(record.locked_until).getTime() > Date.now()) {
      await connection.rollback();
      return false;
    }

    const candidate = scryptSync(password, Buffer.from(record.password_salt, "hex"), 64);
    const expected = Buffer.from(record.password_hash, "hex");
    const valid = expected.length === candidate.length && timingSafeEqual(candidate, expected);
    if (!valid) {
      await connection.execute(
        `UPDATE admin_credentials
         SET locked_until = IF(failed_attempts >= 4, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 15 MINUTE), locked_until),
             failed_attempts = failed_attempts + 1
         WHERE email = ?`,
        [email],
      );
      await connection.commit();
      return false;
    }

    await connection.execute(
      "UPDATE admin_credentials SET failed_attempts = 0, locked_until = NULL WHERE email = ?",
      [email],
    );
    const sessionToken = randomBytes(32).toString("base64url");
    await connection.execute(
      "INSERT INTO auth_sessions (token_hash, email, role, expires_at) VALUES (?, ?, 'admin', DATE_ADD(UTC_TIMESTAMP(), INTERVAL 8 HOUR))",
      [hash(`session:${sessionToken}`), email],
    );
    await connection.commit();
    (await cookies()).set(sessionCookie, sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 8 * 60 * 60,
    });
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
