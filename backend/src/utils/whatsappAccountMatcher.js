const prisma = require("../config/prisma");



const digitsOnly = (value) => String(value ?? "").replace(/\D/g, "");

const isSamePhone = (a, b) => {
  const x = digitsOnly(a);
  const y = digitsOnly(b);

  if (!x || !y) return false;
  if (x === y) return true;

  // Tolerate a missing country code: compare the last 10 digits.
  return x.length >= 10 && y.length >= 10 && x.slice(-10) === y.slice(-10);
};

const findAccountByDisplayPhone = async (phone) => {
  if (!phone) return null;

  // 1. Fast path: exact string match (works when formats already agree).
  const exact = await prisma.whatsAppAccount.findFirst({
    where: { displayPhoneNumber: phone },
  });
  if (exact) return exact;

  // 2. Fallback: compare digits only.
  const candidates = await prisma.whatsAppAccount.findMany({
    where: { displayPhoneNumber: { not: null } },
    select: { id: true, displayPhoneNumber: true },
  });

  const match = candidates.find((c) =>
    isSamePhone(c.displayPhoneNumber, phone)
  );

  if (!match) return null;

  return prisma.whatsAppAccount.findUnique({ where: { id: match.id } });
};

module.exports = {
  findAccountByDisplayPhone,
};