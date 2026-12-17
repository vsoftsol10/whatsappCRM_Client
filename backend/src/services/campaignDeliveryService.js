// =====================================================
// CAMPAIGN DELIVERY TRACKING
// =====================================================
// "Sent" only means Meta accepted the message. Whether the customer really
// got it (delivered / read / failed) is told to us later by the WhatsApp
// webhook. This file keeps every CampaignRecipient row and the campaign
// counters in step with those updates, so the Campaign Details page can show
// exactly who received the campaign and who did not (with the reason).

const prisma = require("../config/prisma");

// Order of the good statuses. A status never moves backwards
// (e.g. a late "delivered" must not overwrite "read").
const RANK = { PENDING: 0, SENT: 1, DELIVERED: 2, READ: 3 };

// Short readable text for an error returned by Meta when sending.
// Meta sends { error: { code, message, error_data: { details } } } or a string.
const describeSendError = (error) => {
  if (!error) return "Message could not be sent.";

  if (typeof error === "string") return error.slice(0, 300);

  const meta = error.error || error;
  const code = meta.code ? `(#${meta.code}) ` : "";
  const text =
    meta.error_user_msg ||
    meta.error_data?.details ||
    meta.message ||
    meta.title ||
    "Message could not be sent.";

  return `${code}${text}`.slice(0, 300);
};

// Same idea for the error inside a webhook status event
// ({ code, title, message, error_data: { details } }).
const describeStatusError = (statusError) => {
  if (!statusError) return null;

  const code = statusError.code ? `(#${statusError.code}) ` : "";
  const text =
    statusError.error_data?.details ||
    statusError.message ||
    statusError.title ||
    "Message was not delivered.";

  return `${code}${text}`.slice(0, 300);
};

// Recalculate the campaign counters from the recipient rows.
//   sentCount      = accepted by Meta and not failed later
//   deliveredCount = delivered or read
//   readCount      = read
//   failedCount    = failed (immediately, or later reported by Meta)
const recountCampaignStats = async (campaignId) => {
  try {
    const rows = await prisma.campaignRecipient.groupBy({
      by: ["status"],
      where: { campaignId },
      _count: { _all: true },
    });

    const count = (status) =>
      rows.find((row) => row.status === status)?._count?._all || 0;

    const delivered = count("DELIVERED");
    const read = count("READ");

    await prisma.campaign.update({
      where: { id: campaignId },
      data: {
        sentCount: count("SENT") + delivered + read,
        deliveredCount: delivered + read,
        readCount: read,
        failedCount: count("FAILED"),
      },
    });
  } catch (error) {
    console.error("Campaign stats recount failed:", error.message);
  }
};

// Called by the webhook for every status event (sent / delivered / read /
// failed). Does nothing when the message did not belong to a campaign.
const applyCampaignDeliveryStatus = async (
  metaMessageId,
  status,
  failureReason = null
) => {
  if (!metaMessageId || !status) return;

  const recipient = await prisma.campaignRecipient.findFirst({
    where: { whatsappMessageId: metaMessageId },
    select: { id: true, campaignId: true, status: true, deliveredAt: true },
  });

  if (!recipient) return;

  const newStatus = String(status).toUpperCase();
  const now = new Date();
  let data = null;

  if (newStatus === "DELIVERED" && RANK[recipient.status] < RANK.DELIVERED) {
    data = { status: "DELIVERED", deliveredAt: now };
  } else if (newStatus === "READ" && RANK[recipient.status] < RANK.READ) {
    data = {
      status: "READ",
      readAt: now,
      deliveredAt: recipient.deliveredAt || now,
    };
  } else if (
    newStatus === "FAILED" &&
    (recipient.status === "SENT" || recipient.status === "PENDING")
  ) {
    data = {
      status: "FAILED",
      failedAt: now,
      failureReason: failureReason || "Message was not delivered.",
    };
  }

  if (!data) return;

  // The "status" condition makes sure two events arriving together
  // cannot overwrite each other.
  const updated = await prisma.campaignRecipient.updateMany({
    where: { id: recipient.id, status: recipient.status },
    data,
  });

  if (updated.count > 0) {
    await recountCampaignStats(recipient.campaignId);
  }
};

module.exports = {
  describeSendError,
  describeStatusError,
  recountCampaignStats,
  applyCampaignDeliveryStatus,
};
