/* global process */
/* =========================================================
   Contact / enquiry endpoint
   - Verifies Cloudflare Turnstile token (success + action +
     hostname), single-use is enforced by Cloudflare
   - Validates + sanitises every field server-side
   - Honeypot + minimum fill-time + link checks
   - Best-effort in-memory rate limiting (per IP and per email)
   - Sends mail through the EmailJS REST API using the
     PRIVATE key, so no mail credentials reach the browser
   - Production vs preview/development configuration are
     separated using VERCEL_ENV
========================================================= */

const EMAILJS_URL = "https://api.emailjs.com/api/v1.0/email/send";
const TURNSTILE_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TURNSTILE_ACTION = "contact";

// Origins of the WEBSITE pages that may call this API (the browser's Origin
// header). The site is served from Firebase Hosting; this API lives in its
// own Vercel project, so every call is cross-origin and CORS applies.
const PROD_ORIGINS = [
  "https://zealgroups.in",
  "https://www.zealgroups.in",
  "https://rcloud-zeal-website.web.app",
  "https://rcloud-zeal-website.firebaseapp.com",
];

// Non-production (Vercel preview / local testing) only.
const DEV_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

// Hostnames Turnstile may report (the page the widget ran on).
// "example.com" is what Cloudflare returns for its dummy test keys.
const DEV_HOSTNAMES = ["localhost", "127.0.0.1", "example.com"];

const LIMITS = {
  firstName: 60,
  lastName: 60,
  email: 120,
  phone: 30,
  company: 120,
  subject: 150,
  message: 3000,
};

const MIN_FILL_MS = 3000;
const MAX_LINKS = 2;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_IP = 5;
const EMAIL_WINDOW_MS = 60 * 60 * 1000;
const RATE_MAX_EMAIL = 3;
const ipHits = new Map();
const emailHits = new Map();

function isProduction() {
  return process.env.VERCEL_ENV === "production";
}

function allowedOrigins() {
  return new Set(
    isProduction() ? PROD_ORIGINS : [...PROD_ORIGINS, ...DEV_ORIGINS],
  );
}

function originAllowed(origin) {
  return Boolean(origin) && allowedOrigins().has(origin);
}

function allowedHostnames() {
  const prod = PROD_ORIGINS.map((o) => new URL(o).hostname);
  return new Set(isProduction() ? prod : [...prod, ...DEV_HOSTNAMES]);
}

function applyCors(req, res) {
  const origin =
    typeof req.headers?.origin === "string" ? req.headers.origin : "";
  if (originAllowed(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Max-Age", "86400");
}

// On Vercel the platform sets these headers itself (client-supplied values
// are overwritten), so they are trustworthy there. Elsewhere fall back to
// the socket address and ignore spoofable forwarding headers.
function clientIp(req) {
  const h = req.headers || {};
  if (process.env.VERCEL) {
    for (const name of ["x-real-ip", "x-vercel-forwarded-for"]) {
      const v = h[name];
      if (typeof v === "string" && v.trim()) return v.split(",")[0].trim();
    }
    const fwd = h["x-forwarded-for"];
    if (typeof fwd === "string" && fwd.trim()) return fwd.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

function overLimit(store, key, windowMs, max) {
  const now = Date.now();
  const recent = (store.get(key) || []).filter((t) => now - t < windowMs);
  recent.push(now);
  store.set(key, recent);
  if (store.size > 5000) {
    for (const [k, times] of store) {
      if (!times.some((t) => now - t < windowMs)) store.delete(k);
    }
  }
  return recent.length > max;
}

function clean(value, max) {
  return Array.from(String(value ?? ""))
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return (
        code === 9 || code === 10 || code === 13 || (code > 31 && code !== 127)
      );
    })
    .join("")
    .trim()
    .slice(0, max);
}

// Every rejection carries a stable, non-sensitive reason code (also logged)
// so a failed request can be diagnosed without exposing any customer data.
function fail(res, status, message, code) {
  console.error(`contact: reject status=${status} code=${code || "none"}`);
  return res.status(status).json({ ok: false, error: message, code });
}

// Make an upstream error body safe to log: no e-mail addresses, no long
// token-like strings, bounded length.
function sanitize(text) {
  return String(text ?? "")
    .replace(/[^\s@]+@[^\s@]+/g, "[email]")
    .replace(/[\w-]{20,}/g, "[redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

const RECEIVER_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

export default async function handler(req, res) {
  applyCors(req, res);

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return fail(res, 405, "Method not allowed.", "method_not_allowed");

  const origin =
    typeof req.headers?.origin === "string" ? req.headers.origin : "";
  if (!originAllowed(origin)) {
    return fail(res, 403, "Request not allowed.", "origin_not_allowed");
  }

  const {
    EMAILJS_SERVICE_ID,
    EMAILJS_TEMPLATE_ID,
    EMAILJS_PUBLIC_KEY,
    EMAILJS_PRIVATE_KEY,
    CONTACT_RECEIVER_EMAIL,
  } = process.env;

  // Separate Turnstile secrets: preview/development may use its own pair.
  const turnstileSecret = isProduction()
    ? process.env.TURNSTILE_SECRET_KEY
    : process.env.TURNSTILE_SECRET_KEY_DEV || process.env.TURNSTILE_SECRET_KEY;

  // CONTACT_RECEIVER_EMAIL is mandatory in every environment: there is
  // deliberately no default recipient, so a missing value can never send
  // test or customer mail to a real mailbox by accident.
  const missing = [
    ["EMAILJS_SERVICE_ID", EMAILJS_SERVICE_ID],
    ["EMAILJS_TEMPLATE_ID", EMAILJS_TEMPLATE_ID],
    ["EMAILJS_PUBLIC_KEY", EMAILJS_PUBLIC_KEY],
    ["EMAILJS_PRIVATE_KEY", EMAILJS_PRIVATE_KEY],
    [
      isProduction() ? "TURNSTILE_SECRET_KEY" : "TURNSTILE_SECRET_KEY(_DEV)",
      turnstileSecret,
    ],
    ["CONTACT_RECEIVER_EMAIL", CONTACT_RECEIVER_EMAIL],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length) {
    console.error(`contact: missing configuration: ${missing.join(", ")}`);
    const code = missing.includes("CONTACT_RECEIVER_EMAIL")
      ? "receiver_missing"
      : "config_incomplete";
    return fail(res, 500, "Enquiry service is not configured.", code);
  }
  if (!RECEIVER_RE.test(CONTACT_RECEIVER_EMAIL.trim())) {
    return fail(
      res,
      500,
      "Enquiry service is not configured.",
      "receiver_invalid",
    );
  }
  if (EMAILJS_PRIVATE_KEY === EMAILJS_PUBLIC_KEY) {
    return fail(
      res,
      500,
      "Enquiry service is not configured.",
      "config_invalid",
    );
  }

  const ip = clientIp(req);
  if (overLimit(ipHits, ip, RATE_WINDOW_MS, RATE_MAX_IP)) {
    return fail(res, 429, "Too many enquiries. Please try again later.", "rate_limited_ip");
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return fail(res, 400, "Invalid request.", "invalid_json");
    }
  }
  body = body && typeof body === "object" ? body : {};

  // Honeypot: real users never fill this hidden field.
  if (clean(body.website, 200)) {
    // Pretend success so bots learn nothing.
    return res.status(200).json({ ok: true });
  }

  // Minimum fill time (client sends the time the form was shown).
  const shownAt = Number(body.shownAt);
  if (!Number.isFinite(shownAt) || Date.now() - shownAt < MIN_FILL_MS) {
    return fail(res, 400, "Please review your enquiry and try again.", "too_fast");
  }

  const data = {
    firstName: clean(body.firstName, LIMITS.firstName),
    lastName: clean(body.lastName, LIMITS.lastName),
    email: clean(body.email, LIMITS.email),
    phone: clean(body.phone, LIMITS.phone),
    company: clean(body.company, LIMITS.company),
    subject: clean(body.subject, LIMITS.subject),
    message: clean(body.message, LIMITS.message),
  };

  if (!data.firstName || !data.email || !data.message) {
    return fail(res, 400, "Please complete your name, email, and message.", "missing_fields");
  }
  if (
    !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(
      data.email,
    )
  ) {
    return fail(res, 400, "Please enter a valid email address.", "invalid_email");
  }
  if (data.phone && !/^[0-9+()\-.\s]{6,30}$/.test(data.phone)) {
    return fail(res, 400, "Please enter a valid phone number.", "invalid_phone");
  }
  if (data.message.length < 10) {
    return fail(res, 400, "Please add a few more details to your message.", "message_too_short");
  }
  const links =
    (data.message.match(/https?:\/\/|www\./gi) || []).length +
    (data.subject.match(/https?:\/\/|www\./gi) || []).length;
  if (links > MAX_LINKS) {
    return fail(res, 400, "Too many links in your message.", "too_many_links");
  }

  // Turnstile verification: success + action + hostname.
  const token = clean(body.turnstileToken, 2048);
  if (!token) return fail(res, 400, "Please complete the verification.", "token_missing");

  try {
    const verify = await fetch(TURNSTILE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        secret: turnstileSecret,
        response: token,
        remoteip: ip,
      }),
      signal: AbortSignal.timeout(8000),
    });
    const result = await verify.json();

    if (!result?.success) {
      // Includes expired ("timeout-or-duplicate") and already-used tokens.
      // Cloudflare's error codes are public, fixed strings: safe to log.
      const codes = (Array.isArray(result?.["error-codes"])
        ? result["error-codes"]
        : []
      )
        .filter((c) => /^[a-z0-9-]{1,50}$/.test(String(c)))
        .join(",");
      console.error(`contact: turnstile rejected codes=${codes || "none"}`);
      return fail(
        res,
        400,
        "Verification failed. Please try again.",
        "turnstile_failed",
      );
    }
    if (result.action !== TURNSTILE_ACTION) {
      return fail(
        res,
        400,
        "Verification failed. Please try again.",
        "turnstile_action_mismatch",
      );
    }
    if (!allowedHostnames().has(String(result.hostname || "").toLowerCase())) {
      return fail(
        res,
        400,
        "Verification failed. Please try again.",
        "turnstile_hostname_mismatch",
      );
    }
  } catch (error) {
    console.error("contact: turnstile error", sanitize(error?.message));
    return fail(
      res,
      502,
      "Verification is unavailable. Please try again.",
      "turnstile_unreachable",
    );
  }

  // Per-recipient-address cap (verified humans only reach this point).
  if (
    overLimit(emailHits, data.email.toLowerCase(), EMAIL_WINDOW_MS, RATE_MAX_EMAIL)
  ) {
    return fail(res, 429, "Too many enquiries. Please try again later.", "rate_limited_email");
  }

  // Send through EmailJS server-side (private key, fixed recipient).
  try {
    const mail = await fetch(EMAILJS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: EMAILJS_SERVICE_ID,
        template_id: EMAILJS_TEMPLATE_ID,
        user_id: EMAILJS_PUBLIC_KEY,
        accessToken: EMAILJS_PRIVATE_KEY,
        template_params: {
          from_name: `${data.firstName} ${data.lastName}`.trim(),
          from_email: data.email,
          reply_to: data.email,
          to_email: CONTACT_RECEIVER_EMAIL.trim(),
          company_name: data.company || "Not provided",
          phone: data.phone || "Not provided",
          subject: data.subject || "Business enquiry",
          message: data.message,
          submitted_at: new Date().toLocaleString("en-IN", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "Asia/Kolkata",
          }),
        },
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!mail.ok) {
      let detail = "";
      try {
        detail = sanitize(await mail.text());
      } catch {
        detail = "";
      }
      console.error(
        `contact: emailjs rejected status=${mail.status} detail="${detail}"`,
      );
      return fail(
        res,
        502,
        "The enquiry could not be sent. Please try again.",
        `emailjs_${mail.status}`,
      );
    }
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("contact: emailjs error", sanitize(error?.message));
    return fail(
      res,
      502,
      "The enquiry could not be sent. Please try again.",
      "emailjs_unreachable",
    );
  }
}
