const prisma = require("../config/prisma");



const canCompanySendMessages = async (companyId) => {
  if (!companyId) return false;

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { status: true, expiryDate: true },
  });

  if (!company) return false;

  if (company.status !== "ACTIVE" && company.status !== "TRIAL") {
    return false;
  }

  if (company.expiryDate && company.expiryDate < new Date()) {
    return false;
  }

  return true;
};

module.exports = {
  canCompanySendMessages,
};