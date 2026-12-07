const prisma = require("../config/prisma");
const {
  CATALOG_BY_KEY,
  normalizeFeatureConfig,
  fullAccessConfig,
} = require("../config/featureCatalog");

const CACHE_MS = 30 * 1000;
const cache = new Map(); // companyId -> { at, value }

const openContext = () => ({
  hasPlan: false,
  planId: null,
  planName: null,
  isTrial: false,
  isCustom: false,
  config: fullAccessConfig(),
});

const loadContext = async (companyId) => {
  const subscription = await prisma.subscription.findFirst({
    where: {
      companyId,
      status: { in: ["ACTIVE", "TRIAL"] },
    },
    orderBy: { createdAt: "desc" },
    include: { plan: true },
  });

  if (!subscription || !subscription.plan) return openContext();

  const plan = subscription.plan;

  return {
    hasPlan: true,
    planId: plan.id,
    planName: plan.planName,
    isTrial: Boolean(plan.isTrial),
    isCustom: Boolean(plan.isCustom),
    // Custom plans use the on/off switches saved in Super Admin.
    // A custom plan with no saved switches keeps full access, as before.
    config: plan.isCustom
      ? plan.featureConfig && typeof plan.featureConfig === "object"
        ? normalizeFeatureConfig(plan.featureConfig, plan)
        : fullAccessConfig()
      : normalizeFeatureConfig(plan.featureConfig, plan),
  };
};

/**
 * { hasPlan, planId, planName, isTrial, isCustom, config }
 * Never throws.
 */
const getCompanyFeatureContext = async (companyId, { fresh = false } = {}) => {
  const id = Number(companyId);

  if (!id) return openContext();

  const hit = cache.get(id);

  if (!fresh && hit && Date.now() - hit.at < CACHE_MS) return hit.value;

  try {
    const value = await loadContext(id);
    cache.set(id, { at: Date.now(), value });
    return value;
  } catch (error) {
    console.error("Plan feature lookup failed (nothing blocked):", error.message);
    return openContext();
  }
};

const isEnabledInConfig = (config, key) => {
  if (!CATALOG_BY_KEY[key]) return true; // unknown key -> never block
  return config?.[key]?.enabled !== false;
};

const isFeatureEnabled = async (companyId, key) => {
  const ctx = await getCompanyFeatureContext(companyId);
  return isEnabledInConfig(ctx.config, key);
};

const clearPlanFeatureCache = (companyId) => {
  if (companyId === undefined || companyId === null) cache.clear();
  else cache.delete(Number(companyId));
};

module.exports = {
  getCompanyFeatureContext,
  isEnabledInConfig,
  isFeatureEnabled,
  clearPlanFeatureCache,
};