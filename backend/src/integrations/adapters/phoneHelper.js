

const DEFAULT_COUNTRY_CODE = process.env.DEFAULT_PHONE_COUNTRY_CODE || "91";

function normalizePhone(raw) {
  if (!raw) return null;

  let digits = String(raw).replace(/\D/g, "");
  if (!digits) return null;

  if (digits.startsWith("00")) digits = digits.slice(2); // 0091... -> 91...

  // 0 + 10-digit Indian mobile (trunk prefix)
  if (/^0[6-9]\d{9}$/.test(digits)) digits = digits.slice(1);

  // Bare 10-digit mobile -> add default country code
  if (/^[6-9]\d{9}$/.test(digits)) return `${DEFAULT_COUNTRY_CODE}${digits}`;

  // E.164 allows 8-15 digits; anything else is not a usable number
  if (digits.length < 8 || digits.length > 15) return null;

  return digits;
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length !== bufB.length) return false;
  return require("crypto").timingSafeEqual(bufA, bufB);
}

module.exports = { normalizePhone, safeEqual };