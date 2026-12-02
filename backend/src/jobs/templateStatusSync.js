// backend/src/jobs/templateStatusSync.js  (NEW FILE)
//
// Safety net for template status. Asks Meta for the REAL status of every
// template that is still PENDING (or was never updated) and copies it into
// our database. Heals missed webhooks and the "webhook arrived before the
// row had its metaTemplateId" race.
//
// Also exported: syncTemplatesForCompany(companyId) - call it when the
// Templates page is opened, or from a "Refresh status" button.

const axios = require("axios");
const prisma = require("../config/prisma");

const GRAPH_API_VERSION = "v23.0";
const CHECK_EVERY_MS = 2 * 60 * 1000; // every 2 minutes
const MIN_AGE_MS = 60 * 1000; // ignore templates submitted < 1 minute ago

// Only statuses that exist in our TemplateStatus enum.
const ALLOWED = new Set(["PENDING", "APPROVED", "REJECTED", "PAUSED", "DISABLED"]);

let isRunning = false;

const syncTemplatesForCompany = async (companyId) => {
  const account = await prisma.whatsAppAccount.findFirst({
    where: { companyId, status: "CONNECTED" },
  });
  if (!account?.wabaId) return 0;

  // Our local templates that Meta knows about
  const local = await prisma.template.findMany({
    where: { companyId, metaTemplateId: { not: null } },
    select: { id: true, metaTemplateId: true, status: true, rejectionReason: true },
  });
  if (local.length === 0) return 0;

  // Ask Meta (same token createMetaTemplate() uses)
  const res = await axios.get(
    `https://graph.facebook.com/${GRAPH_API_VERSION}/${account.wabaId}/message_templates`,
    {
      params: { fields: "id,status,rejected_reason", limit: 100 },
      headers: { Authorization: `Bearer ${process.env.META_SYSTEM_USER_TOKEN}` },
    }
  );

  const metaById = new Map((res.data?.data || []).map((t) => [String(t.id), t]));
  let changed = 0;

  for (const t of local) {
    const m = metaById.get(String(t.metaTemplateId));
    if (!m || !ALLOWED.has(m.status)) continue;

    const reason =
      m.status === "REJECTED" && m.rejected_reason && m.rejected_reason !== "NONE"
        ? m.rejected_reason
        : null;

    if (t.status !== m.status || (t.rejectionReason || null) !== reason) {
      await prisma.template.update({
        where: { id: t.id },
        data: { status: m.status, rejectionReason: reason },
      });
      changed++;
    }
  }
  return changed;
};

const runCheck = async () => {
  if (isRunning) return;
  isRunning = true;
  try {
    const cutoff = new Date(Date.now() - MIN_AGE_MS);
    const pending = await prisma.template.findMany({
      where: {
        status: "PENDING",
        metaTemplateId: { not: null },
        updatedAt: { lt: cutoff },
      },
      select: { companyId: true },
      distinct: ["companyId"],
    });

    for (const { companyId } of pending) {
      try {
        const n = await syncTemplatesForCompany(companyId);
        if (n > 0) console.log(`Template sync: company ${companyId} - ${n} updated`);
      } catch (e) {
        console.error(
          `Template sync failed for company ${companyId}:`,
          e.response?.data || e.message
        );
      }
    }
  } catch (error) {
    console.error("Template status sync error:", error);
  } finally {
    isRunning = false;
  }
};

const startTemplateStatusSync = () => {
  console.log("Template status sync started (every 2 minutes).");
  setTimeout(runCheck, 15 * 1000);
  setInterval(runCheck, CHECK_EVERY_MS);
};

module.exports = { startTemplateStatusSync, syncTemplatesForCompany };