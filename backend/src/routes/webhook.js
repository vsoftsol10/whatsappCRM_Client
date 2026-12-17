// const express = require("express");
// const router = express.Router();
// const prisma = require("../config/prisma");
// const { findAccountByDisplayPhone } = require("../utils/whatsappAccountMatcher");
// const { canCompanySendMessages } = require("../utils/companyAccess");

// const {
//   getOrCreateConversation,
// } = require("../helpers/conversationHelper");

// const {
//   saveIncomingMessage,
// } = require("../helpers/messageHelper");

// const { sendTextMessage } = require("../services/whatsappService");
// const { getAutoReply } = require("../services/aiService");

// // ============================================
// // AI AUTO-REPLY (any provider: Gemini, OpenAI, Claude, Grok, ...)
// // ============================================
// // Fetches the AI reply, sends it to the customer on WhatsApp, and
// // saves it as a BOT message. Runs after the webhook has already
// // responded to Meta's request, so a slow/failed AI call never
// // delays or breaks message delivery for the customer's inbound message.
// //
// // Safeguards:
// //  - one reply pipeline per conversation at a time (no duplicate or
// //    out-of-order replies when a customer sends several messages fast)
// //  - if the customer sends another message while the AI is thinking, the
// //    stale reply is discarded and regenerated with the full context
// //  - bot is re-checked right before sending, so an agent who takes
// //    over mid-generation is never talked over
// //  - BOT message stores Meta's message id so delivery status updates
// //    work and the Coexistence echo handler doesn't mistake it for a
// //    manual agent message (which would switch the bot off)
// const activeReplies = new Set();
// const MAX_REGENERATIONS = 3;

// const attemptAutoReply = async (conversationId) => {
//   const conversation = await prisma.conversation.findUnique({
//     where: { id: conversationId },
//     include: { customer: true, whatsappAccount: true },
//   });

//   if (!conversation || !conversation.botEnabled) return "done";

//   // Expired / inactive companies cannot send messages — this includes
//   // AI auto-replies. Incoming messages are still saved (view-only).
//   if (!(await canCompanySendMessages(conversation.companyId))) {
//     console.log(
//       "AI auto-reply skipped: company subscription is inactive or expired. companyId:",
//       conversation.companyId
//     );
//     return "done";
//   }

//   const recipientPhone = conversation.phone || conversation.customer?.phone;
//   if (!recipientPhone) {
//     console.error("Cannot send AI auto-reply: conversation has no phone number");
//     return "done";
//   }

//   // Fall back to the company's connected number if this conversation
//   // was never linked to a WhatsApp account.
//   let whatsappAccount = conversation.whatsappAccount;
//   if (!whatsappAccount) {
//     whatsappAccount = await prisma.whatsAppAccount.findFirst({
//       where: { companyId: conversation.companyId, status: "CONNECTED" },
//     });
//   }

//   if (!whatsappAccount) {
//     console.error("Cannot send AI auto-reply: no WhatsApp account on this conversation");
//     return "done";
//   }

//   // Latest customer message at the moment we start generating
//   const latestCustomerMessage = await prisma.message.findFirst({
//     where: { conversationId, sender: "CUSTOMER" },
//     orderBy: { createdAt: "desc" },
//   });

//   if (!latestCustomerMessage) return "done";

//   const result = await getAutoReply(conversationId);

//   if (!result.success) {
//     console.error("AI did not return a reply:", result.error);
//     return "done";
//   }

//   // Customer wrote again while the AI was thinking -> throw this reply
//   // away and answer the whole burst of messages in one go.
//   const newerCustomerMessages = await prisma.message.count({
//     where: {
//       conversationId,
//       sender: "CUSTOMER",
//       createdAt: { gt: latestCustomerMessage.createdAt },
//     },
//   });

//   if (newerCustomerMessages > 0) return "stale";

//   // Re-check: an agent may have taken over (bot switched off) or the
//   // master switch may have been turned off while we were waiting.
//   const fresh = await prisma.conversation.findUnique({
//     where: { id: conversationId },
//     select: { botEnabled: true },
//   });

//   if (!fresh || !fresh.botEnabled) return "done";

//   const sendResult = await sendTextMessage(
//     recipientPhone,
//     result.reply,
//     whatsappAccount
//   );

//   if (!sendResult.success) {
//     console.error("Failed to send AI auto-reply on WhatsApp:", sendResult.error);
//     return "done";
//   }

//   const metaMessageId = sendResult.data?.messages?.[0]?.id || undefined;

//   const botMessage = await prisma.message.create({
//     data: {
//       conversationId,
//       content: result.reply,
//       sender: "BOT",
//       messageType: "TEXT",
//       status: "SENT",
//       metaMessageId,
//     },
//   });

//   await prisma.conversation.update({
//     where: { id: conversationId },
//     data: { lastMessage: result.reply },
//   });

//   console.log("Auto-reply sent:", botMessage.id);
//   return "done";
// };

// const triggerAutoReply = async (conversationId) => {
//   if (activeReplies.has(conversationId)) {
//     // A pipeline is already running for this chat. It will notice the
//     // newer customer message and regenerate, so nothing to do here.
//     return;
//   }

//   activeReplies.add(conversationId);

//   try {
//     for (let i = 0; i < MAX_REGENERATIONS; i++) {
//       const outcome = await attemptAutoReply(conversationId);
//       if (outcome !== "stale") break;
//     }
//   } finally {
//     activeReplies.delete(conversationId);
//   }
// };

// // ============================================
// // FIND THE WHATSAPP ACCOUNT A WEBHOOK BELONGS TO
// // ============================================
// // Every webhook "value" object carries metadata.phone_number_id.
// // We use it to resolve which company/account this event is for, so
// // conversations and messages get linked correctly — this matters for
// // EVERY number, not just Coexistence ones.
// const findAccountByPhoneNumberId = async (phoneNumberId) => {
//   if (!phoneNumberId) return null;
//   return prisma.whatsAppAccount.findUnique({ where: { phoneNumberId } });
// };

// const accountContextFor = (account) =>
//   account
//     ? { companyId: account.companyId, whatsappAccountId: account.id }
//     : null;

// // ============================================
// // HANDLE: "messages" field
// // ============================================
// // Normal inbound customer messages + outbound delivery statuses.
// // Same logic whether the number is Coexistence or API-only.
// const handleMessagesField = async (value) => {
//   const phoneNumberId = value?.metadata?.phone_number_id;
//   const account = await findAccountByPhoneNumberId(phoneNumberId);

//   const message = value?.messages?.[0];
//   const statuses = value?.statuses;

//   if (message) {
//     const phone = message.from;

//     // Fall back for non-text messages (image/sticker/voice/location/
//     // button or interactive replies) so the incoming message still
//     // gets saved instead of throwing on a required "content" field.
//     const text =
//       message.text?.body ||
//       message.button?.text ||
//       message.interactive?.button_reply?.title ||
//       message.interactive?.list_reply?.title ||
//       `[${message.type || "unsupported"} message]`;

//     console.log("Phone :", phone);
//     console.log("Message :", text);

//     const conversation = await getOrCreateConversation(phone, accountContextFor(account));

//     console.log("Conversation ID :", conversation.id);
//     if (conversation.customer) {
//       console.log("Customer :", conversation.customer.name);
//     } else {
//       console.log("Customer : Not linked yet");
//     }

//     await saveIncomingMessage(conversation.id, text);
//     console.log("Message saved successfully");

//     // Only fires when this specific conversation has the bot toggle
//     // ON. If an agent already sent a manual reply, botEnabled would
//     // have been flipped off elsewhere.
//     if (conversation.botEnabled) {
//       triggerAutoReply(conversation.id).catch((err) => {
//         console.error("Auto-reply pipeline failed:", err);
//       });
//     }
//   }

//   // Delivery status updates (sent/delivered/read/failed) for messages
//   // we sent out. Matched back to our Message row via metaMessageId so
//   // failures are visible instead of silently disappearing.
//   if (statuses && statuses.length > 0) {
//     for (const statusEvent of statuses) {
//       const metaMessageId = statusEvent.id;
//       const newStatus = statusEvent.status; // sent | delivered | read | failed
//       const failureReason =
//         statusEvent.errors?.[0]?.title ||
//         statusEvent.errors?.[0]?.message ||
//         null;

//       console.log("Status update:", metaMessageId, newStatus, failureReason || "");

//       if (!metaMessageId) continue;

//       try {
//         await prisma.message.updateMany({
//           where: { metaMessageId },
//           data: {
//             status: newStatus ? newStatus.toUpperCase() : undefined,
//             failureReason,
//           },
//         });
//       } catch (err) {
//         console.error("Failed to update message status:", err);
//       }
//     }
//   }
// };

// // ============================================
// // HANDLE: "smb_message_echoes" field  — COEXISTENCE
// // ============================================
// // A message the business sent from their phone (WhatsApp Business
// // app, or a linked companion device) after being onboarded onto
// // Coexistence. Mirror it into the CRM inbox as if an agent sent it.
// const handleSmbMessageEchoesField = async (value) => {
//   const phoneNumberId = value?.metadata?.phone_number_id;
//   const account = await findAccountByPhoneNumberId(phoneNumberId);

//   const echoes = value?.message_echoes || [];

//   for (const echo of echoes) {
//     const customerPhone = echo.to;
//     if (!customerPhone) continue;

//     const text =
//       echo.text?.body ||
//       echo.button?.text ||
//       echo.interactive?.button_reply?.title ||
//       `[${echo.type || "unsupported"} message from phone]`;

//     const conversation = await getOrCreateConversation(customerPhone, accountContextFor(account));

//     // Avoid saving the same echo twice if Meta redelivers the webhook
//     if (echo.id) {
//       const alreadySaved = await prisma.message.findUnique({
//         where: { metaMessageId: echo.id },
//       });
//       if (alreadySaved) continue;
//     }

//     await prisma.message.create({
//       data: {
//         conversationId: conversation.id,
//         content: text,
//         sender: "AGENT",
//         messageType: "TEXT",
//         status: "SENT",
//         metaMessageId: echo.id || undefined,
//       },
//     });

//     await prisma.conversation.update({
//       where: { id: conversation.id },
//       data: {
//         lastMessage: text,
//         // The business itself just replied from their phone, so the
//         // bot shouldn't jump in on this thread.
//         botEnabled: false,
//       },
//     });

//     console.log("Mirrored WhatsApp Business App message into CRM:", echo.id);
//   }
// };

// // ============================================
// // HANDLE: "smb_app_state_sync" field  — COEXISTENCE
// // ============================================
// // Contacts from the business's phone address book — synced once
// // right after onboarding, then again whenever the business adds,
// // edits, or removes a contact. We only use this to enrich EXISTING
// // customers by phone number; we never auto-create new CRM customers
// // from this webhook.
// const handleSmbAppStateSyncField = async (value) => {
//   const phoneNumberId = value?.metadata?.phone_number_id;
//   const account = await findAccountByPhoneNumberId(phoneNumberId);

//   const syncItems = value?.state_sync || [];

//   if (account && account.contactsSyncStatus === "REQUESTED") {
//     await prisma.whatsAppAccount
//       .update({
//         where: { id: account.id },
//         data: { contactsSyncStatus: "IN_PROGRESS" },
//       })
//       .catch(() => {});
//   }

//   for (const item of syncItems) {
//     if (item.type !== "contact") continue;

//     const phone = item.contact?.phone_number;
//     if (!phone) continue;

//     if (item.action === "remove") {
//       console.log("Contact removed from WhatsApp Business App:", phone);
//       continue;
//     }

//     const fullName = item.contact?.full_name;
//     if (!fullName) continue;

//     try {
//       // Only fill in a name for customers who don't already have one —
//       // never overwrite data the agent has already entered in the CRM.
//       await prisma.customer.updateMany({
//         where: { phone, OR: [{ name: null }, { name: "" }] },
//         data: { name: fullName },
//       });
//     } catch (err) {
//       console.error("Failed to sync contact name:", err);
//     }
//   }
// };

// // ============================================
// // HANDLE: "history" field  — COEXISTENCE
// // ============================================
// // Up to 180 days of 1:1 chat history, delivered in phases/chunks. A
// // history webhook with error code 2593109 means the business declined
// // to share their chat history. Media message bodies arrive in a
// // separate follow-up webhook, so media_placeholder rows are skipped
// // here (they carry no content yet).
// const handleHistoryField = async (value) => {
//   const phoneNumberId = value?.metadata?.phone_number_id;
//   const account = await findAccountByPhoneNumberId(phoneNumberId);

//   const historyChunks = value?.history || [];

//   for (const chunk of historyChunks) {
//     // Business declined to share their chat history (or another
//     // history-sync error occurred).
//     if (chunk.errors?.length) {
//       console.log("History sync declined or failed:", chunk.errors[0]?.title);

//       if (account) {
//         await prisma.whatsAppAccount
//           .update({
//             where: { id: account.id },
//             data: { historySyncStatus: "DECLINED" },
//           })
//           .catch(() => {});
//       }
//       continue;
//     }

//     const { phase, progress } = chunk.metadata || {};

//     for (const thread of chunk.threads || []) {
//       const customerPhone = thread.id;
//       if (!customerPhone) continue;

//       const conversation = await getOrCreateConversation(customerPhone, accountContextFor(account));

//       for (const historyMessage of thread.messages || []) {
//         if (historyMessage.id) {
//           const alreadySaved = await prisma.message.findUnique({
//             where: { metaMessageId: historyMessage.id },
//           });
//           if (alreadySaved) continue;
//         }

//         // Media contents arrive in a separate follow-up webhook —
//         // skip the placeholder row itself; there's nothing to show yet.
//         if (historyMessage.type === "media_placeholder") continue;

//         const isFromBusiness =
//           account && historyMessage.from === account.displayPhoneNumber;

//         const text =
//           historyMessage.text?.body ||
//           `[${historyMessage.type || "unsupported"} message]`;

//         try {
//           await prisma.message.create({
//             data: {
//               conversationId: conversation.id,
//               content: text,
//               sender: isFromBusiness ? "AGENT" : "CUSTOMER",
//               messageType: "TEXT",
//               status: historyMessage.history_context?.status || "DELIVERED",
//               metaMessageId: historyMessage.id || undefined,
//               createdAt: historyMessage.timestamp
//                 ? new Date(Number(historyMessage.timestamp) * 1000)
//                 : undefined,
//             },
//           });
//         } catch (err) {
//           // Safe to ignore duplicate metaMessageId races from redelivery
//           console.error("Failed to save history message:", err.message);
//         }
//       }
//     }

//     console.log(`History sync progress: phase ${phase}, ${progress}%`);

//     if (account && progress === 100) {
//       await prisma.whatsAppAccount
//         .update({
//           where: { id: account.id },
//           data: { historySyncStatus: "COMPLETED" },
//         })
//         .catch(() => {});
//     }
//   }
// };

// // ============================================
// // HANDLE: "account_update" field
// // ============================================
// // Fired when the business disconnects the Cloud API link from their
// // phone (Settings > Account > Business Platform > Disconnect), or
// // when Meta offboards/reconnects the WABA. Applies to Coexistence
// // numbers, but harmless to handle for every number.
// const handleAccountUpdateField = async (value) => {
//   const event = value?.event;
//   const phone = value?.phone_number;

//   console.log("Account update event:", event, phone);

//   if (!phone) return;

//   // Digit-based match, so "919876543210" finds "+91 98765 43210".
//   const account = await findAccountByDisplayPhone(phone);

//   if (!account) {
//     console.log(
//       "No WhatsApp account found for account_update. Payload:",
//       JSON.stringify(value)
//     );
//     return;
//   }

//   if (event === "PARTNER_REMOVED") {
//     const reason = value?.disconnection_info?.reason;
//     console.log("WhatsApp account disconnected by business. Reason:", reason);

//     await prisma.whatsAppAccount.update({
//       where: { id: account.id },
//       data: { status: "DISCONNECTED", disconnectedAt: new Date() },
//     });
//   }

//   if (event === "ACCOUNT_OFFBOARDED") {
//     await prisma.whatsAppAccount.update({
//       where: { id: account.id },
//       data: { status: "DISCONNECTED", disconnectedAt: new Date() },
//     });
//   }

//   if (event === "ACCOUNT_RECONNECTED") {
//     // A disconnect from the CRM deletes the stored token, so without a
//     // token we must NOT show "Connected" — the admin has to reconnect.
//     if (!account.whatsappAccessToken) {
//       console.log(
//         "ACCOUNT_RECONNECTED ignored — no stored access token for account",
//         account.id
//       );
//     } else {
//       await prisma.whatsAppAccount.update({
//         where: { id: account.id },
//         data: { status: "CONNECTED", disconnectedAt: null },
//       });
//     }
//   }
// };

// // ============================================
// // WEBHOOK VERIFICATION (Meta calls this once when you save the
// // callback URL + verify token in the App Dashboard)
// // ============================================
// router.get("/", (req, res) => {
//   const mode = req.query["hub.mode"];
//   const token = req.query["hub.verify_token"];
//   const challenge = req.query["hub.challenge"];

//   if (
//     mode === "subscribe" &&
//     token === process.env.VERIFY_TOKEN
//   ) {
//     console.log("Webhook Verified");
//     return res.status(200).send(challenge);
//   }

//   return res.sendStatus(403);
// });

// // ============================================
// // WEBHOOK EVENTS
// // ============================================
// router.post("/", async (req, res) => {
//   try {
//     const entries = req.body.entry || [];

//     for (const entry of entries) {
//       const changes = entry.changes || [];

//       for (const change of changes) {
//         const { field, value } = change;

//         switch (field) {
//           case "messages":
//             await handleMessagesField(value);
//             break;

//           case "smb_message_echoes":
//             await handleSmbMessageEchoesField(value);
//             break;

//           case "smb_app_state_sync":
//             await handleSmbAppStateSyncField(value);
//             break;

//           case "history":
//             await handleHistoryField(value);
//             break;

//           case "account_update":
//             await handleAccountUpdateField(value);
//             break;

//           default:
//             console.log("Unhandled webhook field:", field);
//         }
//       }
//     }

//     return res.sendStatus(200);
//   } catch (error) {
//     console.error(error);
//     return res.sendStatus(500);
//   }
// });

// module.exports = router;


const express = require("express");
const router = express.Router();
const prisma = require("../config/prisma");
const { findAccountByDisplayPhone } = require("../utils/whatsappAccountMatcher");
// NEW: keeps campaign recipients (delivered / read / failed) up to date
const {
  applyCampaignDeliveryStatus,
  describeStatusError,
} = require("../services/campaignDeliveryService");
const { canCompanySendMessages } = require("../utils/companyAccess");

const {
  getOrCreateConversation,
} = require("../helpers/conversationHelper");

const {
  saveIncomingMessage,
} = require("../helpers/messageHelper");

const { sendTextMessage } = require("../services/whatsappService");
const { getAutoReply } = require("../services/aiService");

// ============================================
// AI AUTO-REPLY (any provider: Gemini, OpenAI, Claude, Grok, ...)
// ============================================
// Fetches the AI reply, sends it to the customer on WhatsApp, and
// saves it as a BOT message. Runs after the webhook has already
// responded to Meta's request, so a slow/failed AI call never
// delays or breaks message delivery for the customer's inbound message.
//
// Safeguards:
//  - one reply pipeline per conversation at a time (no duplicate or
//    out-of-order replies when a customer sends several messages fast)
//  - if the customer sends another message while the AI is thinking, the
//    stale reply is discarded and regenerated with the full context
//  - bot is re-checked right before sending, so an agent who takes
//    over mid-generation is never talked over
//  - BOT message stores Meta's message id so delivery status updates
//    work and the Coexistence echo handler doesn't mistake it for a
//    manual agent message (which would switch the bot off)
const activeReplies = new Set();
const MAX_REGENERATIONS = 3;

const attemptAutoReply = async (conversationId) => {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { customer: true, whatsappAccount: true },
  });

  if (!conversation || !conversation.botEnabled) return "done";

  // Expired / inactive companies cannot send messages — this includes
  // AI auto-replies. Incoming messages are still saved (view-only).
  if (!(await canCompanySendMessages(conversation.companyId))) {
    console.log(
      "AI auto-reply skipped: company subscription is inactive or expired. companyId:",
      conversation.companyId
    );
    return "done";
  }

  const recipientPhone = conversation.phone || conversation.customer?.phone;
  if (!recipientPhone) {
    console.error("Cannot send AI auto-reply: conversation has no phone number");
    return "done";
  }

  // Fall back to the company's connected number if this conversation
  // was never linked to a WhatsApp account.
  let whatsappAccount = conversation.whatsappAccount;
  if (!whatsappAccount) {
    whatsappAccount = await prisma.whatsAppAccount.findFirst({
      where: { companyId: conversation.companyId, status: "CONNECTED" },
    });
  }

  if (!whatsappAccount) {
    console.error("Cannot send AI auto-reply: no WhatsApp account on this conversation");
    return "done";
  }

  // Latest customer message at the moment we start generating
  const latestCustomerMessage = await prisma.message.findFirst({
    where: { conversationId, sender: "CUSTOMER" },
    orderBy: { createdAt: "desc" },
  });

  if (!latestCustomerMessage) return "done";

  const result = await getAutoReply(conversationId);

  if (!result.success) {
    console.error("AI did not return a reply:", result.error);
    return "done";
  }

  // Customer wrote again while the AI was thinking -> throw this reply
  // away and answer the whole burst of messages in one go.
  const newerCustomerMessages = await prisma.message.count({
    where: {
      conversationId,
      sender: "CUSTOMER",
      createdAt: { gt: latestCustomerMessage.createdAt },
    },
  });

  if (newerCustomerMessages > 0) return "stale";

  // Re-check: an agent may have taken over (bot switched off) or the
  // master switch may have been turned off while we were waiting.
  const fresh = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { botEnabled: true },
  });

  if (!fresh || !fresh.botEnabled) return "done";

  const sendResult = await sendTextMessage(
    recipientPhone,
    result.reply,
    whatsappAccount
  );

  if (!sendResult.success) {
    console.error("Failed to send AI auto-reply on WhatsApp:", sendResult.error);
    return "done";
  }

  const metaMessageId = sendResult.data?.messages?.[0]?.id || undefined;

  const botMessage = await prisma.message.create({
    data: {
      conversationId,
      content: result.reply,
      sender: "BOT",
      messageType: "TEXT",
      status: "SENT",
      metaMessageId,
    },
  });

  await prisma.conversation.update({
    where: { id: conversationId },
    data: { lastMessage: result.reply },
  });

  console.log("Auto-reply sent:", botMessage.id);
  return "done";
};

const triggerAutoReply = async (conversationId) => {
  if (activeReplies.has(conversationId)) {
    // A pipeline is already running for this chat. It will notice the
    // newer customer message and regenerate, so nothing to do here.
    return;
  }

  activeReplies.add(conversationId);

  try {
    for (let i = 0; i < MAX_REGENERATIONS; i++) {
      const outcome = await attemptAutoReply(conversationId);
      if (outcome !== "stale") break;
    }
  } finally {
    activeReplies.delete(conversationId);
  }
};

// ============================================
// FIND THE WHATSAPP ACCOUNT A WEBHOOK BELONGS TO
// ============================================
// Every webhook "value" object carries metadata.phone_number_id.
// We use it to resolve which company/account this event is for, so
// conversations and messages get linked correctly — this matters for
// EVERY number, not just Coexistence ones.
const findAccountByPhoneNumberId = async (phoneNumberId) => {
  if (!phoneNumberId) return null;
  return prisma.whatsAppAccount.findUnique({ where: { phoneNumberId } });
};

const accountContextFor = (account) =>
  account
    ? { companyId: account.companyId, whatsappAccountId: account.id }
    : null;

// ============================================
// HANDLE: "messages" field
// ============================================
// Normal inbound customer messages + outbound delivery statuses.
// Same logic whether the number is Coexistence or API-only.
const handleMessagesField = async (value) => {
  const phoneNumberId = value?.metadata?.phone_number_id;
  const account = await findAccountByPhoneNumberId(phoneNumberId);

  const message = value?.messages?.[0];
  const statuses = value?.statuses;

  if (message) {
    const phone = message.from;

    // Fall back for non-text messages (image/sticker/voice/location/
    // button or interactive replies) so the incoming message still
    // gets saved instead of throwing on a required "content" field.
    const text =
      message.text?.body ||
      message.button?.text ||
      message.interactive?.button_reply?.title ||
      message.interactive?.list_reply?.title ||
      `[${message.type || "unsupported"} message]`;

    console.log("Phone :", phone);
    console.log("Message :", text);

    const conversation = await getOrCreateConversation(phone, accountContextFor(account));

    console.log("Conversation ID :", conversation.id);
    if (conversation.customer) {
      console.log("Customer :", conversation.customer.name);
    } else {
      console.log("Customer : Not linked yet");
    }

    await saveIncomingMessage(conversation.id, text);
    console.log("Message saved successfully");

    // Only fires when this specific conversation has the bot toggle
    // ON. If an agent already sent a manual reply, botEnabled would
    // have been flipped off elsewhere.
    if (conversation.botEnabled) {
      triggerAutoReply(conversation.id).catch((err) => {
        console.error("Auto-reply pipeline failed:", err);
      });
    }
  }

  // Delivery status updates (sent/delivered/read/failed) for messages
  // we sent out. Matched back to our Message row via metaMessageId so
  // failures are visible instead of silently disappearing.
  if (statuses && statuses.length > 0) {
    for (const statusEvent of statuses) {
      const metaMessageId = statusEvent.id;
      const newStatus = statusEvent.status; // sent | delivered | read | failed
      const failureReason =
        statusEvent.errors?.[0]?.title ||
        statusEvent.errors?.[0]?.message ||
        null;

      console.log("Status update:", metaMessageId, newStatus, failureReason || "");

      if (!metaMessageId) continue;

      try {
        await prisma.message.updateMany({
          where: { metaMessageId },
          data: {
            status: newStatus ? newStatus.toUpperCase() : undefined,
            failureReason,
          },
        });
      } catch (err) {
        console.error("Failed to update message status:", err);
      }

      // NEW: also update the campaign recipient (if it was a campaign message)
      try {
        await applyCampaignDeliveryStatus(
          metaMessageId,
          newStatus,
          describeStatusError(statusEvent.errors?.[0])
        );
      } catch (err) {
        console.error("Failed to update campaign delivery status:", err);
      }
    }
  }
};

// ============================================
// HANDLE: "smb_message_echoes" field  — COEXISTENCE
// ============================================
// A message the business sent from their phone (WhatsApp Business
// app, or a linked companion device) after being onboarded onto
// Coexistence. Mirror it into the CRM inbox as if an agent sent it.
const handleSmbMessageEchoesField = async (value) => {
  const phoneNumberId = value?.metadata?.phone_number_id;
  const account = await findAccountByPhoneNumberId(phoneNumberId);

  const echoes = value?.message_echoes || [];

  for (const echo of echoes) {
    const customerPhone = echo.to;
    if (!customerPhone) continue;

    const text =
      echo.text?.body ||
      echo.button?.text ||
      echo.interactive?.button_reply?.title ||
      `[${echo.type || "unsupported"} message from phone]`;

    const conversation = await getOrCreateConversation(customerPhone, accountContextFor(account));

    // Avoid saving the same echo twice if Meta redelivers the webhook
    if (echo.id) {
      const alreadySaved = await prisma.message.findUnique({
        where: { metaMessageId: echo.id },
      });
      if (alreadySaved) continue;
    }

    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        content: text,
        sender: "AGENT",
        messageType: "TEXT",
        status: "SENT",
        metaMessageId: echo.id || undefined,
      },
    });

    await prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        lastMessage: text,
        // The business itself just replied from their phone, so the
        // bot shouldn't jump in on this thread.
        botEnabled: false,
      },
    });

    console.log("Mirrored WhatsApp Business App message into CRM:", echo.id);
  }
};

// ============================================
// HANDLE: "smb_app_state_sync" field  — COEXISTENCE
// ============================================
// Contacts from the business's phone address book — synced once
// right after onboarding, then again whenever the business adds,
// edits, or removes a contact. We only use this to enrich EXISTING
// customers by phone number; we never auto-create new CRM customers
// from this webhook.
const handleSmbAppStateSyncField = async (value) => {
  const phoneNumberId = value?.metadata?.phone_number_id;
  const account = await findAccountByPhoneNumberId(phoneNumberId);

  const syncItems = value?.state_sync || [];

  if (account && account.contactsSyncStatus === "REQUESTED") {
    await prisma.whatsAppAccount
      .update({
        where: { id: account.id },
        data: { contactsSyncStatus: "IN_PROGRESS" },
      })
      .catch(() => {});
  }

  for (const item of syncItems) {
    if (item.type !== "contact") continue;

    const phone = item.contact?.phone_number;
    if (!phone) continue;

    if (item.action === "remove") {
      console.log("Contact removed from WhatsApp Business App:", phone);
      continue;
    }

    const fullName = item.contact?.full_name;
    if (!fullName) continue;

    try {
      // Only fill in a name for customers who don't already have one —
      // never overwrite data the agent has already entered in the CRM.
      await prisma.customer.updateMany({
        where: { phone, OR: [{ name: null }, { name: "" }] },
        data: { name: fullName },
      });
    } catch (err) {
      console.error("Failed to sync contact name:", err);
    }
  }
};

// ============================================
// HANDLE: "history" field  — COEXISTENCE
// ============================================
// Up to 180 days of 1:1 chat history, delivered in phases/chunks. A
// history webhook with error code 2593109 means the business declined
// to share their chat history. Media message bodies arrive in a
// separate follow-up webhook, so media_placeholder rows are skipped
// here (they carry no content yet).
const handleHistoryField = async (value) => {
  const phoneNumberId = value?.metadata?.phone_number_id;
  const account = await findAccountByPhoneNumberId(phoneNumberId);

  const historyChunks = value?.history || [];

  for (const chunk of historyChunks) {
    // Business declined to share their chat history (or another
    // history-sync error occurred).
    if (chunk.errors?.length) {
      console.log("History sync declined or failed:", chunk.errors[0]?.title);

      if (account) {
        await prisma.whatsAppAccount
          .update({
            where: { id: account.id },
            data: { historySyncStatus: "DECLINED" },
          })
          .catch(() => {});
      }
      continue;
    }

    const { phase, progress } = chunk.metadata || {};

    for (const thread of chunk.threads || []) {
      const customerPhone = thread.id;
      if (!customerPhone) continue;

      const conversation = await getOrCreateConversation(customerPhone, accountContextFor(account));

      for (const historyMessage of thread.messages || []) {
        if (historyMessage.id) {
          const alreadySaved = await prisma.message.findUnique({
            where: { metaMessageId: historyMessage.id },
          });
          if (alreadySaved) continue;
        }

        // Media contents arrive in a separate follow-up webhook —
        // skip the placeholder row itself; there's nothing to show yet.
        if (historyMessage.type === "media_placeholder") continue;

        const isFromBusiness =
          account && historyMessage.from === account.displayPhoneNumber;

        const text =
          historyMessage.text?.body ||
          `[${historyMessage.type || "unsupported"} message]`;

        try {
          await prisma.message.create({
            data: {
              conversationId: conversation.id,
              content: text,
              sender: isFromBusiness ? "AGENT" : "CUSTOMER",
              messageType: "TEXT",
              status: historyMessage.history_context?.status || "DELIVERED",
              metaMessageId: historyMessage.id || undefined,
              createdAt: historyMessage.timestamp
                ? new Date(Number(historyMessage.timestamp) * 1000)
                : undefined,
            },
          });
        } catch (err) {
          // Safe to ignore duplicate metaMessageId races from redelivery
          console.error("Failed to save history message:", err.message);
        }
      }
    }

    console.log(`History sync progress: phase ${phase}, ${progress}%`);

    if (account && progress === 100) {
      await prisma.whatsAppAccount
        .update({
          where: { id: account.id },
          data: { historySyncStatus: "COMPLETED" },
        })
        .catch(() => {});
    }
  }
};

// ============================================
// HANDLE: "account_update" field
// ============================================
// Fired when the business disconnects the Cloud API link from their
// phone (Settings > Account > Business Platform > Disconnect), or
// when Meta offboards/reconnects the WABA. Applies to Coexistence
// numbers, but harmless to handle for every number.
const handleAccountUpdateField = async (value) => {
  const event = value?.event;
  const phone = value?.phone_number;

  console.log("Account update event:", event, phone);

  if (!phone) return;

  // Digit-based match, so "919876543210" finds "+91 98765 43210".
  const account = await findAccountByDisplayPhone(phone);

  if (!account) {
    console.log(
      "No WhatsApp account found for account_update. Payload:",
      JSON.stringify(value)
    );
    return;
  }

  if (event === "PARTNER_REMOVED") {
    const reason = value?.disconnection_info?.reason;
    console.log("WhatsApp account disconnected by business. Reason:", reason);

    await prisma.whatsAppAccount.update({
      where: { id: account.id },
      data: { status: "DISCONNECTED", disconnectedAt: new Date() },
    });
  }

  if (event === "ACCOUNT_OFFBOARDED") {
    await prisma.whatsAppAccount.update({
      where: { id: account.id },
      data: { status: "DISCONNECTED", disconnectedAt: new Date() },
    });
  }

  if (event === "ACCOUNT_RECONNECTED") {
    // A disconnect from the CRM deletes the stored token, so without a
    // token we must NOT show "Connected" — the admin has to reconnect.
    if (!account.whatsappAccessToken) {
      console.log(
        "ACCOUNT_RECONNECTED ignored — no stored access token for account",
        account.id
      );
    } else {
      await prisma.whatsAppAccount.update({
        where: { id: account.id },
        data: { status: "CONNECTED", disconnectedAt: null },
      });
    }
  }
};

// ============================================
// WEBHOOK VERIFICATION (Meta calls this once when you save the
// callback URL + verify token in the App Dashboard)
// ============================================
router.get("/", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (
    mode === "subscribe" &&
    token === process.env.VERIFY_TOKEN
  ) {
    console.log("Webhook Verified");
    return res.status(200).send(challenge);
  }

  return res.sendStatus(403);
});

// ============================================
// WEBHOOK EVENTS
// ============================================
router.post("/", async (req, res) => {
  try {
    const entries = req.body.entry || [];

    for (const entry of entries) {
      const changes = entry.changes || [];

      for (const change of changes) {
        const { field, value } = change;

        switch (field) {
          case "messages":
            await handleMessagesField(value);
            break;

          case "smb_message_echoes":
            await handleSmbMessageEchoesField(value);
            break;

          case "smb_app_state_sync":
            await handleSmbAppStateSyncField(value);
            break;

          case "history":
            await handleHistoryField(value);
            break;

          case "account_update":
            await handleAccountUpdateField(value);
            break;

          default:
            console.log("Unhandled webhook field:", field);
        }
      }
    }

    return res.sendStatus(200);
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
});

module.exports = router;