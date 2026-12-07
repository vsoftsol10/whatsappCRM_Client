

const prisma = require("../config/prisma");

const getDefaultBotEnabled = async (companyId) => {
  if (!companyId) return false;

  try {
    const settings = await prisma.aiSettings.findUnique({
      where: { companyId },
      select: { isEnabled: true },
    });

    return settings?.isEnabled === true;
  } catch (error) {
    console.error("getDefaultBotEnabled error:", error.message);
    return false;
  }
};

module.exports = { getDefaultBotEnabled };