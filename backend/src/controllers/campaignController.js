// const prisma = require("../config/prisma");

// const {
//   sendTemplateMessage,
//   sendCampaignImageTemplate,
//   sendCampaignMediaTemplate, // 👈 NEW: VIDEO / DOCUMENT header templates
// } = require("../services/whatsappService");

// const { generateCampaign } = require("../services/geminiService");

// const { notifyAdmins } = require("../services/notificationService");

// const {
//   uploadCampaignImage,
// } = require("../services/cloudinaryService");

// const {
//   getOrCreateSaaSConversation,
// } = require("../helpers/saasConversationHelper");

// const { logAction } = require("../services/auditLogService");
// // 👈 NEW: reads the plan limit "Campaign sends per customer" (set in Super Admin)
// const { getCompanyFeatureContext } = require("../services/planFeatureService");
// // 👈 NEW: extra parameters needed to send a template with a copy-code button
// const { buildButtonSendComponents } = require("../utils/templateButtons");
// // 👈 NEW: fills {{1}}, {{2}}, {{3}}... per customer for campaigns
// const {
//   validateVariableValues,
//   resolveVariablesForCustomer,
// } = require("../utils/templateVariables");

// // 👈 NEW: reads `variableValues` from the request (FormData sends it as a JSON string).
// // Returns undefined when the field was not sent, otherwise an array.
// const parseVariableValues = (raw) => {
//   if (raw === undefined) return undefined;
//   if (raw === null || raw === "") return [];

//   let parsed = raw;

//   if (typeof raw === "string") {
//     try {
//       parsed = JSON.parse(raw);
//     } catch (error) {
//       throw new Error("Invalid template variable values.");
//     }
//   }

//   if (!Array.isArray(parsed)) {
//     throw new Error("Invalid template variable values.");
//   }

//   return parsed.map((item) => ({
//     index: Number(item?.index),
//     source: item?.source,
//     value:
//       typeof item?.value === "string" ? item.value.trim() : "",
//   }));
// };

// // =====================================================
// // build the text that was ACTUALLY sent, for local display
// // =====================================================
// // templateParams is the same array already sent to Meta
// // ([customer.name, campaign.messageContent].slice(0, variableCount)).
// // This replaces {{1}}, {{2}}, etc. in the raw template body with
// // those same values, so the CRM conversation shows exactly what the
// // recipient received — instead of the raw unfilled template text,
// // and instead of campaign.messageContent alone (which is only ever
// // a value for {{2}}, not the whole message).
// const buildSentMessageContent = (templateContent, templateParams) => {
//   let result = templateContent || "";

//   templateParams.forEach((value, index) => {
//     const variableNumber = index + 1;
//     const pattern = new RegExp(`\\{\\{\\s*${variableNumber}\\s*\\}\\}`, "g");
//     result = result.replace(pattern, value || "");
//   });

//   return result;
// };

// // =====================================================
// // CORE SEND LOOP (shared by sendCampaign & resendCampaign)
// // =====================================================
// // Sends the template to exactly the recipients passed in
// // (`recipientsToSend`), and returns how many succeeded/failed.
// // Does NOT touch campaign.status or counts — the caller decides
// // how to persist that, since a full send vs. a partial/targeted
// // send need different bookkeeping (reset vs. increment).
// // How many customers are sent to at the SAME time.
// // Change with CAMPAIGN_CONCURRENCY in .env (default 10, allowed 1-30).
// // Use a lower number (e.g. 5) if Meta shows rate-limit errors.
// const CAMPAIGN_CONCURRENCY = Math.min(
//   30,
//   Math.max(1, parseInt(process.env.CAMPAIGN_CONCURRENCY, 10) || 10)
// );

// // =====================================================
// // RETRY ON TEMPORARY META ERRORS
// // =====================================================
// // Rate-limit / "try again later" errors from Meta are retried up to
// // 3 times (waits about 2s, 4s, 8s). Permanent errors (wrong number,
// // template problem, etc.) are NOT retried. A timeout is NOT retried
// // either, because the message may already have reached the customer
// // and retrying could send it twice.
// const CAMPAIGN_RETRY_MAX = 3;
// const TEMPORARY_META_CODES = new Set([2, 4, 17, 32, 341, 613, 80007, 130429, 131016]);

// const isTemporaryMetaError = (error) => {
//   if (!error) return false;

//   // Network problem where the request never reached Meta
//   if (typeof error === "string") {
//     return /ECONNREFUSED|ENOTFOUND|EAI_AGAIN/i.test(error);
//   }

//   const metaError = error.error || error;

//   if (metaError.is_transient === true) return true;

//   return TEMPORARY_META_CODES.has(Number(metaError.code));
// };

// const sendWithRetry = async (sendFn) => {
//   let result = await sendFn();

//   for (
//     let attempt = 1;
//     attempt <= CAMPAIGN_RETRY_MAX &&
//     !result?.success &&
//     isTemporaryMetaError(result?.error);
//     attempt++
//   ) {
//     const waitMs = 2000 * 2 ** (attempt - 1) + Math.floor(Math.random() * 500);

//     console.log(
//       `Meta temporary error - retry ${attempt}/${CAMPAIGN_RETRY_MAX} in ${waitMs}ms`
//     );

//     await new Promise((resolve) => setTimeout(resolve, waitMs));

//     result = await sendFn();
//   }

//   return result;
// };

// // =====================================================
// // PLAN LIMIT: "Campaign sends per customer"
// // =====================================================
// // Set per plan in Super Admin (Plans -> Features & Limits).
// // Example: limit 3 => the SAME campaign reaches the SAME customer at most
// // 3 times. Only successful sends are counted (CampaignRecipient.sendCount).
// // No limit saved / Unlimited => returns null and nothing is blocked.
// const getSendCap = async (companyId) => {
//   try {
//     const ctx = await getCompanyFeatureContext(companyId, { fresh: true });
//     const limit = ctx?.config?.campaignSendsPerCustomer?.limit;

//     return Number.isInteger(limit) && limit > 0 ? limit : null;
//   } catch (error) {
//     console.error("Send cap lookup failed (nothing blocked):", error.message);
//     return null;
//   }
// };

// // Splits recipients into those who may still receive the campaign
// // and those who already reached the limit.
// const splitBySendCap = (recipients, cap) => {
//   if (!cap) return { allowed: recipients, skipped: [] };

//   const allowed = [];
//   const skipped = [];

//   recipients.forEach((recipient) => {
//     if ((recipient.sendCount || 0) >= cap) skipped.push(recipient);
//     else allowed.push(recipient);
//   });

//   return { allowed, skipped };
// };

// // Short text added to messages, e.g. " 5 customer(s) skipped (limit of 3 sends reached)."
// const skippedText = (skippedCount, cap) =>
//   skippedCount > 0
//     ? ` ${skippedCount} customer(s) skipped (limit of ${cap} send(s) per customer reached).`
//     : "";

// const sendToRecipients = async (
//   campaign,
//   recipientsToSend,
//   whatsappAccount,
//   companyId,
//   onProgress = null // NEW (optional): called after every batch with { sentCount, failedCount }
// ) => {
//   let sentCount = 0;
//   let failedCount = 0;

//   // 👈 NEW: drop customers who already received this campaign the maximum
//   // number of times allowed by the plan. This is the real safety check, so it
//   // also protects the scheduled campaigns and any double click.
//   const sendCap = await getSendCap(companyId);
//   const capSplit = splitBySendCap(recipientsToSend, sendCap);
//   recipientsToSend = capSplit.allowed;
//   const skippedCount = capSplit.skipped.length;

//   // FIX: count DISTINCT variables by the highest number used, not how many
//   // times {{n}} appears. "Hi {{1}} ... thanks {{1}}" is ONE variable, but the
//   // old .match().length counted it as 2, so an extra value was sent and Meta
//   // rejected the message.
//   const variableCount = Math.max(
//     0,
//     ...[...campaign.template.content.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map(
//       (match) => Number(match[1])
//     )
//   );

//   // Sends to ONE customer (conversation + Meta call) and returns what
//   // happened. The database saving for the whole batch is done together
//   // afterwards in flushBatch (far fewer database calls).
//   const processRecipient = async (recipient) => {
//     const customer = recipient.customer;

//     if (!customer || !customer.phone) {
//       failedCount++;

//       return { recipient, ok: false };
//     }

//     try {
//       // =====================================================
//       // CONVERSATION
//       // =====================================================

//       let conversation = await getOrCreateSaaSConversation(
//         companyId,
//         whatsappAccount.id,
//         customer.phone
//       );

//       // =====================================================
//       // SEND TEMPLATE
//       // =====================================================

//       let result;

//       // 👈 CHANGED: campaigns with saved variable settings fill ANY number
//       // of variables per customer. Older campaigns (no saved settings)
//       // keep the old behaviour: {{1}} = customer name, {{2}} = messageContent.
//       let templateParams;

//       if (
//         Array.isArray(campaign.variableValues) &&
//         campaign.variableValues.length > 0
//       ) {
//         templateParams = resolveVariablesForCustomer(
//           campaign.template.content,
//           campaign.variableValues,
//           customer
//         ).list;
//       } else {
//         const allPossibleParams = [
//           customer.name,
//           campaign.messageContent || "",
//         ];

//         templateParams = allPossibleParams.slice(0, variableCount);
//       }

//       // 👈 NEW: empty unless the template has a copy-code button
//       const buttonComponents = buildButtonSendComponents(
//         campaign.template.buttons
//       );

//       // 👈 NEW: a template with a VIDEO / DOCUMENT header sends the file
//       // saved on the template (nothing to upload in the campaign).
//       const templateMediaType = campaign.template.headerType;
//       const templateMediaUrl =
//         typeof campaign.template.headerContent === "string"
//           ? campaign.template.headerContent.trim()
//           : "";

//       const sendsTemplateMedia =
//         (templateMediaType === "VIDEO" || templateMediaType === "DOCUMENT") &&
//         templateMediaUrl !== "";

//       if (sendsTemplateMedia) {
//         result = await sendWithRetry(() =>
//           sendCampaignMediaTemplate(
//             customer.phone,
//             campaign.template.name,
//             templateMediaType,
//             templateMediaUrl,
//             templateParams,
//             campaign.template.language || "en_US",
//             whatsappAccount,
//             buttonComponents,
//             `${campaign.template.name}.pdf`
//           )
//         );
//       } else if (campaign.imageUrl) {
//         result = await sendWithRetry(() =>
//           sendCampaignImageTemplate(
//             customer.phone,
//             campaign.template.name,
//             campaign.imageUrl,
//             templateParams,
//             campaign.template.language || "en_US",
//             whatsappAccount,
//             buttonComponents // 👈 NEW
//           )
//         );
//       } else {
//         result = await sendWithRetry(() =>
//           sendTemplateMessage(
//             customer.phone,
//             campaign.template.name,
//             templateParams,
//             whatsappAccount,
//             campaign.template.language || "en_US",
//             buttonComponents // 👈 NEW
//           )
//         );
//       }

//       // =====================================================
//       // SUCCESS
//       // =====================================================

//       if (result?.success) {
//         const metaMessageId = result.data?.messages?.[0]?.id || null;

//         sentCount++;

//         // Show the template body with {{1}}, {{2}} etc. actually
//         // filled in with templateParams — the same values just sent
//         // to Meta — instead of the raw messageContent field.
//         const sentContent = buildSentMessageContent(
//           campaign.template.content,
//           templateParams
//         );

//         return {
//           recipient,
//           ok: true,
//           conversationId: conversation.id,
//           metaMessageId,
//           sentContent,
//         };
//       }

//       // Failed: log it (successful sends are no longer logged one by one)
//       console.log(`WhatsApp send failed for ${customer.phone}:`, result?.error);

//       failedCount++;

//       return { recipient, ok: false };
//     } catch (error) {
//       console.error(`Campaign send failed for ${customer.phone}:`, error);

//       failedCount++;

//       return { recipient, ok: false };
//     }
//   };

//   // Template buttons are saved with every sent message so the chat can show them
//   const messageButtons =
//     Array.isArray(campaign.template.buttons) &&
//     campaign.template.buttons.length > 0
//       ? campaign.template.buttons
//       : undefined;

//   // =====================================================
//   // SAVE A WHOLE BATCH TOGETHER
//   // =====================================================
//   // Before: 3 database calls per customer (recipient status, message,
//   // conversation). Now: one transaction per batch of customers.
//   // If the batch save ever fails, it falls back to saving one by one
//   // exactly like the old code did.
//   const flushBatch = async (outcomes) => {
//     const sentOutcomes = outcomes.filter((o) => o.ok);
//     const failedOutcomes = outcomes.filter((o) => !o.ok);

//     try {
//       const writes = [];

//       if (sentOutcomes.length > 0) {
//         writes.push(
//           prisma.campaignRecipient.updateMany({
//             where: { id: { in: sentOutcomes.map((o) => o.recipient.id) } },
//             data: {
//               status: "SENT",
//               sentAt: new Date(),
//               sendCount: { increment: 1 }, // 👈 NEW
//             },
//           })
//         );

//         writes.push(
//           prisma.message.createMany({
//             data: sentOutcomes.map((o) => ({
//               conversationId: o.conversationId,
//               sender: "AGENT",
//               content: o.sentContent,
//               imageUrl: campaign.imageUrl,
//               messageType: campaign.imageUrl ? "IMAGE" : "TEXT",
//               status: "SENT",
//               metaMessageId: o.metaMessageId,
//               buttons: messageButtons,
//             })),
//           })
//         );

//         // lastMessage is different for every customer (their name is in it)
//         sentOutcomes.forEach((o) => {
//           writes.push(
//             prisma.conversation.update({
//               where: { id: o.conversationId },
//               data: { lastMessage: o.sentContent },
//             })
//           );
//         });
//       }

//       if (failedOutcomes.length > 0) {
//         writes.push(
//           prisma.campaignRecipient.updateMany({
//             where: { id: { in: failedOutcomes.map((o) => o.recipient.id) } },
//             data: { status: "FAILED" },
//           })
//         );
//       }

//       if (writes.length > 0) {
//         await prisma.$transaction(writes);
//       }
//     } catch (batchError) {
//       console.error(
//         "Batch save failed, saving one by one:",
//         batchError.message
//       );

//       for (const o of sentOutcomes) {
//         try {
//           await prisma.campaignRecipient.update({
//             where: { id: o.recipient.id },
//             data: {
//               status: "SENT",
//               sentAt: new Date(),
//               sendCount: { increment: 1 }, // 👈 NEW
//             },
//           });

//           await prisma.message.create({
//             data: {
//               conversationId: o.conversationId,
//               sender: "AGENT",
//               content: o.sentContent,
//               imageUrl: campaign.imageUrl,
//               messageType: campaign.imageUrl ? "IMAGE" : "TEXT",
//               status: "SENT",
//               metaMessageId: o.metaMessageId,
//               buttons: messageButtons,
//             },
//           });

//           await prisma.conversation.update({
//             where: { id: o.conversationId },
//             data: { lastMessage: o.sentContent },
//           });
//         } catch (singleError) {
//           console.error("Save failed for one customer:", singleError.message);
//         }
//       }

//       for (const o of failedOutcomes) {
//         try {
//           await prisma.campaignRecipient.update({
//             where: { id: o.recipient.id },
//             data: { status: "FAILED" },
//           });
//         } catch (singleError) {
//           console.error("Save failed for one customer:", singleError.message);
//         }
//       }
//     }
//   };

//   // Send in batches of CAMPAIGN_CONCURRENCY customers at the same time.
//   // allSettled => one customer failing never stops the others.
//   for (let i = 0; i < recipientsToSend.length; i += CAMPAIGN_CONCURRENCY) {
//     const batch = recipientsToSend.slice(i, i + CAMPAIGN_CONCURRENCY);

//     const settled = await Promise.allSettled(
//       batch.map((recipient) => processRecipient(recipient))
//     );

//     const outcomes = settled.map((item, index) => {
//       if (item.status === "fulfilled") return item.value;

//       // Should not happen (processRecipient catches its own errors)
//       failedCount++;
//       return { recipient: batch[index], ok: false };
//     });

//     await flushBatch(outcomes);

//     if (typeof onProgress === "function") {
//       try {
//         await onProgress({ sentCount, failedCount });
//       } catch (progressError) {
//         console.error("Campaign progress update failed:", progressError.message);
//       }
//     }
//   }

//   return { sentCount, failedCount, skippedCount };
// };

// // =====================================================
// // CREATE CAMPAIGN
// // =====================================================

// exports.createCampaign = async (req, res) => {
//   try {
//     let { name, type, templateId, messageContent, scheduledAt, customerIds } =
//       req.body;

//     // 👈 NEW: values for {{1}}, {{2}}, {{3}}...
//     let variableValues;

//     try {
//       variableValues = parseVariableValues(req.body.variableValues);
//     } catch (parseError) {
//       return res.status(400).json({
//         success: false,
//         message: parseError.message,
//       });
//     }

//     const companyId = req.user.companyId;
//     const createdById = req.user.userId;

//     if (!customerIds) {
//       customerIds = [];
//     } else if (!Array.isArray(customerIds)) {
//       customerIds = [customerIds];
//     }

//     customerIds = customerIds.filter(Boolean).map((id) => String(id));
//     customerIds = [...new Set(customerIds)];

//     if (!name || !name.trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "Campaign name is required.",
//       });
//     }

//     if (!type) {
//       return res.status(400).json({
//         success: false,
//         message: "Campaign type is required.",
//       });
//     }

//     let template = null;

//     if (templateId) {
//       template = await prisma.template.findFirst({
//         where: { id: String(templateId), companyId },
//       });

//       if (!template) {
//         return res.status(404).json({
//           success: false,
//           message: "Selected template was not found.",
//         });
//       }

//       if (template.status !== "APPROVED") {
//         return res.status(400).json({
//           success: false,
//           message: "Only approved WhatsApp templates can be used for campaigns.",
//         });
//       }

//       // 👈 NEW: every {{n}} of the template needs a value
//       if (variableValues && variableValues.length > 0) {
//         const variableCheck = validateVariableValues(
//           template.content,
//           variableValues
//         );

//         if (!variableCheck.ok) {
//           return res.status(400).json({
//             success: false,
//             message: variableCheck.message,
//           });
//         }
//       }
//     }

//     let validCustomerIds = [];

//     if (customerIds.length > 0) {
//       const customers = await prisma.customer.findMany({
//         where: { id: { in: customerIds }, companyId },
//         select: { id: true },
//       });

//       validCustomerIds = customers.map((customer) => String(customer.id));

//       const invalidCustomerIds = customerIds.filter(
//         (id) => !validCustomerIds.includes(id)
//       );

//       if (invalidCustomerIds.length > 0) {
//         return res.status(400).json({
//           success: false,
//           message: "One or more selected customers do not belong to your company.",
//           invalidCustomerIds,
//         });
//       }
//     }

//     let imageUrl = null;

//     if (req.file) {
//       const uploadResult = await uploadCampaignImage(req.file);
//       imageUrl = uploadResult?.imageUrl || null;
//     }

//     let campaignStatus = "DRAFT";

//     if (scheduledAt) {
//       const scheduleDate = new Date(scheduledAt);

//       if (isNaN(scheduleDate.getTime())) {
//         return res.status(400).json({
//           success: false,
//           message: "Invalid scheduled date.",
//         });
//       }

//       if (scheduleDate <= new Date()) {
//         return res.status(400).json({
//           success: false,
//           message: "Scheduled time must be in the future.",
//         });
//       }

//       campaignStatus = "SCHEDULED";
//     }

//     const campaign = await prisma.campaign.create({
//       data: {
//         companyId,
//         name: name.trim(),
//         type,
//         templateId: template ? template.id : null,
//         messageContent: messageContent?.trim() || null,
//         // 👈 NEW
//         ...(variableValues !== undefined && { variableValues }),
//         status: campaignStatus,
//         scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
//         audienceCount: validCustomerIds.length,
//         totalRecipients: validCustomerIds.length,
//         imageUrl,
//         createdById,
//         recipients: {
//           create: validCustomerIds.map((customerId) => ({ customerId })),
//         },
//       },
//       include: {
//         createdBy: { select: { id: true, name: true, email: true } },
//         template: {
//           select: {
//             id: true,
//             name: true,
//             language: true,
//             category: true,
//             messageType: true,
//             content: true,
//             status: true,
//           },
//         },
//         recipients: { include: { customer: true } },
//       },
//     });

//     notifyAdmins({
//       companyId,
//       title: "New Campaign",
//       message: `${campaign.name} has been created.`,
//       type: "CAMPAIGN",
//     }).catch(console.error);

//     logAction({
//       req,
//       action: "CREATE",
//       module: "CAMPAIGN",
//       entityId: campaign.id,
//       entityName: campaign.name,
//     });

//     return res.status(201).json({
//       success: true,
//       message: scheduledAt
//         ? "Campaign scheduled successfully."
//         : "Campaign created successfully.",
//       data: campaign,
//     });
//   } catch (error) {
//     console.error("Create Campaign Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to create campaign.",
//       error: error.message,
//     });
//   }
// };

// // =====================================================
// // GET ALL CAMPAIGNS
// // =====================================================

// exports.getCampaigns = async (req, res) => {
//   try {
//     const companyId = req.user.companyId;

//     const campaigns = await prisma.campaign.findMany({
//       where: { companyId },
//       include: {
//         createdBy: { select: { id: true, name: true, email: true } },
//         template: {
//           select: {
//             id: true,
//             name: true,
//             language: true,
//             category: true,
//             messageType: true,
//             content: true,
//             status: true,
//           },
//         },
//         _count: { select: { recipients: true } },
//       },
//       orderBy: { createdAt: "desc" },
//     });

//     return res.status(200).json({
//       success: true,
//       count: campaigns.length,
//       data: campaigns,
//     });
//   } catch (error) {
//     console.error("Get Campaigns Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to fetch campaigns.",
//       error: error.message,
//     });
//   }
// };

// // =====================================================
// // GET CAMPAIGN BY ID
// // =====================================================

// exports.getCampaignById = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const companyId = req.user.companyId;

//     const campaign = await prisma.campaign.findFirst({
//       where: { id, companyId },
//       include: {
//         createdBy: { select: { id: true, name: true, email: true } },
//         template: {
//           select: {
//             id: true,
//             name: true,
//             language: true,
//             category: true,
//             messageType: true,
//             content: true,
//             status: true,
//           },
//         },
//         recipients: {
//           include: { customer: true },
//           orderBy: { createdAt: "desc" },
//         },
//       },
//     });

//     if (!campaign) {
//       return res.status(404).json({
//         success: false,
//         message: "Campaign not found.",
//       });
//     }

//     return res.status(200).json({ success: true, data: campaign });
//   } catch (error) {
//     console.error("Get Campaign Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to fetch campaign.",
//       error: error.message,
//     });
//   }
// };

// // =====================================================
// // UPDATE CAMPAIGN
// // =====================================================

// exports.updateCampaign = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const companyId = req.user.companyId;

//     const { name, type, templateId, messageContent, status, scheduledAt } =
//       req.body;

//     // 👈 NEW: values for {{1}}, {{2}}, {{3}}...
//     let variableValues;

//     try {
//       variableValues = parseVariableValues(req.body.variableValues);
//     } catch (parseError) {
//       return res.status(400).json({
//         success: false,
//         message: parseError.message,
//       });
//     }

//     const existingCampaign = await prisma.campaign.findFirst({
//       where: { id, companyId },
//     });

//     if (!existingCampaign) {
//       return res.status(404).json({
//         success: false,
//         message: "Campaign not found.",
//       });
//     }

//     // Completed / failed campaigns CAN be edited now (so the parameters can
//     // be changed and the campaign sent again). Only a campaign that is
//     // sending right this moment is locked, to avoid changing it mid-send.
//     if (existingCampaign.status === "SENDING") {
//       return res.status(400).json({
//         success: false,
//         message: "A campaign that is currently sending cannot be edited.",
//       });
//     }

//     let validatedTemplateId = existingCampaign.templateId;

//     if (templateId !== undefined) {
//       if (!templateId) {
//         validatedTemplateId = null;
//       } else {
//         const template = await prisma.template.findFirst({
//           where: { id: String(templateId), companyId },
//         });

//         if (!template) {
//           return res.status(404).json({
//             success: false,
//             message: "Selected template was not found.",
//           });
//         }

//         if (template.status !== "APPROVED") {
//           return res.status(400).json({
//             success: false,
//             message: "Only approved templates can be used for campaigns.",
//           });
//         }

//         validatedTemplateId = template.id;
//       }
//     }

//     // 👈 NEW: validate the variable values against the FINAL template, and
//     // clear old values if the template was changed without sending new ones
//     // (values of the previous template would not fit the new one).
//     let finalVariableValues = variableValues;

//     if (variableValues && variableValues.length > 0 && validatedTemplateId) {
//       const finalTemplate = await prisma.template.findFirst({
//         where: { id: String(validatedTemplateId), companyId },
//       });

//       const variableCheck = validateVariableValues(
//         finalTemplate?.content || "",
//         variableValues
//       );

//       if (!variableCheck.ok) {
//         return res.status(400).json({
//           success: false,
//           message: variableCheck.message,
//         });
//       }
//     } else if (
//       variableValues === undefined &&
//       validatedTemplateId !== existingCampaign.templateId
//     ) {
//       finalVariableValues = [];
//     }

//     let imageUrl = existingCampaign.imageUrl;

//     if (req.file) {
//       const uploadResult = await uploadCampaignImage(req.file);
//       imageUrl = uploadResult?.imageUrl || existingCampaign.imageUrl;
//     }

//     let finalScheduledAt = existingCampaign.scheduledAt;
//     let finalStatus = status || existingCampaign.status;

//     if (scheduledAt !== undefined) {
//       if (scheduledAt) {
//         const scheduleDate = new Date(scheduledAt);

//         if (isNaN(scheduleDate.getTime())) {
//           return res.status(400).json({
//             success: false,
//             message: "Invalid scheduled date.",
//           });
//         }

//         if (scheduleDate <= new Date()) {
//           return res.status(400).json({
//             success: false,
//             message: "Scheduled time must be in the future.",
//           });
//         }

//         finalScheduledAt = scheduleDate;
//         finalStatus = "SCHEDULED";
//       } else {
//         finalScheduledAt = null;

//         if (finalStatus === "SCHEDULED") {
//           finalStatus = "DRAFT";
//         }
//       }
//     }

//     const campaign = await prisma.campaign.update({
//       where: { id },
//       data: {
//         ...(name !== undefined && { name: name.trim() }),
//         ...(type !== undefined && { type }),
//         templateId: validatedTemplateId,
//         ...(messageContent !== undefined && {
//           messageContent: messageContent?.trim() || null,
//         }),
//         // 👈 NEW
//         ...(finalVariableValues !== undefined && {
//           variableValues: finalVariableValues,
//         }),
//         status: finalStatus,
//         scheduledAt: finalScheduledAt,
//         imageUrl,
//       },
//       include: {
//         createdBy: { select: { id: true, name: true, email: true } },
//         template: {
//           select: {
//             id: true,
//             name: true,
//             language: true,
//             category: true,
//             messageType: true,
//             content: true,
//             status: true,
//           },
//         },
//         _count: { select: { recipients: true } },
//       },
//     });

//     logAction({
//       req,
//       action: "UPDATE",
//       module: "CAMPAIGN",
//       entityId: campaign.id,
//       entityName: campaign.name,
//       changes: {
//         before: {
//           status: existingCampaign.status,
//           templateId: existingCampaign.templateId,
//           scheduledAt: existingCampaign.scheduledAt,
//         },
//         after: {
//           status: campaign.status,
//           templateId: campaign.templateId,
//           scheduledAt: campaign.scheduledAt,
//         },
//       },
//     });

//     return res.status(200).json({
//       success: true,
//       message: "Campaign updated successfully.",
//       data: campaign,
//     });
//   } catch (error) {
//     console.error("Update Campaign Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to update campaign.",
//       error: error.message,
//     });
//   }
// };

// // =====================================================
// // DELETE CAMPAIGN
// // =====================================================

// exports.deleteCampaign = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const companyId = req.user.companyId;

//     const campaign = await prisma.campaign.findFirst({
//       where: { id, companyId },
//     });

//     if (!campaign) {
//       return res.status(404).json({
//         success: false,
//         message: "Campaign not found.",
//       });
//     }

//     if (campaign.status === "SENDING") {
//       return res.status(400).json({
//         success: false,
//         message: "A campaign that is currently sending cannot be deleted.",
//       });
//     }

//     await prisma.campaign.delete({ where: { id } });

//     logAction({
//       req,
//       action: "DELETE",
//       module: "CAMPAIGN",
//       entityId: campaign.id,
//       entityName: campaign.name,
//     });

//     return res.status(200).json({
//       success: true,
//       message: "Campaign deleted successfully.",
//     });
//   } catch (error) {
//     console.error("Delete Campaign Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to delete campaign.",
//       error: error.message,
//     });
//   }
// };

// // =====================================================
// // GENERATE AI CAMPAIGN
// // =====================================================

// exports.generateAICampaign = async (req, res) => {
//   try {
//     const { prompt } = req.body;

//     if (!prompt || prompt.trim() === "") {
//       return res.status(400).json({
//         success: false,
//         message: "Prompt is required.",
//       });
//     }

//     const campaign = await generateCampaign(prompt);

//     return res.status(200).json({
//       success: true,
//       message: "AI campaign generated successfully.",
//       data: campaign,
//     });
//   } catch (error) {
//     console.error("Generate AI Campaign Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to generate campaign.",
//       error: error.message,
//     });
//   }
// };

// // =====================================================
// // SEND CAMPAIGN  (unrestricted — any campaign, any time,
// // optionally targeted at specific recipients)
// // =====================================================
// //
// // Body:
// //   campaignId   (required)
// //   recipientIds (optional array of customerIds) — if provided,
// //                only those recipients on this campaign are sent
// //                to this run. If omitted, every recipient attached
// //                to the campaign is sent to.
// //
// // There is NO status check here anymore. DRAFT, SCHEDULED,
// // COMPLETED, FAILED, or even mid-SENDING — this will always run.
// // That also means nothing stops you from firing two sends for the
// // same campaign back-to-back; if that ever becomes a problem later,
// // a lightweight lock can be added, but per your request nothing is
// // blocked today.
// //

// exports.sendCampaign = async (req, res) => {
//   try {
//     console.log("========== SEND CAMPAIGN ==========");

//     const { campaignId } = req.body;
//     const recipientIds = req.body.recipientIds || req.body.customerIds || null;

//     const companyId = req.user.companyId;

//     const whatsappAccount = await prisma.whatsAppAccount.findFirst({
//       where: { companyId, status: "CONNECTED" },
//     });

//     if (!whatsappAccount) {
//       return res.status(400).json({
//         success: false,
//         message: "No connected WhatsApp account found for this company.",
//       });
//     }

//     if (!campaignId) {
//       return res.status(400).json({
//         success: false,
//         message: "Campaign ID is required.",
//       });
//     }

//     const campaign = await prisma.campaign.findFirst({
//       where: { id: String(campaignId), companyId },
//       include: {
//         template: true,
//         recipients: { include: { customer: true } },
//       },
//     });

//     if (!campaign) {
//       return res.status(404).json({
//         success: false,
//         message: "Campaign not found.",
//       });
//     }

//     if (!campaign.templateId) {
//       return res.status(400).json({
//         success: false,
//         message: "This campaign does not have a WhatsApp template selected.",
//       });
//     }

//     if (!campaign.template) {
//       return res.status(400).json({
//         success: false,
//         message: "Campaign template not found.",
//       });
//     }

//     if (campaign.template.status !== "APPROVED") {
//       return res.status(400).json({
//         success: false,
//         message: "The selected WhatsApp template is not approved.",
//       });
//     }

//     // A campaign can now be created without an audience, so only a FULL
//     // send (no recipientIds) requires existing recipients. A targeted send
//     // attaches the selected customers below.
//     const hasRecipientFilter =
//       Array.isArray(recipientIds) && recipientIds.length > 0;

//     if (
//       !hasRecipientFilter &&
//       (!campaign.recipients || campaign.recipients.length === 0)
//     ) {
//       return res.status(400).json({
//         success: false,
//         message: "Please select at least one customer.",
//       });
//     }

//     // =====================================================
//     // TARGET RECIPIENTS
//     // =====================================================
//     // No filter => everyone already on the campaign (a "full" send).
//     // Filter given => only those customerIds (a "targeted" send).
//     //
//     // Important: a targeted customerId does NOT have to already be a
//     // campaign recipient. If it isn't yet, we attach it now — this is
//     // what lets SendCampaignModal pick from ALL customers, not just
//     // ones originally added when the campaign was created.

//     const isTargeted = Array.isArray(recipientIds) && recipientIds.length > 0;

//     let targetRecipients;

//     if (isTargeted) {
//       const requestedIds = [...new Set(recipientIds.map(String))];

//       const existingRecipients = campaign.recipients.filter((r) =>
//         requestedIds.includes(String(r.customerId))
//       );

//       const existingCustomerIds = existingRecipients.map((r) =>
//         String(r.customerId)
//       );

//       const newCustomerIds = requestedIds.filter(
//         (id) => !existingCustomerIds.includes(id)
//       );

//       let newlyAttachedRecipients = [];

//       if (newCustomerIds.length > 0) {
//         // Make sure these customers actually belong to this company
//         // before attaching them to the campaign.
//         const validCustomers = await prisma.customer.findMany({
//           where: { id: { in: newCustomerIds }, companyId },
//         });

//         if (validCustomers.length > 0) {
//           await prisma.campaignRecipient.createMany({
//             data: validCustomers.map((customer) => ({
//               campaignId: campaign.id,
//               customerId: customer.id,
//             })),
//             skipDuplicates: true,
//           });

//           newlyAttachedRecipients = await prisma.campaignRecipient.findMany({
//             where: {
//               campaignId: campaign.id,
//               customerId: { in: validCustomers.map((c) => c.id) },
//             },
//             include: { customer: true },
//           });
//         }
//       }

//       targetRecipients = [...existingRecipients, ...newlyAttachedRecipients];
//     } else {
//       targetRecipients = campaign.recipients;
//     }

//     if (targetRecipients.length === 0) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "None of the given recipients could be found for your company.",
//       });
//     }

//     // 👈 NEW: plan limit "Campaign sends per customer"
//     const sendCap = await getSendCap(companyId);
//     const capCheck = splitBySendCap(targetRecipients, sendCap);

//     if (sendCap && capCheck.allowed.length === 0) {
//       return res.status(400).json({
//         success: false,
//         message: `Every selected customer has already received this campaign ${sendCap} time(s). Your plan allows ${sendCap} send(s) per customer for one campaign.`,
//       });
//     }

//     // =====================================================
//     // MARK CAMPAIGN AS SENDING
//     // =====================================================
//     // Full send: reset counters, this run's numbers are the whole story.
//     // Targeted send: leave existing counters alone, we'll increment after.

//     await prisma.campaign.update({
//       where: { id: campaign.id },
//       data: isTargeted
//         ? { status: "SENDING" }
//         : {
//             status: "SENDING",
//             startedAt: new Date(),
//             totalRecipients: campaign.recipients.length,
//             audienceCount: campaign.recipients.length,
//             sentCount: 0,
//             deliveredCount: 0,
//             readCount: 0,
//             failedCount: 0,
//           },
//     });

//     // =====================================================
//     // SEND
//     // =====================================================

//     // Reply to the browser NOW. The sending continues in the background,
//     // so a big campaign never times out and the screen is not stuck waiting.
//     res.status(200).json({
//       success: true,
//       message: `Campaign sending started for ${capCheck.allowed.length} customer(s). Progress will update shortly.${skippedText(capCheck.skipped.length, sendCap)}`,
//       data: {
//         campaignId: campaign.id,
//         status: "SENDING",
//         recipientsThisRun: capCheck.allowed.length,
//         skippedCount: capCheck.skipped.length, // 👈 NEW
//       },
//     });

//     // ---------- BACKGROUND SENDING ----------
//     (async () => {
//       try {
//         const { sentCount, failedCount } = await sendToRecipients(
//           campaign,
//           targetRecipients,
//           whatsappAccount,
//           companyId,
//           // Live progress only for a full send (counters were reset to 0).
//           // A targeted send adds its numbers at the end, as before.
//           isTargeted
//             ? null
//             : async ({ sentCount: sent, failedCount: failed }) => {
//                 await prisma.campaign.update({
//                   where: { id: campaign.id },
//                   data: { sentCount: sent, failedCount: failed },
//                 });
//               }
//         );

//         // =====================================================
//         // FINAL CAMPAIGN STATUS / COUNTS
//         // =====================================================

//         // In case new customers were attached to the campaign above,
//         // recount from the DB so totals stay accurate either way.
//         const currentRecipientCount = await prisma.campaignRecipient.count({
//           where: { campaignId: campaign.id },
//         });

//         const completedCampaign = await prisma.campaign.update({
//           where: { id: campaign.id },
//           data: isTargeted
//             ? {
//                 // targeted: add this run's results on top of whatever was there
//                 sentCount: { increment: sentCount },
//                 failedCount: { increment: failedCount },
//                 totalRecipients: currentRecipientCount,
//                 audienceCount: currentRecipientCount,
//                 status: "COMPLETED",
//                 completedAt: new Date(),
//               }
//             : {
//                 // full send: this run's numbers are the whole campaign's numbers
//                 status: sentCount === 0 && failedCount > 0 ? "FAILED" : "COMPLETED",
//                 completedAt: new Date(),
//                 sentCount,
//                 failedCount,
//                 totalRecipients: campaign.recipients.length,
//                 audienceCount: campaign.recipients.length,
//               },
//         });

//         logAction({
//           req,
//           action: "UPDATE",
//           module: "CAMPAIGN",
//           entityId: campaign.id,
//           entityName: campaign.name,
//           changes: {
//             after: {
//               status: completedCampaign.status,
//               targeted: isTargeted,
//               recipientsThisRun: targetRecipients.length,
//               sentCount,
//               failedCount,
//             },
//           },
//         });
//       } catch (backgroundError) {
//         console.error("Background Send Campaign Error:", backgroundError);

//         // Never leave the campaign stuck on SENDING
//         await prisma.campaign
//           .update({
//             where: { id: campaign.id },
//             data: { status: "FAILED", completedAt: new Date() },
//           })
//           .catch(() => {});
//       }
//     })();

//     return;
//   } catch (error) {
//     console.error("Send Campaign Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to send campaign.",
//       error: error.message,
//     });
//   }
// };

// // =====================================================
// // RESEND CAMPAIGN
// // =====================================================
// // Kept for your existing frontend button/API call. Now it's just
// // a full send (every recipient again) with no status restriction —
// // there's nothing left for it to guard against, since sendCampaign
// // itself no longer blocks. It resets counters the same way a full
// // sendCampaign run does.
// //

// exports.resendCampaign = async (req, res) => {
//   try {
//     console.log("========== RESEND CAMPAIGN ==========");

//     const { campaignId } = req.body;
//     const companyId = req.user.companyId;

//     const whatsappAccount = await prisma.whatsAppAccount.findFirst({
//       where: { companyId, status: "CONNECTED" },
//     });

//     if (!whatsappAccount) {
//       return res.status(400).json({
//         success: false,
//         message: "No connected WhatsApp account found for this company.",
//       });
//     }

//     if (!campaignId) {
//       return res.status(400).json({
//         success: false,
//         message: "Campaign ID is required.",
//       });
//     }

//     const campaign = await prisma.campaign.findFirst({
//       where: { id: String(campaignId), companyId },
//       include: {
//         template: true,
//         recipients: { include: { customer: true } },
//       },
//     });

//     if (!campaign) {
//       return res.status(404).json({
//         success: false,
//         message: "Campaign not found.",
//       });
//     }

//     if (!campaign.templateId || !campaign.template) {
//       return res.status(400).json({
//         success: false,
//         message: "This campaign does not have a WhatsApp template selected.",
//       });
//     }

//     if (campaign.template.status !== "APPROVED") {
//       return res.status(400).json({
//         success: false,
//         message: "The selected WhatsApp template is not approved.",
//       });
//     }

//     if (!campaign.recipients || campaign.recipients.length === 0) {
//       return res.status(400).json({
//         success: false,
//         message: "Please select at least one customer.",
//       });
//     }

//     // 👈 NEW: plan limit "Campaign sends per customer"
//     const sendCap = await getSendCap(companyId);
//     const capCheck = splitBySendCap(campaign.recipients, sendCap);

//     if (sendCap && capCheck.allowed.length === 0) {
//       return res.status(400).json({
//         success: false,
//         message: `Every customer has already received this campaign ${sendCap} time(s). Your plan allows ${sendCap} send(s) per customer for one campaign.`,
//       });
//     }

//     await prisma.campaign.update({
//       where: { id: campaign.id },
//       data: {
//         status: "SENDING",
//         startedAt: new Date(),
//         totalRecipients: campaign.recipients.length,
//         audienceCount: campaign.recipients.length,
//         sentCount: 0,
//         deliveredCount: 0,
//         readCount: 0,
//         failedCount: 0,
//       },
//     });

//     // Reply now, keep sending in the background (same as sendCampaign)
//     res.status(200).json({
//       success: true,
//       message: `Campaign resend started for ${capCheck.allowed.length} customer(s). Progress will update shortly.${skippedText(capCheck.skipped.length, sendCap)}`,
//       data: {
//         campaignId: campaign.id,
//         status: "SENDING",
//         totalRecipients: campaign.recipients.length,
//         skippedCount: capCheck.skipped.length, // 👈 NEW
//       },
//     });

//     (async () => {
//       try {
//         const { sentCount, failedCount } = await sendToRecipients(
//           campaign,
//           campaign.recipients,
//           whatsappAccount,
//           companyId,
//           async ({ sentCount: sent, failedCount: failed }) => {
//             await prisma.campaign.update({
//               where: { id: campaign.id },
//               data: { sentCount: sent, failedCount: failed },
//             });
//           }
//         );

//         const finalStatus = sentCount === 0 && failedCount > 0 ? "FAILED" : "COMPLETED";

//         await prisma.campaign.update({
//           where: { id: campaign.id },
//           data: {
//             status: finalStatus,
//             completedAt: new Date(),
//             sentCount,
//             failedCount,
//             totalRecipients: campaign.recipients.length,
//             audienceCount: campaign.recipients.length,
//           },
//         });

//         logAction({
//           req,
//           action: "UPDATE",
//           module: "CAMPAIGN",
//           entityId: campaign.id,
//           entityName: campaign.name,
//           changes: {
//             after: {
//               status: finalStatus,
//               totalRecipients: campaign.recipients.length,
//               sentCount,
//               failedCount,
//             },
//           },
//         });
//       } catch (backgroundError) {
//         console.error("Background Resend Campaign Error:", backgroundError);

//         await prisma.campaign
//           .update({
//             where: { id: campaign.id },
//             data: { status: "FAILED", completedAt: new Date() },
//           })
//           .catch(() => {});
//       }
//     })();

//     return;
//   } catch (error) {
//     console.error("Resend Campaign Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to resend campaign.",
//       error: error.message,
//     });
//   }
// };

// // =====================================================
// // GET CAMPAIGN RECIPIENTS
// // =====================================================

// exports.getCampaignRecipients = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const companyId = req.user.companyId;

//     const campaign = await prisma.campaign.findFirst({
//       where: { id, companyId },
//       select: { id: true },
//     });

//     if (!campaign) {
//       return res.status(404).json({
//         success: false,
//         message: "Campaign not found.",
//       });
//     }

//     const recipients = await prisma.campaignRecipient.findMany({
//       where: { campaignId: id },
//       include: { customer: true },
//       orderBy: { createdAt: "desc" },
//     });

//     return res.status(200).json({
//       success: true,
//       count: recipients.length,
//       data: recipients,
//     });
//   } catch (error) {
//     console.error("Get Campaign Recipients Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to fetch campaign recipients.",
//       error: error.message,
//     });
//   }
// };

// // =====================================================
// // PROCESS SCHEDULED CAMPAIGNS  (ADD AT THE VERY END of
// // backend/src/controllers/campaignController.js)
// // =====================================================
// // Called every minute by jobs/campaignScheduler.js.
// // Finds SCHEDULED campaigns whose time has arrived and sends them
// // using the SAME sendToRecipients() loop used by the Send button.
// // No req/res needed - it runs in the background.

// const markScheduledCampaignFailed = async (campaign, reason) => {
//   await prisma.campaign.update({
//     where: { id: campaign.id },
//     data: { status: "FAILED", completedAt: new Date() },
//   });

//   notifyAdmins({
//     companyId: campaign.companyId,
//     title: "Scheduled Campaign Failed",
//     message: `${campaign.name} could not be sent: ${reason}`,
//     type: "CAMPAIGN",
//   }).catch(console.error);
// };

// exports.processScheduledCampaigns = async () => {
//   const dueCampaigns = await prisma.campaign.findMany({
//     where: {
//       status: "SCHEDULED",
//       scheduledAt: { lte: new Date() },
//     },
//     select: { id: true },
//     orderBy: { scheduledAt: "asc" },
//     take: 20,
//   });

//   for (const due of dueCampaigns) {
//     // CLAIM the campaign. Only one run can change SCHEDULED -> SENDING,
//     // so it can never be sent twice (even with two server instances).
//     const claimed = await prisma.campaign.updateMany({
//       where: { id: due.id, status: "SCHEDULED" },
//       data: { status: "SENDING", startedAt: new Date() },
//     });

//     if (claimed.count === 0) continue;

//     let campaign = null;

//     try {
//       campaign = await prisma.campaign.findUnique({
//         where: { id: due.id },
//         include: {
//           template: true,
//           recipients: { include: { customer: true } },
//         },
//       });

//       if (!campaign) continue;

//       if (!campaign.template || campaign.template.status !== "APPROVED") {
//         await markScheduledCampaignFailed(
//           campaign,
//           "template is missing or not approved."
//         );
//         continue;
//       }

//       if (!campaign.recipients || campaign.recipients.length === 0) {
//         await markScheduledCampaignFailed(campaign, "no customers selected.");
//         continue;
//       }

//       const whatsappAccount = await prisma.whatsAppAccount.findFirst({
//         where: { companyId: campaign.companyId, status: "CONNECTED" },
//       });

//       if (!whatsappAccount) {
//         await markScheduledCampaignFailed(
//           campaign,
//           "no connected WhatsApp account."
//         );
//         continue;
//       }

//       const { sentCount, failedCount, skippedCount } = await sendToRecipients(
//         campaign,
//         campaign.recipients,
//         whatsappAccount,
//         campaign.companyId
//       );

//       await prisma.campaign.update({
//         where: { id: campaign.id },
//         data: {
//           status: sentCount === 0 && failedCount > 0 ? "FAILED" : "COMPLETED",
//           completedAt: new Date(),
//           sentCount,
//           failedCount,
//           deliveredCount: 0,
//           readCount: 0,
//           totalRecipients: campaign.recipients.length,
//           audienceCount: campaign.recipients.length,
//         },
//       });

//       notifyAdmins({
//         companyId: campaign.companyId,
//         title: "Scheduled Campaign Sent",
//         message: `${campaign.name}: ${sentCount} sent, ${failedCount} failed${
//           skippedCount > 0 ? `, ${skippedCount} skipped (send limit reached)` : ""
//         }.`,
//         type: "CAMPAIGN",
//       }).catch(console.error);
//     } catch (error) {
//       console.error(`Scheduled campaign ${due.id} failed:`, error);

//       await prisma.campaign
//         .update({
//           where: { id: due.id },
//           data: { status: "FAILED", completedAt: new Date() },
//         })
//         .catch(console.error);
//     }
//   }
// };






const prisma = require("../config/prisma");

const {
  sendTemplateMessage,
  sendCampaignImageTemplate,
  sendCampaignMediaTemplate, // 👈 NEW: VIDEO / DOCUMENT header templates
} = require("../services/whatsappService");

const { generateCampaign } = require("../services/geminiService");

const { notifyAdmins } = require("../services/notificationService");

const {
  uploadCampaignImage,
} = require("../services/cloudinaryService");

const {
  getOrCreateSaaSConversation,
} = require("../helpers/saasConversationHelper");

const { logAction } = require("../services/auditLogService");
// 👈 NEW: reads the plan limit "Campaign sends per customer" (set in Super Admin)
const { getCompanyFeatureContext } = require("../services/planFeatureService");
// 👈 NEW: extra parameters needed to send a template with a copy-code button
const { buildButtonSendComponents } = require("../utils/templateButtons");
// 👈 NEW: fills {{1}}, {{2}}, {{3}}... per customer for campaigns
const {
  validateVariableValues,
  resolveVariablesForCustomer,
} = require("../utils/templateVariables");

// 👈 NEW: reads `variableValues` from the request (FormData sends it as a JSON string).
// Returns undefined when the field was not sent, otherwise an array.
const parseVariableValues = (raw) => {
  if (raw === undefined) return undefined;
  if (raw === null || raw === "") return [];

  let parsed = raw;

  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      throw new Error("Invalid template variable values.");
    }
  }

  if (!Array.isArray(parsed)) {
    throw new Error("Invalid template variable values.");
  }

  return parsed.map((item) => ({
    index: Number(item?.index),
    source: item?.source,
    value:
      typeof item?.value === "string" ? item.value.trim() : "",
  }));
};

// =====================================================
// build the text that was ACTUALLY sent, for local display
// =====================================================
// templateParams is the same array already sent to Meta
// ([customer.name, campaign.messageContent].slice(0, variableCount)).
// This replaces {{1}}, {{2}}, etc. in the raw template body with
// those same values, so the CRM conversation shows exactly what the
// recipient received — instead of the raw unfilled template text,
// and instead of campaign.messageContent alone (which is only ever
// a value for {{2}}, not the whole message).
const buildSentMessageContent = (templateContent, templateParams) => {
  let result = templateContent || "";

  templateParams.forEach((value, index) => {
    const variableNumber = index + 1;
    const pattern = new RegExp(`\\{\\{\\s*${variableNumber}\\s*\\}\\}`, "g");
    result = result.replace(pattern, value || "");
  });

  return result;
};

// =====================================================
// CORE SEND LOOP (shared by sendCampaign & resendCampaign)
// =====================================================
// Sends the template to exactly the recipients passed in
// (`recipientsToSend`), and returns how many succeeded/failed.
// Does NOT touch campaign.status or counts — the caller decides
// how to persist that, since a full send vs. a partial/targeted
// send need different bookkeeping (reset vs. increment).
// How many customers are sent to at the SAME time.
// Change with CAMPAIGN_CONCURRENCY in .env (default 10, allowed 1-30).
// Use a lower number (e.g. 5) if Meta shows rate-limit errors.
const CAMPAIGN_CONCURRENCY = Math.min(
  30,
  Math.max(1, parseInt(process.env.CAMPAIGN_CONCURRENCY, 10) || 10)
);

// =====================================================
// RETRY ON TEMPORARY META ERRORS
// =====================================================
// Rate-limit / "try again later" errors from Meta are retried up to
// 3 times (waits about 2s, 4s, 8s). Permanent errors (wrong number,
// template problem, etc.) are NOT retried. A timeout is NOT retried
// either, because the message may already have reached the customer
// and retrying could send it twice.
const CAMPAIGN_RETRY_MAX = 3;
const TEMPORARY_META_CODES = new Set([2, 4, 17, 32, 341, 613, 80007, 130429, 131016]);

const isTemporaryMetaError = (error) => {
  if (!error) return false;

  // Network problem where the request never reached Meta
  if (typeof error === "string") {
    return /ECONNREFUSED|ENOTFOUND|EAI_AGAIN/i.test(error);
  }

  const metaError = error.error || error;

  if (metaError.is_transient === true) return true;

  return TEMPORARY_META_CODES.has(Number(metaError.code));
};

const sendWithRetry = async (sendFn) => {
  let result = await sendFn();

  for (
    let attempt = 1;
    attempt <= CAMPAIGN_RETRY_MAX &&
    !result?.success &&
    isTemporaryMetaError(result?.error);
    attempt++
  ) {
    const waitMs = 2000 * 2 ** (attempt - 1) + Math.floor(Math.random() * 500);

    console.log(
      `Meta temporary error - retry ${attempt}/${CAMPAIGN_RETRY_MAX} in ${waitMs}ms`
    );

    await new Promise((resolve) => setTimeout(resolve, waitMs));

    result = await sendFn();
  }

  return result;
};

// =====================================================
// PLAN LIMIT: "Campaign sends per customer"
// =====================================================
// Set per plan in Super Admin (Plans -> Features & Limits).
// Example: limit 3 => the SAME campaign reaches the SAME customer at most
// 3 times. Only successful sends are counted (CampaignRecipient.sendCount).
// No limit saved / Unlimited => returns null and nothing is blocked.
const getSendCap = async (companyId) => {
  try {
    const ctx = await getCompanyFeatureContext(companyId, { fresh: true });
    const limit = ctx?.config?.campaignSendsPerCustomer?.limit;

    return Number.isInteger(limit) && limit > 0 ? limit : null;
  } catch (error) {
    console.error("Send cap lookup failed (nothing blocked):", error.message);
    return null;
  }
};

// Splits recipients into those who may still receive the campaign
// and those who already reached the limit.
const splitBySendCap = (recipients, cap) => {
  if (!cap) return { allowed: recipients, skipped: [] };

  const allowed = [];
  const skipped = [];

  recipients.forEach((recipient) => {
    if ((recipient.sendCount || 0) >= cap) skipped.push(recipient);
    else allowed.push(recipient);
  });

  return { allowed, skipped };
};

// Short text added to messages, e.g. " 5 customer(s) skipped (limit of 3 sends reached)."
const skippedText = (skippedCount, cap) =>
  skippedCount > 0
    ? ` ${skippedCount} customer(s) skipped (limit of ${cap} send(s) per customer reached).`
    : "";

const sendToRecipients = async (
  campaign,
  recipientsToSend,
  whatsappAccount,
  companyId,
  onProgress = null // NEW (optional): called after every batch with { sentCount, failedCount }
) => {
  let sentCount = 0;
  let failedCount = 0;

  // 👈 NEW: drop customers who already received this campaign the maximum
  // number of times allowed by the plan. This is the real safety check, so it
  // also protects the scheduled campaigns and any double click.
  const sendCap = await getSendCap(companyId);
  const capSplit = splitBySendCap(recipientsToSend, sendCap);
  recipientsToSend = capSplit.allowed;
  const skippedCount = capSplit.skipped.length;

  // FIX: count DISTINCT variables by the highest number used, not how many
  // times {{n}} appears. "Hi {{1}} ... thanks {{1}}" is ONE variable, but the
  // old .match().length counted it as 2, so an extra value was sent and Meta
  // rejected the message.
  const variableCount = Math.max(
    0,
    ...[...campaign.template.content.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map(
      (match) => Number(match[1])
    )
  );

  // Sends to ONE customer (conversation + Meta call) and returns what
  // happened. The database saving for the whole batch is done together
  // afterwards in flushBatch (far fewer database calls).
  const processRecipient = async (recipient) => {
    const customer = recipient.customer;

    if (!customer || !customer.phone) {
      failedCount++;

      return { recipient, ok: false };
    }

    try {
      // =====================================================
      // CONVERSATION
      // =====================================================

      let conversation = await getOrCreateSaaSConversation(
        companyId,
        whatsappAccount.id,
        customer.phone
      );

      // =====================================================
      // SEND TEMPLATE
      // =====================================================

      let result;

      // 👈 CHANGED: campaigns with saved variable settings fill ANY number
      // of variables per customer. Older campaigns (no saved settings)
      // keep the old behaviour: {{1}} = customer name, {{2}} = messageContent.
      let templateParams;

      if (
        Array.isArray(campaign.variableValues) &&
        campaign.variableValues.length > 0
      ) {
        templateParams = resolveVariablesForCustomer(
          campaign.template.content,
          campaign.variableValues,
          customer
        ).list;
      } else {
        const allPossibleParams = [
          customer.name,
          campaign.messageContent || "",
        ];

        templateParams = allPossibleParams.slice(0, variableCount);
      }

      // 👈 NEW: empty unless the template has a copy-code button
      const buttonComponents = buildButtonSendComponents(
        campaign.template.buttons
      );

      // 👈 NEW: a template with a VIDEO / DOCUMENT header sends the file
      // saved on the template (nothing to upload in the campaign).
      const templateMediaType = campaign.template.headerType;
      const templateMediaUrl =
        typeof campaign.template.headerContent === "string"
          ? campaign.template.headerContent.trim()
          : "";

      const sendsTemplateMedia =
        (templateMediaType === "VIDEO" || templateMediaType === "DOCUMENT") &&
        templateMediaUrl !== "";

      if (sendsTemplateMedia) {
        result = await sendWithRetry(() =>
          sendCampaignMediaTemplate(
            customer.phone,
            campaign.template.name,
            templateMediaType,
            templateMediaUrl,
            templateParams,
            campaign.template.language || "en_US",
            whatsappAccount,
            buttonComponents,
            `${campaign.template.name}.pdf`
          )
        );
      } else if (campaign.imageUrl) {
        result = await sendWithRetry(() =>
          sendCampaignImageTemplate(
            customer.phone,
            campaign.template.name,
            campaign.imageUrl,
            templateParams,
            campaign.template.language || "en_US",
            whatsappAccount,
            buttonComponents // 👈 NEW
          )
        );
      } else {
        result = await sendWithRetry(() =>
          sendTemplateMessage(
            customer.phone,
            campaign.template.name,
            templateParams,
            whatsappAccount,
            campaign.template.language || "en_US",
            buttonComponents // 👈 NEW
          )
        );
      }

      // =====================================================
      // SUCCESS
      // =====================================================

      if (result?.success) {
        const metaMessageId = result.data?.messages?.[0]?.id || null;

        sentCount++;

        // Show the template body with {{1}}, {{2}} etc. actually
        // filled in with templateParams — the same values just sent
        // to Meta — instead of the raw messageContent field.
        const sentContent = buildSentMessageContent(
          campaign.template.content,
          templateParams
        );

        return {
          recipient,
          ok: true,
          conversationId: conversation.id,
          metaMessageId,
          sentContent,
        };
      }

      // Failed: log it (successful sends are no longer logged one by one)
      console.log(`WhatsApp send failed for ${customer.phone}:`, result?.error);

      failedCount++;

      return { recipient, ok: false };
    } catch (error) {
      console.error(`Campaign send failed for ${customer.phone}:`, error);

      failedCount++;

      return { recipient, ok: false };
    }
  };

  // 👈 NEW: when the template has a VIDEO / DOCUMENT header, the chat message
  // is saved with that same file so the conversation shows it.
  // Image / text campaigns are untouched.
  const savedMediaType =
    campaign.template.headerType === "VIDEO" ||
    campaign.template.headerType === "DOCUMENT"
      ? campaign.template.headerType
      : null;

  const savedMediaUrl =
    savedMediaType &&
    typeof campaign.template.headerContent === "string" &&
    campaign.template.headerContent.trim() !== ""
      ? campaign.template.headerContent.trim()
      : null;

  // Template buttons are saved with every sent message so the chat can show them
  const messageButtons =
    Array.isArray(campaign.template.buttons) &&
    campaign.template.buttons.length > 0
      ? campaign.template.buttons
      : undefined;

  // =====================================================
  // SAVE A WHOLE BATCH TOGETHER
  // =====================================================
  // Before: 3 database calls per customer (recipient status, message,
  // conversation). Now: one transaction per batch of customers.
  // If the batch save ever fails, it falls back to saving one by one
  // exactly like the old code did.
  const flushBatch = async (outcomes) => {
    const sentOutcomes = outcomes.filter((o) => o.ok);
    const failedOutcomes = outcomes.filter((o) => !o.ok);

    try {
      const writes = [];

      if (sentOutcomes.length > 0) {
        writes.push(
          prisma.campaignRecipient.updateMany({
            where: { id: { in: sentOutcomes.map((o) => o.recipient.id) } },
            data: {
              status: "SENT",
              sentAt: new Date(),
              sendCount: { increment: 1 }, // 👈 NEW
            },
          })
        );

        writes.push(
          prisma.message.createMany({
            data: sentOutcomes.map((o) => ({
              conversationId: o.conversationId,
              sender: "AGENT",
              content: o.sentContent,
              imageUrl: savedMediaUrl || campaign.imageUrl,
              messageType: savedMediaUrl
                ? savedMediaType
                : campaign.imageUrl
                ? "IMAGE"
                : "TEXT",
              status: "SENT",
              metaMessageId: o.metaMessageId,
              buttons: messageButtons,
            })),
          })
        );

        // lastMessage is different for every customer (their name is in it)
        sentOutcomes.forEach((o) => {
          writes.push(
            prisma.conversation.update({
              where: { id: o.conversationId },
              data: { lastMessage: o.sentContent },
            })
          );
        });
      }

      if (failedOutcomes.length > 0) {
        writes.push(
          prisma.campaignRecipient.updateMany({
            where: { id: { in: failedOutcomes.map((o) => o.recipient.id) } },
            data: { status: "FAILED" },
          })
        );
      }

      if (writes.length > 0) {
        await prisma.$transaction(writes);
      }
    } catch (batchError) {
      console.error(
        "Batch save failed, saving one by one:",
        batchError.message
      );

      for (const o of sentOutcomes) {
        try {
          await prisma.campaignRecipient.update({
            where: { id: o.recipient.id },
            data: {
              status: "SENT",
              sentAt: new Date(),
              sendCount: { increment: 1 }, // 👈 NEW
            },
          });

          await prisma.message.create({
            data: {
              conversationId: o.conversationId,
              sender: "AGENT",
              content: o.sentContent,
              imageUrl: savedMediaUrl || campaign.imageUrl,
              messageType: savedMediaUrl
                ? savedMediaType
                : campaign.imageUrl
                ? "IMAGE"
                : "TEXT",
              status: "SENT",
              metaMessageId: o.metaMessageId,
              buttons: messageButtons,
            },
          });

          await prisma.conversation.update({
            where: { id: o.conversationId },
            data: { lastMessage: o.sentContent },
          });
        } catch (singleError) {
          console.error("Save failed for one customer:", singleError.message);
        }
      }

      for (const o of failedOutcomes) {
        try {
          await prisma.campaignRecipient.update({
            where: { id: o.recipient.id },
            data: { status: "FAILED" },
          });
        } catch (singleError) {
          console.error("Save failed for one customer:", singleError.message);
        }
      }
    }
  };

  // Send in batches of CAMPAIGN_CONCURRENCY customers at the same time.
  // allSettled => one customer failing never stops the others.
  for (let i = 0; i < recipientsToSend.length; i += CAMPAIGN_CONCURRENCY) {
    const batch = recipientsToSend.slice(i, i + CAMPAIGN_CONCURRENCY);

    const settled = await Promise.allSettled(
      batch.map((recipient) => processRecipient(recipient))
    );

    const outcomes = settled.map((item, index) => {
      if (item.status === "fulfilled") return item.value;

      // Should not happen (processRecipient catches its own errors)
      failedCount++;
      return { recipient: batch[index], ok: false };
    });

    await flushBatch(outcomes);

    if (typeof onProgress === "function") {
      try {
        await onProgress({ sentCount, failedCount });
      } catch (progressError) {
        console.error("Campaign progress update failed:", progressError.message);
      }
    }
  }

  return { sentCount, failedCount, skippedCount };
};

// =====================================================
// CREATE CAMPAIGN
// =====================================================

exports.createCampaign = async (req, res) => {
  try {
    let { name, type, templateId, messageContent, scheduledAt, customerIds } =
      req.body;

    // 👈 NEW: values for {{1}}, {{2}}, {{3}}...
    let variableValues;

    try {
      variableValues = parseVariableValues(req.body.variableValues);
    } catch (parseError) {
      return res.status(400).json({
        success: false,
        message: parseError.message,
      });
    }

    const companyId = req.user.companyId;
    const createdById = req.user.userId;

    if (!customerIds) {
      customerIds = [];
    } else if (!Array.isArray(customerIds)) {
      customerIds = [customerIds];
    }

    customerIds = customerIds.filter(Boolean).map((id) => String(id));
    customerIds = [...new Set(customerIds)];

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Campaign name is required.",
      });
    }

    if (!type) {
      return res.status(400).json({
        success: false,
        message: "Campaign type is required.",
      });
    }

    let template = null;

    if (templateId) {
      template = await prisma.template.findFirst({
        where: { id: String(templateId), companyId },
      });

      if (!template) {
        return res.status(404).json({
          success: false,
          message: "Selected template was not found.",
        });
      }

      if (template.status !== "APPROVED") {
        return res.status(400).json({
          success: false,
          message: "Only approved WhatsApp templates can be used for campaigns.",
        });
      }

      // 👈 NEW: every {{n}} of the template needs a value
      if (variableValues && variableValues.length > 0) {
        const variableCheck = validateVariableValues(
          template.content,
          variableValues
        );

        if (!variableCheck.ok) {
          return res.status(400).json({
            success: false,
            message: variableCheck.message,
          });
        }
      }
    }

    let validCustomerIds = [];

    if (customerIds.length > 0) {
      const customers = await prisma.customer.findMany({
        where: { id: { in: customerIds }, companyId },
        select: { id: true },
      });

      validCustomerIds = customers.map((customer) => String(customer.id));

      const invalidCustomerIds = customerIds.filter(
        (id) => !validCustomerIds.includes(id)
      );

      if (invalidCustomerIds.length > 0) {
        return res.status(400).json({
          success: false,
          message: "One or more selected customers do not belong to your company.",
          invalidCustomerIds,
        });
      }
    }

    let imageUrl = null;

    if (req.file) {
      const uploadResult = await uploadCampaignImage(req.file);
      imageUrl = uploadResult?.imageUrl || null;
    }

    let campaignStatus = "DRAFT";

    if (scheduledAt) {
      const scheduleDate = new Date(scheduledAt);

      if (isNaN(scheduleDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid scheduled date.",
        });
      }

      if (scheduleDate <= new Date()) {
        return res.status(400).json({
          success: false,
          message: "Scheduled time must be in the future.",
        });
      }

      campaignStatus = "SCHEDULED";
    }

    const campaign = await prisma.campaign.create({
      data: {
        companyId,
        name: name.trim(),
        type,
        templateId: template ? template.id : null,
        messageContent: messageContent?.trim() || null,
        // 👈 NEW
        ...(variableValues !== undefined && { variableValues }),
        status: campaignStatus,
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        audienceCount: validCustomerIds.length,
        totalRecipients: validCustomerIds.length,
        imageUrl,
        createdById,
        recipients: {
          create: validCustomerIds.map((customerId) => ({ customerId })),
        },
      },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        template: {
          select: {
            id: true,
            name: true,
            language: true,
            category: true,
            messageType: true,
            content: true,
            status: true,
          },
        },
        recipients: { include: { customer: true } },
      },
    });

    notifyAdmins({
      companyId,
      title: "New Campaign",
      message: `${campaign.name} has been created.`,
      type: "CAMPAIGN",
    }).catch(console.error);

    logAction({
      req,
      action: "CREATE",
      module: "CAMPAIGN",
      entityId: campaign.id,
      entityName: campaign.name,
    });

    return res.status(201).json({
      success: true,
      message: scheduledAt
        ? "Campaign scheduled successfully."
        : "Campaign created successfully.",
      data: campaign,
    });
  } catch (error) {
    console.error("Create Campaign Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create campaign.",
      error: error.message,
    });
  }
};

// =====================================================
// GET ALL CAMPAIGNS
// =====================================================

exports.getCampaigns = async (req, res) => {
  try {
    const companyId = req.user.companyId;

    const campaigns = await prisma.campaign.findMany({
      where: { companyId },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        template: {
          select: {
            id: true,
            name: true,
            language: true,
            category: true,
            messageType: true,
            content: true,
            status: true,
          },
        },
        _count: { select: { recipients: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json({
      success: true,
      count: campaigns.length,
      data: campaigns,
    });
  } catch (error) {
    console.error("Get Campaigns Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch campaigns.",
      error: error.message,
    });
  }
};

// =====================================================
// GET CAMPAIGN BY ID
// =====================================================

exports.getCampaignById = async (req, res) => {
  try {
    const { id } = req.params;
    const companyId = req.user.companyId;

    const campaign = await prisma.campaign.findFirst({
      where: { id, companyId },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        template: {
          select: {
            id: true,
            name: true,
            language: true,
            category: true,
            messageType: true,
            content: true,
            status: true,
          },
        },
        recipients: {
          include: { customer: true },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found.",
      });
    }

    return res.status(200).json({ success: true, data: campaign });
  } catch (error) {
    console.error("Get Campaign Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch campaign.",
      error: error.message,
    });
  }
};

// =====================================================
// UPDATE CAMPAIGN
// =====================================================

exports.updateCampaign = async (req, res) => {
  try {
    const { id } = req.params;
    const companyId = req.user.companyId;

    const { name, type, templateId, messageContent, status, scheduledAt } =
      req.body;

    // 👈 NEW: values for {{1}}, {{2}}, {{3}}...
    let variableValues;

    try {
      variableValues = parseVariableValues(req.body.variableValues);
    } catch (parseError) {
      return res.status(400).json({
        success: false,
        message: parseError.message,
      });
    }

    const existingCampaign = await prisma.campaign.findFirst({
      where: { id, companyId },
    });

    if (!existingCampaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found.",
      });
    }

    // Completed / failed campaigns CAN be edited now (so the parameters can
    // be changed and the campaign sent again). Only a campaign that is
    // sending right this moment is locked, to avoid changing it mid-send.
    if (existingCampaign.status === "SENDING") {
      return res.status(400).json({
        success: false,
        message: "A campaign that is currently sending cannot be edited.",
      });
    }

    let validatedTemplateId = existingCampaign.templateId;

    if (templateId !== undefined) {
      if (!templateId) {
        validatedTemplateId = null;
      } else {
        const template = await prisma.template.findFirst({
          where: { id: String(templateId), companyId },
        });

        if (!template) {
          return res.status(404).json({
            success: false,
            message: "Selected template was not found.",
          });
        }

        if (template.status !== "APPROVED") {
          return res.status(400).json({
            success: false,
            message: "Only approved templates can be used for campaigns.",
          });
        }

        validatedTemplateId = template.id;
      }
    }

    // 👈 NEW: validate the variable values against the FINAL template, and
    // clear old values if the template was changed without sending new ones
    // (values of the previous template would not fit the new one).
    let finalVariableValues = variableValues;

    if (variableValues && variableValues.length > 0 && validatedTemplateId) {
      const finalTemplate = await prisma.template.findFirst({
        where: { id: String(validatedTemplateId), companyId },
      });

      const variableCheck = validateVariableValues(
        finalTemplate?.content || "",
        variableValues
      );

      if (!variableCheck.ok) {
        return res.status(400).json({
          success: false,
          message: variableCheck.message,
        });
      }
    } else if (
      variableValues === undefined &&
      validatedTemplateId !== existingCampaign.templateId
    ) {
      finalVariableValues = [];
    }

    let imageUrl = existingCampaign.imageUrl;

    if (req.file) {
      const uploadResult = await uploadCampaignImage(req.file);
      imageUrl = uploadResult?.imageUrl || existingCampaign.imageUrl;
    }

    let finalScheduledAt = existingCampaign.scheduledAt;
    let finalStatus = status || existingCampaign.status;

    if (scheduledAt !== undefined) {
      if (scheduledAt) {
        const scheduleDate = new Date(scheduledAt);

        if (isNaN(scheduleDate.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid scheduled date.",
          });
        }

        if (scheduleDate <= new Date()) {
          return res.status(400).json({
            success: false,
            message: "Scheduled time must be in the future.",
          });
        }

        finalScheduledAt = scheduleDate;
        finalStatus = "SCHEDULED";
      } else {
        finalScheduledAt = null;

        if (finalStatus === "SCHEDULED") {
          finalStatus = "DRAFT";
        }
      }
    }

    const campaign = await prisma.campaign.update({
      where: { id },
      data: {
        ...(name !== undefined && { name: name.trim() }),
        ...(type !== undefined && { type }),
        templateId: validatedTemplateId,
        ...(messageContent !== undefined && {
          messageContent: messageContent?.trim() || null,
        }),
        // 👈 NEW
        ...(finalVariableValues !== undefined && {
          variableValues: finalVariableValues,
        }),
        status: finalStatus,
        scheduledAt: finalScheduledAt,
        imageUrl,
      },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        template: {
          select: {
            id: true,
            name: true,
            language: true,
            category: true,
            messageType: true,
            content: true,
            status: true,
          },
        },
        _count: { select: { recipients: true } },
      },
    });

    logAction({
      req,
      action: "UPDATE",
      module: "CAMPAIGN",
      entityId: campaign.id,
      entityName: campaign.name,
      changes: {
        before: {
          status: existingCampaign.status,
          templateId: existingCampaign.templateId,
          scheduledAt: existingCampaign.scheduledAt,
        },
        after: {
          status: campaign.status,
          templateId: campaign.templateId,
          scheduledAt: campaign.scheduledAt,
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: "Campaign updated successfully.",
      data: campaign,
    });
  } catch (error) {
    console.error("Update Campaign Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update campaign.",
      error: error.message,
    });
  }
};

// =====================================================
// DELETE CAMPAIGN
// =====================================================

exports.deleteCampaign = async (req, res) => {
  try {
    const { id } = req.params;
    const companyId = req.user.companyId;

    const campaign = await prisma.campaign.findFirst({
      where: { id, companyId },
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found.",
      });
    }

    if (campaign.status === "SENDING") {
      return res.status(400).json({
        success: false,
        message: "A campaign that is currently sending cannot be deleted.",
      });
    }

    await prisma.campaign.delete({ where: { id } });

    logAction({
      req,
      action: "DELETE",
      module: "CAMPAIGN",
      entityId: campaign.id,
      entityName: campaign.name,
    });

    return res.status(200).json({
      success: true,
      message: "Campaign deleted successfully.",
    });
  } catch (error) {
    console.error("Delete Campaign Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete campaign.",
      error: error.message,
    });
  }
};

// =====================================================
// GENERATE AI CAMPAIGN
// =====================================================

exports.generateAICampaign = async (req, res) => {
  try {
    const { prompt } = req.body;

    if (!prompt || prompt.trim() === "") {
      return res.status(400).json({
        success: false,
        message: "Prompt is required.",
      });
    }

    const campaign = await generateCampaign(prompt);

    return res.status(200).json({
      success: true,
      message: "AI campaign generated successfully.",
      data: campaign,
    });
  } catch (error) {
    console.error("Generate AI Campaign Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to generate campaign.",
      error: error.message,
    });
  }
};

// =====================================================
// SEND CAMPAIGN  (unrestricted — any campaign, any time,
// optionally targeted at specific recipients)
// =====================================================
//
// Body:
//   campaignId   (required)
//   recipientIds (optional array of customerIds) — if provided,
//                only those recipients on this campaign are sent
//                to this run. If omitted, every recipient attached
//                to the campaign is sent to.
//
// There is NO status check here anymore. DRAFT, SCHEDULED,
// COMPLETED, FAILED, or even mid-SENDING — this will always run.
// That also means nothing stops you from firing two sends for the
// same campaign back-to-back; if that ever becomes a problem later,
// a lightweight lock can be added, but per your request nothing is
// blocked today.
//

exports.sendCampaign = async (req, res) => {
  try {
    console.log("========== SEND CAMPAIGN ==========");

    const { campaignId } = req.body;
    const recipientIds = req.body.recipientIds || req.body.customerIds || null;

    const companyId = req.user.companyId;

    const whatsappAccount = await prisma.whatsAppAccount.findFirst({
      where: { companyId, status: "CONNECTED" },
    });

    if (!whatsappAccount) {
      return res.status(400).json({
        success: false,
        message: "No connected WhatsApp account found for this company.",
      });
    }

    if (!campaignId) {
      return res.status(400).json({
        success: false,
        message: "Campaign ID is required.",
      });
    }

    const campaign = await prisma.campaign.findFirst({
      where: { id: String(campaignId), companyId },
      include: {
        template: true,
        recipients: { include: { customer: true } },
      },
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found.",
      });
    }

    if (!campaign.templateId) {
      return res.status(400).json({
        success: false,
        message: "This campaign does not have a WhatsApp template selected.",
      });
    }

    if (!campaign.template) {
      return res.status(400).json({
        success: false,
        message: "Campaign template not found.",
      });
    }

    if (campaign.template.status !== "APPROVED") {
      return res.status(400).json({
        success: false,
        message: "The selected WhatsApp template is not approved.",
      });
    }

    // A campaign can now be created without an audience, so only a FULL
    // send (no recipientIds) requires existing recipients. A targeted send
    // attaches the selected customers below.
    const hasRecipientFilter =
      Array.isArray(recipientIds) && recipientIds.length > 0;

    if (
      !hasRecipientFilter &&
      (!campaign.recipients || campaign.recipients.length === 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please select at least one customer.",
      });
    }

    // =====================================================
    // TARGET RECIPIENTS
    // =====================================================
    // No filter => everyone already on the campaign (a "full" send).
    // Filter given => only those customerIds (a "targeted" send).
    //
    // Important: a targeted customerId does NOT have to already be a
    // campaign recipient. If it isn't yet, we attach it now — this is
    // what lets SendCampaignModal pick from ALL customers, not just
    // ones originally added when the campaign was created.

    const isTargeted = Array.isArray(recipientIds) && recipientIds.length > 0;

    let targetRecipients;

    if (isTargeted) {
      const requestedIds = [...new Set(recipientIds.map(String))];

      const existingRecipients = campaign.recipients.filter((r) =>
        requestedIds.includes(String(r.customerId))
      );

      const existingCustomerIds = existingRecipients.map((r) =>
        String(r.customerId)
      );

      const newCustomerIds = requestedIds.filter(
        (id) => !existingCustomerIds.includes(id)
      );

      let newlyAttachedRecipients = [];

      if (newCustomerIds.length > 0) {
        // Make sure these customers actually belong to this company
        // before attaching them to the campaign.
        const validCustomers = await prisma.customer.findMany({
          where: { id: { in: newCustomerIds }, companyId },
        });

        if (validCustomers.length > 0) {
          await prisma.campaignRecipient.createMany({
            data: validCustomers.map((customer) => ({
              campaignId: campaign.id,
              customerId: customer.id,
            })),
            skipDuplicates: true,
          });

          newlyAttachedRecipients = await prisma.campaignRecipient.findMany({
            where: {
              campaignId: campaign.id,
              customerId: { in: validCustomers.map((c) => c.id) },
            },
            include: { customer: true },
          });
        }
      }

      targetRecipients = [...existingRecipients, ...newlyAttachedRecipients];
    } else {
      targetRecipients = campaign.recipients;
    }

    if (targetRecipients.length === 0) {
      return res.status(400).json({
        success: false,
        message:
          "None of the given recipients could be found for your company.",
      });
    }

    // 👈 NEW: plan limit "Campaign sends per customer"
    const sendCap = await getSendCap(companyId);
    const capCheck = splitBySendCap(targetRecipients, sendCap);

    if (sendCap && capCheck.allowed.length === 0) {
      return res.status(400).json({
        success: false,
        message: `Every selected customer has already received this campaign ${sendCap} time(s). Your plan allows ${sendCap} send(s) per customer for one campaign.`,
      });
    }

    // =====================================================
    // MARK CAMPAIGN AS SENDING
    // =====================================================
    // Full send: reset counters, this run's numbers are the whole story.
    // Targeted send: leave existing counters alone, we'll increment after.

    await prisma.campaign.update({
      where: { id: campaign.id },
      data: isTargeted
        ? { status: "SENDING" }
        : {
            status: "SENDING",
            startedAt: new Date(),
            totalRecipients: campaign.recipients.length,
            audienceCount: campaign.recipients.length,
            sentCount: 0,
            deliveredCount: 0,
            readCount: 0,
            failedCount: 0,
          },
    });

    // =====================================================
    // SEND
    // =====================================================

    // Reply to the browser NOW. The sending continues in the background,
    // so a big campaign never times out and the screen is not stuck waiting.
    res.status(200).json({
      success: true,
      message: `Campaign sending started for ${capCheck.allowed.length} customer(s). Progress will update shortly.${skippedText(capCheck.skipped.length, sendCap)}`,
      data: {
        campaignId: campaign.id,
        status: "SENDING",
        recipientsThisRun: capCheck.allowed.length,
        skippedCount: capCheck.skipped.length, // 👈 NEW
      },
    });

    // ---------- BACKGROUND SENDING ----------
    (async () => {
      try {
        const { sentCount, failedCount } = await sendToRecipients(
          campaign,
          targetRecipients,
          whatsappAccount,
          companyId,
          // Live progress only for a full send (counters were reset to 0).
          // A targeted send adds its numbers at the end, as before.
          isTargeted
            ? null
            : async ({ sentCount: sent, failedCount: failed }) => {
                await prisma.campaign.update({
                  where: { id: campaign.id },
                  data: { sentCount: sent, failedCount: failed },
                });
              }
        );

        // =====================================================
        // FINAL CAMPAIGN STATUS / COUNTS
        // =====================================================

        // In case new customers were attached to the campaign above,
        // recount from the DB so totals stay accurate either way.
        const currentRecipientCount = await prisma.campaignRecipient.count({
          where: { campaignId: campaign.id },
        });

        const completedCampaign = await prisma.campaign.update({
          where: { id: campaign.id },
          data: isTargeted
            ? {
                // targeted: add this run's results on top of whatever was there
                sentCount: { increment: sentCount },
                failedCount: { increment: failedCount },
                totalRecipients: currentRecipientCount,
                audienceCount: currentRecipientCount,
                status: "COMPLETED",
                completedAt: new Date(),
              }
            : {
                // full send: this run's numbers are the whole campaign's numbers
                status: sentCount === 0 && failedCount > 0 ? "FAILED" : "COMPLETED",
                completedAt: new Date(),
                sentCount,
                failedCount,
                totalRecipients: campaign.recipients.length,
                audienceCount: campaign.recipients.length,
              },
        });

        logAction({
          req,
          action: "UPDATE",
          module: "CAMPAIGN",
          entityId: campaign.id,
          entityName: campaign.name,
          changes: {
            after: {
              status: completedCampaign.status,
              targeted: isTargeted,
              recipientsThisRun: targetRecipients.length,
              sentCount,
              failedCount,
            },
          },
        });
      } catch (backgroundError) {
        console.error("Background Send Campaign Error:", backgroundError);

        // Never leave the campaign stuck on SENDING
        await prisma.campaign
          .update({
            where: { id: campaign.id },
            data: { status: "FAILED", completedAt: new Date() },
          })
          .catch(() => {});
      }
    })();

    return;
  } catch (error) {
    console.error("Send Campaign Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to send campaign.",
      error: error.message,
    });
  }
};

// =====================================================
// RESEND CAMPAIGN
// =====================================================
// Kept for your existing frontend button/API call. Now it's just
// a full send (every recipient again) with no status restriction —
// there's nothing left for it to guard against, since sendCampaign
// itself no longer blocks. It resets counters the same way a full
// sendCampaign run does.
//

exports.resendCampaign = async (req, res) => {
  try {
    console.log("========== RESEND CAMPAIGN ==========");

    const { campaignId } = req.body;
    const companyId = req.user.companyId;

    const whatsappAccount = await prisma.whatsAppAccount.findFirst({
      where: { companyId, status: "CONNECTED" },
    });

    if (!whatsappAccount) {
      return res.status(400).json({
        success: false,
        message: "No connected WhatsApp account found for this company.",
      });
    }

    if (!campaignId) {
      return res.status(400).json({
        success: false,
        message: "Campaign ID is required.",
      });
    }

    const campaign = await prisma.campaign.findFirst({
      where: { id: String(campaignId), companyId },
      include: {
        template: true,
        recipients: { include: { customer: true } },
      },
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found.",
      });
    }

    if (!campaign.templateId || !campaign.template) {
      return res.status(400).json({
        success: false,
        message: "This campaign does not have a WhatsApp template selected.",
      });
    }

    if (campaign.template.status !== "APPROVED") {
      return res.status(400).json({
        success: false,
        message: "The selected WhatsApp template is not approved.",
      });
    }

    if (!campaign.recipients || campaign.recipients.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please select at least one customer.",
      });
    }

    // 👈 NEW: plan limit "Campaign sends per customer"
    const sendCap = await getSendCap(companyId);
    const capCheck = splitBySendCap(campaign.recipients, sendCap);

    if (sendCap && capCheck.allowed.length === 0) {
      return res.status(400).json({
        success: false,
        message: `Every customer has already received this campaign ${sendCap} time(s). Your plan allows ${sendCap} send(s) per customer for one campaign.`,
      });
    }

    await prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        status: "SENDING",
        startedAt: new Date(),
        totalRecipients: campaign.recipients.length,
        audienceCount: campaign.recipients.length,
        sentCount: 0,
        deliveredCount: 0,
        readCount: 0,
        failedCount: 0,
      },
    });

    // Reply now, keep sending in the background (same as sendCampaign)
    res.status(200).json({
      success: true,
      message: `Campaign resend started for ${capCheck.allowed.length} customer(s). Progress will update shortly.${skippedText(capCheck.skipped.length, sendCap)}`,
      data: {
        campaignId: campaign.id,
        status: "SENDING",
        totalRecipients: campaign.recipients.length,
        skippedCount: capCheck.skipped.length, // 👈 NEW
      },
    });

    (async () => {
      try {
        const { sentCount, failedCount } = await sendToRecipients(
          campaign,
          campaign.recipients,
          whatsappAccount,
          companyId,
          async ({ sentCount: sent, failedCount: failed }) => {
            await prisma.campaign.update({
              where: { id: campaign.id },
              data: { sentCount: sent, failedCount: failed },
            });
          }
        );

        const finalStatus = sentCount === 0 && failedCount > 0 ? "FAILED" : "COMPLETED";

        await prisma.campaign.update({
          where: { id: campaign.id },
          data: {
            status: finalStatus,
            completedAt: new Date(),
            sentCount,
            failedCount,
            totalRecipients: campaign.recipients.length,
            audienceCount: campaign.recipients.length,
          },
        });

        logAction({
          req,
          action: "UPDATE",
          module: "CAMPAIGN",
          entityId: campaign.id,
          entityName: campaign.name,
          changes: {
            after: {
              status: finalStatus,
              totalRecipients: campaign.recipients.length,
              sentCount,
              failedCount,
            },
          },
        });
      } catch (backgroundError) {
        console.error("Background Resend Campaign Error:", backgroundError);

        await prisma.campaign
          .update({
            where: { id: campaign.id },
            data: { status: "FAILED", completedAt: new Date() },
          })
          .catch(() => {});
      }
    })();

    return;
  } catch (error) {
    console.error("Resend Campaign Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to resend campaign.",
      error: error.message,
    });
  }
};

// =====================================================
// GET CAMPAIGN RECIPIENTS
// =====================================================

exports.getCampaignRecipients = async (req, res) => {
  try {
    const { id } = req.params;
    const companyId = req.user.companyId;

    const campaign = await prisma.campaign.findFirst({
      where: { id, companyId },
      select: { id: true },
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found.",
      });
    }

    const recipients = await prisma.campaignRecipient.findMany({
      where: { campaignId: id },
      include: { customer: true },
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json({
      success: true,
      count: recipients.length,
      data: recipients,
    });
  } catch (error) {
    console.error("Get Campaign Recipients Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch campaign recipients.",
      error: error.message,
    });
  }
};

// =====================================================
// PROCESS SCHEDULED CAMPAIGNS  (ADD AT THE VERY END of
// backend/src/controllers/campaignController.js)
// =====================================================
// Called every minute by jobs/campaignScheduler.js.
// Finds SCHEDULED campaigns whose time has arrived and sends them
// using the SAME sendToRecipients() loop used by the Send button.
// No req/res needed - it runs in the background.

const markScheduledCampaignFailed = async (campaign, reason) => {
  await prisma.campaign.update({
    where: { id: campaign.id },
    data: { status: "FAILED", completedAt: new Date() },
  });

  notifyAdmins({
    companyId: campaign.companyId,
    title: "Scheduled Campaign Failed",
    message: `${campaign.name} could not be sent: ${reason}`,
    type: "CAMPAIGN",
  }).catch(console.error);
};

exports.processScheduledCampaigns = async () => {
  const dueCampaigns = await prisma.campaign.findMany({
    where: {
      status: "SCHEDULED",
      scheduledAt: { lte: new Date() },
    },
    select: { id: true },
    orderBy: { scheduledAt: "asc" },
    take: 20,
  });

  for (const due of dueCampaigns) {
    // CLAIM the campaign. Only one run can change SCHEDULED -> SENDING,
    // so it can never be sent twice (even with two server instances).
    const claimed = await prisma.campaign.updateMany({
      where: { id: due.id, status: "SCHEDULED" },
      data: { status: "SENDING", startedAt: new Date() },
    });

    if (claimed.count === 0) continue;

    let campaign = null;

    try {
      campaign = await prisma.campaign.findUnique({
        where: { id: due.id },
        include: {
          template: true,
          recipients: { include: { customer: true } },
        },
      });

      if (!campaign) continue;

      if (!campaign.template || campaign.template.status !== "APPROVED") {
        await markScheduledCampaignFailed(
          campaign,
          "template is missing or not approved."
        );
        continue;
      }

      if (!campaign.recipients || campaign.recipients.length === 0) {
        await markScheduledCampaignFailed(campaign, "no customers selected.");
        continue;
      }

      const whatsappAccount = await prisma.whatsAppAccount.findFirst({
        where: { companyId: campaign.companyId, status: "CONNECTED" },
      });

      if (!whatsappAccount) {
        await markScheduledCampaignFailed(
          campaign,
          "no connected WhatsApp account."
        );
        continue;
      }

      const { sentCount, failedCount, skippedCount } = await sendToRecipients(
        campaign,
        campaign.recipients,
        whatsappAccount,
        campaign.companyId
      );

      await prisma.campaign.update({
        where: { id: campaign.id },
        data: {
          status: sentCount === 0 && failedCount > 0 ? "FAILED" : "COMPLETED",
          completedAt: new Date(),
          sentCount,
          failedCount,
          deliveredCount: 0,
          readCount: 0,
          totalRecipients: campaign.recipients.length,
          audienceCount: campaign.recipients.length,
        },
      });

      notifyAdmins({
        companyId: campaign.companyId,
        title: "Scheduled Campaign Sent",
        message: `${campaign.name}: ${sentCount} sent, ${failedCount} failed${
          skippedCount > 0 ? `, ${skippedCount} skipped (send limit reached)` : ""
        }.`,
        type: "CAMPAIGN",
      }).catch(console.error);
    } catch (error) {
      console.error(`Scheduled campaign ${due.id} failed:`, error);

      await prisma.campaign
        .update({
          where: { id: due.id },
          data: { status: "FAILED", completedAt: new Date() },
        })
        .catch(console.error);
    }
  }
};