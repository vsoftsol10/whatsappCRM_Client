// const prisma = require("../config/prisma");
// const { generateTemplate } = require("../services/geminiService");
// const {
//   sendTemplateMessage,
//   createMetaTemplate,
// } = require("../services/saasWhatsAppService");
// const {
//   sendCampaignImageTemplate,
// } = require("../services/whatsappService");
// const {
//   getOrCreateSaaSConversation,
// } = require("../helpers/saasConversationHelper");
// const { logAction } = require("../services/auditLogService");
// const { deleteMetaTemplate } = require("../services/metaTemplateDelete");
// // 👈 NEW: WhatsApp template buttons (call / website / quick reply / copy code)
// const {
//   validateTemplateButtons,
//   buildButtonSendComponents,
// } = require("../utils/templateButtons");
// // 👈 NEW: fills {{1}}, {{2}}... when a template is sent directly to customers
// const {
//   fillTemplateContent,
//   validateVariableValues,
//   resolveVariablesForCustomer,
// } = require("../utils/templateVariables");
// // 👈 NEW: reuses the same Cloudinary upload helper campaignController
// // already uses for campaign images — just pointed at its own folder
// // so template header samples don't mix in with campaign images.
// const {
//   uploadCampaignImage,
// } = require("../services/cloudinaryService");

// // ============================================================
// // HELPER: extract variable numbers from body text
// // ============================================================
// // Finds {{1}}, {{2}}, {{3}}... and returns a sorted, de-duplicated
// // list of variable numbers as strings, e.g. ["1", "2"]

// const extractVariables = (content) => {
//   const matches = [...content.matchAll(/\{\{(\d+)\}\}/g)];
//   const unique = [...new Set(matches.map((m) => m[1]))];
//   return unique.sort((a, b) => Number(a) - Number(b));
// };

// // ============================================================
// // CREATE TEMPLATE
// // ============================================================

// const createTemplate = async (req, res) => {
//   try {
//     const {
//       name,
//       category,
//       purpose,
//       language,
//       headerType,
//       headerContent,
//       content,
//       footerContent,
//       bodyExamples, // 👈 NEW
//       buttons, // 👈 NEW
//     } = req.body;

//     // ----------------------------------------------------------
//     // VALIDATION
//     // ----------------------------------------------------------

//     if (!name || !name.trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "Template name is required",
//       });
//     }

//     if (!category) {
//       return res.status(400).json({
//         success: false,
//         message: "Template category is required",
//       });
//     }

//     if (!purpose) {
//       return res.status(400).json({
//         success: false,
//         message: "Template purpose is required",
//       });
//     }

//     if (!language) {
//       return res.status(400).json({
//         success: false,
//         message: "Template language is required",
//       });
//     }

//     if (!content || !content.trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "Template body is required",
//       });
//     }

//     // ----------------------------------------------------------
//     // HEADER VALIDATION
//     // ----------------------------------------------------------

//     if (
//       headerType &&
//       headerType !== "NONE" &&
//       (!headerContent || !headerContent.trim())
//     ) {
//       return res.status(400).json({
//         success: false,
//         message: "Header content is required",
//       });
//     }

//     // ----------------------------------------------------------
//     // BODY VARIABLE / EXAMPLE VALIDATION  👈 NEW
//     // ----------------------------------------------------------
//     // If the body has {{1}}, {{2}}, etc., every one of them needs
//     // a matching sample value or Meta will reject the submission
//     // later. Catch it here, at creation time, instead.

//     const detectedVariables = extractVariables(content);

//     if (detectedVariables.length > 0) {
//       const examples = Array.isArray(bodyExamples) ? bodyExamples : [];

//       if (examples.length < detectedVariables.length) {
//         return res.status(400).json({
//           success: false,
//           message: `Sample values are required for all variables: ${detectedVariables
//             .map((v) => `{{${v}}}`)
//             .join(", ")}`,
//         });
//       }
//     }

//     // ----------------------------------------------------------
//     // CREATE TEMPLATE
//     // ----------------------------------------------------------

//     const buttonCheck = validateTemplateButtons(buttons, category);

//     if (buttonCheck.error) {
//       return res.status(400).json({
//         success: false,
//         message: buttonCheck.error,
//       });
//     }

//     const template = await prisma.template.create({
//       data: {
//         companyId: req.user.companyId,
//         createdById: req.user.userId,

//         name: name.trim(),

//         category,
//         purpose,
//         language,

//         headerType: headerType || "NONE",
//         headerContent:
//           headerType && headerType !== "NONE"
//             ? headerContent?.trim() || null
//             : null,

//         content: content.trim(),

//         footerContent:
//           footerContent?.trim() || null,

//         // 👈 NEW: store sample values as-is (Prisma Json field).
//         // undefined if none were sent, so Prisma just skips setting it.
//         bodyExamples: Array.isArray(bodyExamples) ? bodyExamples : undefined,
//         // 👈 NEW: validated buttons ([] when none)
//         buttons: buttonCheck.buttons,

//         // IMPORTANT:
//         // New templates always start as DRAFT.
//         status: "DRAFT",

//         // This is a local CRM setting.
//         autoSend: false,
//       },
//     });

//     // ----------------------------------------------------------
//     // AUDIT LOG
//     // ----------------------------------------------------------

//     logAction({
//       req,
//       action: "CREATE",
//       module: "TEMPLATE",
//       entityId: template.id,
//       entityName: template.name,
//     });

//     // ----------------------------------------------------------
//     // RESPONSE
//     // ----------------------------------------------------------

//     return res.status(201).json({
//       success: true,
//       message: "Template saved as draft successfully",
//       data: template,
//     });
//   } catch (error) {
//     console.error("Create Template Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to create template",
//       error: error.message,
//     });
//   }
// };

// // ============================================================
// // GET ALL TEMPLATES
// // ============================================================

// const getTemplates = async (req, res) => {
//   try {
//     const {
//       search,
//       category,
//       purpose,
//       language,
//       status,
//     } = req.query;

//     // ----------------------------------------------------------
//     // COMPANY ISOLATION
//     // ----------------------------------------------------------

//     const where = {
//       companyId: req.user.companyId,
//     };

//     // ----------------------------------------------------------
//     // SEARCH
//     // ----------------------------------------------------------

//     if (search && search.trim()) {
//       where.name = {
//         contains: search.trim(),
//         mode: "insensitive",
//       };
//     }

//     // ----------------------------------------------------------
//     // FILTERS
//     // ----------------------------------------------------------

//     if (category) {
//       where.category = category;
//     }

//     if (purpose) {
//       where.purpose = purpose;
//     }

//     if (language) {
//       where.language = language;
//     }

//     if (status) {
//       where.status = status;
//     }

//     // ----------------------------------------------------------
//     // FETCH
//     // ----------------------------------------------------------

//     const templates = await prisma.template.findMany({
//       where,

//       include: {
//         createdBy: {
//           select: {
//             id: true,
//             name: true,
//             email: true,
//           },
//         },

//         recipients: {
//           select: {
//             customerId: true,
//             status: true,
//             sentAt: true,
//             deliveredAt: true,
//             readAt: true,
//             metaMessageId: true,
//           },
//         },
//       },

//       orderBy: {
//         createdAt: "desc",
//       },
//     });

//     return res.status(200).json({
//       success: true,
//       count: templates.length,
//       data: templates,
//     });
//   } catch (error) {
//     console.error("Get Templates Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to fetch templates",
//       error: error.message,
//     });
//   }
// };

// // ============================================================
// // GET SINGLE TEMPLATE
// // ============================================================

// const getTemplateById = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const template = await prisma.template.findFirst({
//       where: {
//         id,
//         companyId: req.user.companyId,
//       },

//       include: {
//         createdBy: {
//           select: {
//             id: true,
//             name: true,
//             email: true,
//           },
//         },

//         recipients: {
//           select: {
//             customerId: true,
//             status: true,
//             sentAt: true,
//             deliveredAt: true,
//             readAt: true,
//             metaMessageId: true,
//           },
//         },
//       },
//     });

//     if (!template) {
//       return res.status(404).json({
//         success: false,
//         message: "Template not found",
//       });
//     }

//     return res.status(200).json({
//       success: true,
//       data: template,
//     });
//   } catch (error) {
//     console.error("Get Template Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to fetch template",
//       error: error.message,
//     });
//   }
// };

// // ============================================================
// // UPDATE TEMPLATE
// // ============================================================

// const updateTemplate = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const {
//       name,
//       category,
//       purpose,
//       language,
//       headerType,
//       headerContent,
//       content,
//       footerContent,
//       bodyExamples, // 👈 NEW
//       buttons, // 👈 NEW
//     } = req.body;

//     // ----------------------------------------------------------
//     // FIND EXISTING TEMPLATE
//     // ----------------------------------------------------------

//     const existingTemplate =
//       await prisma.template.findFirst({
//         where: {
//           id,
//           companyId: req.user.companyId,
//         },
//       });

//     if (!existingTemplate) {
//       return res.status(404).json({
//         success: false,
//         message: "Template not found",
//       });
//     }

//     // ----------------------------------------------------------
//     // DON'T ALLOW EDITING APPROVED TEMPLATE DIRECTLY
//     // ----------------------------------------------------------

//     if (
//       existingTemplate.status === "APPROVED" ||
//       existingTemplate.status === "PENDING"
//     ) {
//       return res.status(400).json({
//         success: false,
//         message:
//           existingTemplate.status === "APPROVED"
//             ? "Approved templates cannot be edited directly. Create a new version instead."
//             : "Templates pending approval cannot be edited.",
//       });
//     }

//     // ----------------------------------------------------------
//     // VALIDATION
//     // ----------------------------------------------------------

//     if (!name || !name.trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "Template name is required",
//       });
//     }

//     if (!category) {
//       return res.status(400).json({
//         success: false,
//         message: "Template category is required",
//       });
//     }

//     if (!purpose) {
//       return res.status(400).json({
//         success: false,
//         message: "Template purpose is required",
//       });
//     }

//     if (!language) {
//       return res.status(400).json({
//         success: false,
//         message: "Template language is required",
//       });
//     }

//     if (!content || !content.trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "Template body is required",
//       });
//     }

//     if (
//       headerType &&
//       headerType !== "NONE" &&
//       (!headerContent || !headerContent.trim())
//     ) {
//       return res.status(400).json({
//         success: false,
//         message: "Header content is required",
//       });
//     }

//     // ----------------------------------------------------------
//     // BODY VARIABLE / EXAMPLE VALIDATION  👈 NEW
//     // ----------------------------------------------------------

//     const detectedVariables = extractVariables(content);

//     if (detectedVariables.length > 0) {
//       const examples = Array.isArray(bodyExamples) ? bodyExamples : [];

//       if (examples.length < detectedVariables.length) {
//         return res.status(400).json({
//           success: false,
//           message: `Sample values are required for all variables: ${detectedVariables
//             .map((v) => `{{${v}}}`)
//             .join(", ")}`,
//         });
//       }
//     }

//     // ----------------------------------------------------------
//     // UPDATE
//     // ----------------------------------------------------------

//     const buttonCheck = validateTemplateButtons(buttons, category);

//     if (buttonCheck.error) {
//       return res.status(400).json({
//         success: false,
//         message: buttonCheck.error,
//       });
//     }

//     const template = await prisma.template.update({
//       where: {
//         id,
//       },

//       data: {
//         name: name.trim(),

//         category,
//         purpose,
//         language,

//         headerType: headerType || "NONE",

//         headerContent:
//           headerType && headerType !== "NONE"
//             ? headerContent?.trim() || null
//             : null,

//         content: content.trim(),

//         footerContent:
//           footerContent?.trim() || null,

//         // 👈 NEW
//         bodyExamples: Array.isArray(bodyExamples) ? bodyExamples : undefined,
//         // 👈 NEW: if the client did not send buttons, keep the old ones
//         buttons: buttons === undefined ? undefined : buttonCheck.buttons,

//         // Any modification puts the template back into draft.
//         status: "DRAFT",
//       },
//     });

//     // ----------------------------------------------------------
//     // AUDIT LOG
//     // ----------------------------------------------------------

//     logAction({
//       req,
//       action: "UPDATE",
//       module: "TEMPLATE",
//       entityId: template.id,
//       entityName: template.name,

//       changes: {
//         before: {
//           name: existingTemplate.name,
//           category: existingTemplate.category,
//           purpose: existingTemplate.purpose,
//           language: existingTemplate.language,
//           headerType: existingTemplate.headerType,
//           headerContent: existingTemplate.headerContent,
//           content: existingTemplate.content,
//           footerContent: existingTemplate.footerContent,
//           status: existingTemplate.status,
//         },

//         after: {
//           name: template.name,
//           category: template.category,
//           purpose: template.purpose,
//           language: template.language,
//           headerType: template.headerType,
//           headerContent: template.headerContent,
//           content: template.content,
//           footerContent: template.footerContent,
//           status: template.status,
//         },
//       },
//     });

//     return res.status(200).json({
//       success: true,
//       message: "Template updated successfully",
//       data: template,
//     });
//   } catch (error) {
//     console.error("Update Template Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to update template",
//       error: error.message,
//     });
//   }
// };

// // ============================================================
// // DELETE TEMPLATE
// // ============================================================

// const deleteTemplate = async (req, res) => {
//   try {
//     const { id } = req.params;

//     // ?force=true -> delete only from the CRM even if Meta fails
//     const force = req.query.force === "true";

//     // ----------------------------------------------------------
//     // FIND TEMPLATE
//     // ----------------------------------------------------------

//     const existingTemplate = await prisma.template.findFirst({
//       where: {
//         id,
//         companyId: req.user.companyId,
//       },
//     });

//     if (!existingTemplate) {
//       return res.status(404).json({
//         success: false,
//         message: "Template not found",
//       });
//     }

//     // ----------------------------------------------------------
//     // DELETE FROM META FIRST
//     // A pure DRAFT that was never submitted does not exist on Meta,
//     // so it is only removed locally.
//     // ----------------------------------------------------------

//     const wasSubmittedToMeta =
//       existingTemplate.status !== "DRAFT" || !!existingTemplate.metaTemplateId;

//     let metaDeleted = false;

//     if (wasSubmittedToMeta) {
//       const metaResult = await deleteMetaTemplate(req.user.companyId, {
//         name: existingTemplate.name,
//         metaTemplateId: existingTemplate.metaTemplateId,
//       });

//       if (!metaResult.success && !force) {
//         // Stop here so the CRM and Meta never get out of sync
//         return res.status(502).json({
//           success: false,
//           canForceDelete: true,
//           message: `Could not delete this template from Meta: ${metaResult.error}`,
//         });
//       }

//       metaDeleted = metaResult.success;
//     }

//     // ----------------------------------------------------------
//     // DELETE FROM CRM
//     // ----------------------------------------------------------

//     await prisma.template.delete({
//       where: { id },
//     });

//     // ----------------------------------------------------------
//     // AUDIT LOG
//     // ----------------------------------------------------------

//     logAction({
//       req,
//       action: "DELETE",
//       module: "TEMPLATE",
//       entityId: existingTemplate.id,
//       entityName: existingTemplate.name,
//       changes: {
//         before: { status: existingTemplate.status },
//         after: { deletedFromMeta: metaDeleted, forced: force },
//       },
//     });

//     return res.status(200).json({
//       success: true,
//       metaDeleted,
//       message: metaDeleted
//         ? "Template deleted from CRM and Meta."
//         : wasSubmittedToMeta
//         ? "Template deleted from CRM only (Meta deletion failed)."
//         : "Template deleted successfully.",
//     });
//   } catch (error) {
//     console.error("Delete Template Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to delete template",
//       error: error.message,
//     });
//   }
// };

// // ============================================================
// // SEND TEMPLATE
// // ============================================================

// const sendTemplate = async (req, res) => {
//   try {
//     const {
//       templateId,
//       customerIds,
//       variableValues, // 👈 NEW: [{ index, source: "name"|"company"|"custom", value }]
//     } = req.body;

//     // ----------------------------------------------------------
//     // VALIDATION
//     // ----------------------------------------------------------

//     if (
//       !templateId ||
//       !Array.isArray(customerIds) ||
//       customerIds.length === 0
//     ) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Template ID and customers are required.",
//       });
//     }

//     // ----------------------------------------------------------
//     // FIND TEMPLATE
//     // ----------------------------------------------------------

//     const template =
//       await prisma.template.findFirst({
//         where: {
//           id: templateId,
//           companyId: req.user.companyId,
//         },
//       });

//     if (!template) {
//       return res.status(404).json({
//         success: false,
//         message: "Template not found.",
//       });
//     }

//     // ----------------------------------------------------------
//     // ONLY APPROVED TEMPLATES CAN BE SENT
//     // ----------------------------------------------------------

//     if (template.status !== "APPROVED") {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Only Meta-approved templates can be sent.",
//       });
//     }

//     // ----------------------------------------------------------
//     // CONFIRM COMPANY HAS A CONNECTED WHATSAPP ACCOUNT
//     // ----------------------------------------------------------

//     const whatsappAccount = await prisma.whatsAppAccount.findFirst({
//       where: {
//         companyId: req.user.companyId,
//         status: "CONNECTED",
//       },
//     });

//     if (!whatsappAccount) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "No connected WhatsApp Business Account found for your company.",
//       });
//     }

//     if (!template.metaTemplateId) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "This template has not been submitted to Meta yet, so it has no approved Meta template name to send.",
//       });
//     }

//     // ----------------------------------------------------------
//     // 👈 NEW: TEMPLATE VARIABLE VALUES
//     // ----------------------------------------------------------
//     // If the frontend did not send values (old behaviour), use
//     // {{1}} = customer name, {{2}} = customer company.

//     const effectiveVariableValues = Array.isArray(variableValues)
//       ? variableValues
//       : [
//           { index: 1, source: "name" },
//           { index: 2, source: "company" },
//         ];

//     const variableCheck = validateVariableValues(
//       template.content,
//       effectiveVariableValues
//     );

//     if (!variableCheck.ok) {
//       return res.status(400).json({
//         success: false,
//         message: variableCheck.message,
//       });
//     }

//     // ----------------------------------------------------------
//     // SEND TO CUSTOMERS
//     // ----------------------------------------------------------

//     const results = [];

//     for (const customerId of customerIds) {
//       try {
//         // ------------------------------------------------------
//         // FIND CUSTOMER
//         // ------------------------------------------------------

//         const customer =
//           await prisma.customer.findFirst({
//             where: {
//               id: customerId,
//               companyId: req.user.companyId,
//             },
//           });

//         if (!customer) {
//           results.push({
//             customerId,
//             status: "FAILED",
//             reason: "Customer not found",
//           });

//           continue;
//         }

//         // ------------------------------------------------------
//         // GET / CREATE CONVERSATION (scoped to this company)
//         // ------------------------------------------------------

//         const conversation = await getOrCreateSaaSConversation(
//           req.user.companyId,
//           whatsappAccount.id,
//           customer.phone
//         );

//         // ------------------------------------------------------
//         // SEND META TEMPLATE (using this company's own WABA/token)
//         // ------------------------------------------------------
      

//         const metaTemplateName = template.name;

//         // 👈 CHANGED: values now come from the Send Template popup
//         // (name / company / custom value) and are resolved per customer.
//         const resolved = resolveVariablesForCustomer(
//           template.content,
//           effectiveVariableValues,
//           customer
//         );

//         const variables = resolved.list;

//         // The text the customer actually receives (shown in the CRM chat)
//         const filledContent = fillTemplateContent(
//           template.content,
//           resolved.byNumber
//         );

//         const buttonComponents = buildButtonSendComponents(
//           template.buttons
//         );

//         // Templates with an IMAGE header must send that image too.
//         // Templates without an image header are sent as text only.
//         const hasImageHeader =
//           template.headerType === "IMAGE" &&
//           typeof template.headerContent === "string" &&
//           template.headerContent.trim() !== "";

//         const result = hasImageHeader
//           ? await sendCampaignImageTemplate(
//               customer.phone,
//               metaTemplateName,
//               template.headerContent.trim(),
//               variables,
//               template.language || "en_US",
//               whatsappAccount,
//               buttonComponents
//             )
//           : await sendTemplateMessage(
//               req.user.companyId,
//               customer.phone,
//               metaTemplateName,
//               template.language,
//               variables,
//               buttonComponents
//             );

//         if (!result?.success) {
//           console.error(
//             `Template send failed for ${customer.phone}:`,
//             JSON.stringify(result?.error)
//           );
//         }

//         let sendStatus = "FAILED";
//         let metaMessageId = null;

//         if (result?.success) {
//           sendStatus = "SENT";

//           metaMessageId =
//             result.data?.messages?.[0]?.id ||
//             null;
//         }

//         // ------------------------------------------------------
//         // SAVE MESSAGE
//         // ------------------------------------------------------

//         await prisma.message.create({
//           data: {
//             conversationId:
//               conversation.id,

//             sender: "AGENT",

//             content: template.content,

//             messageType: "TEXT",

//             status: sendStatus,

//             metaMessageId,

//             // 👈 NEW: keep the template's buttons so the chat can show them
//             buttons:
//               Array.isArray(template.buttons) && template.buttons.length > 0
//                 ? template.buttons
//                 : undefined,
//           },
//         });

//         // ------------------------------------------------------
//         // TEMPLATE RECIPIENT
//         // ------------------------------------------------------

//         await prisma.templateRecipient.upsert({
//           where: {
//             templateId_customerId: {
//               templateId,
//               customerId,
//             },
//           },

//           update: {
//             status: sendStatus === "SENT"
//               ? "SENT"
//               : "FAILED",

//             sentAt:
//               sendStatus === "SENT"
//                 ? new Date()
//                 : null,

//             metaMessageId,
//           },

//           create: {
//             templateId,
//             customerId,

//             status: sendStatus === "SENT"
//               ? "SENT"
//               : "FAILED",

//             sentAt:
//               sendStatus === "SENT"
//                 ? new Date()
//                 : null,

//             metaMessageId,
//           },
//         });

//         // ------------------------------------------------------
//         // UPDATE CONVERSATION
//         // ------------------------------------------------------

//         if (sendStatus === "SENT") {
//           await prisma.conversation.update({
//             where: {
//               id: conversation.id,
//             },

//             data: {
//               lastMessage: template.content,
//               updatedAt: new Date(),
//             },
//           });
//         }

//         results.push({
//           customerId,
//           status: sendStatus,
//           metaMessageId,
//         });
//       } catch (customerError) {
//         console.error(
//           `Template send failed for customer ${customerId}:`,
//           customerError
//         );

//         results.push({
//           customerId,
//           status: "FAILED",
//           reason: customerError.message,
//         });
//       }
//     }

//     // ----------------------------------------------------------
//     // RESPONSE
//     // ----------------------------------------------------------

//     const successful =
//       results.filter(
//         (item) => item.status === "SENT"
//       ).length;

//     const failed =
//       results.filter(
//         (item) => item.status === "FAILED"
//       ).length;

//     return res.status(200).json({
//       success: true,

//       message:
//         "Template sending completed.",

//       summary: {
//         total: results.length,
//         successful,
//         failed,
//       },

//       data: results,
//     });
//   } catch (error) {
//     console.error(
//       "Send Template Error:",
//       error
//     );

//     return res.status(500).json({
//       success: false,
//       message: "Failed to send template.",
//       error: error.message,
//     });
//   }
// };

// // ============================================================
// // GENERATE TEMPLATE WITH AI
// // ============================================================

// const generateTemplateWithAI = async (
//   req,
//   res
// ) => {
//   try {
//     const {
//       topic,
//       tone = "Professional",
//     } = req.body;

//     if (!topic || !topic.trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "Topic is required.",
//       });
//     }

//     const content =
//       await generateTemplate(
//         topic.trim(),
//         tone
//       );

//     return res.status(200).json({
//       success: true,
//       message:
//         "Template generated successfully.",

//       data: {
//         content,
//       },
//     });
//   } catch (error) {
//     console.error(
//       "Generate Template AI Error:",
//       error
//     );

//     return res.status(500).json({
//       success: false,
//       message:
//         "Failed to generate template.",
//       error: error.message,
//     });
//   }
// };

// // ============================================================
// // GET TEMPLATE RECIPIENTS
// // ============================================================

// const getTemplateRecipients = async (
//   req,
//   res
// ) => {
//   try {
//     const { id } = req.params;

//     // ----------------------------------------------------------
//     // VERIFY TEMPLATE BELONGS TO COMPANY
//     // ----------------------------------------------------------

//     const template =
//       await prisma.template.findFirst({
//         where: {
//           id,
//           companyId: req.user.companyId,
//         },
//       });

//     if (!template) {
//       return res.status(404).json({
//         success: false,
//         message: "Template not found",
//       });
//     }

//     // ----------------------------------------------------------
//     // FETCH RECIPIENTS
//     // ----------------------------------------------------------

//     const recipients =
//       await prisma.templateRecipient.findMany({
//         where: {
//           templateId: id,
//         },

//         select: {
//           customerId: true,
//           status: true,
//           sentAt: true,
//           deliveredAt: true,
//           readAt: true,
//           metaMessageId: true,
//         },
//       });

//     return res.status(200).json({
//       success: true,
//       data: recipients,
//     });
//   } catch (error) {
//     console.error(
//       "Get Template Recipients Error:",
//       error
//     );

//     return res.status(500).json({
//       success: false,
//       message:
//         "Failed to fetch template recipients.",
//       error: error.message,
//     });
//   }
// };




// // ============================================================
// // SUBMIT TEMPLATE FOR APPROVAL  (now actually calls Meta)
// // ============================================================

// const submitTemplateForApproval = async (req, res) => {
//   try {
//     const { id } = req.params;

//     // ----------------------------------------------------------
//     // FIND TEMPLATE
//     // ----------------------------------------------------------

//     const template = await prisma.template.findFirst({
//       where: {
//         id,
//         companyId: req.user.companyId,
//       },
//     });

//     if (!template) {
//       return res.status(404).json({
//         success: false,
//         message: "Template not found.",
//       });
//     }

//     // ----------------------------------------------------------
//     // ONLY DRAFT / REJECTED CAN BE SUBMITTED
//     // ----------------------------------------------------------

//     if (template.status !== "DRAFT" && template.status !== "REJECTED") {
//       return res.status(400).json({
//         success: false,
//         message: `Template cannot be submitted from ${template.status} status.`,
//       });
//     }

//     // ----------------------------------------------------------
//     // VALIDATION
//     // ----------------------------------------------------------

//     if (!template.name?.trim()) {
//       return res.status(400).json({ success: false, message: "Template name is required." });
//     }
//     if (!template.category) {
//       return res.status(400).json({ success: false, message: "Template category is required." });
//     }
//     if (!template.language) {
//       return res.status(400).json({ success: false, message: "Template language is required." });
//     }
//     if (!template.content?.trim()) {
//       return res.status(400).json({ success: false, message: "Template body is required." });
//     }

//     // ----------------------------------------------------------
//     // BODY VARIABLE / EXAMPLE VALIDATION
//     // ----------------------------------------------------------

//     // Meta only accepts numbered variables ({{1}}, {{2}}...). Named ones
//     // like {{company}} are rejected with INVALID_FORMAT.
//     const badVars = [...template.content.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)]
//       .map((m) => m[1])
//       .filter((v) => !/^\d+$/.test(v));

//     if (badVars.length > 0) {
//       return res.status(400).json({
//         success: false,
//         message: `Use numbered variables like {{1}}, {{2}} instead of: ${[
//           ...new Set(badVars),
//         ]
//           .map((v) => `{{${v}}}`)
//           .join(", ")}`,
//       });
//     }

//     const detectedVariables = extractVariables(template.content);

//     if (detectedVariables.length > 0) {
//       const examples = Array.isArray(template.bodyExamples)
//         ? template.bodyExamples
//         : [];

//       if (examples.length < detectedVariables.length) {
//         return res.status(400).json({
//           success: false,
//           message: `Sample values are required for all variables: ${detectedVariables
//             .map((v) => `{{${v}}}`)
//             .join(", ")} before submitting to Meta.`,
//         });
//       }
//     }

//     // ----------------------------------------------------------
//     // CONFIRM COMPANY HAS A CONNECTED WHATSAPP ACCOUNT
//     // ----------------------------------------------------------

//     // 👈 NEW: re-check the saved buttons before sending them to Meta
//     const savedButtonCheck = validateTemplateButtons(
//       template.buttons,
//       template.category
//     );

//     if (savedButtonCheck.error) {
//       return res.status(400).json({
//         success: false,
//         message: savedButtonCheck.error,
//       });
//     }

//     const whatsappAccount = await prisma.whatsAppAccount.findFirst({
//       where: {
//         companyId: req.user.companyId,
//         status: "CONNECTED",
//       },
//     });

//     if (!whatsappAccount || !whatsappAccount.wabaId) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "No connected WhatsApp Business Account found for your company. Please connect WhatsApp before submitting templates.",
//       });
//     }

//     if (!process.env.META_SYSTEM_USER_TOKEN) {
//       return res.status(500).json({
//         success: false,
//         message:
//           "Server is not configured with a WhatsApp system token. Contact support.",
//       });
//     }

//     // 👈 DEBUG — print exactly what we're about to send to Meta
//     console.log("\n========== SUBMIT TEMPLATE DEBUG ==========");
//     console.log("req.user.companyId:", req.user.companyId);
//     console.log("template.id:", template.id);
//     console.log("template.name:", template.name);
//     console.log("template.category:", template.category);
//     console.log("template.language:", template.language);
//     console.log("template.headerType:", template.headerType);
//     console.log("template.headerContent:", template.headerContent);
//     console.log("template.content:", template.content);
//     console.log("template.bodyExamples:", template.bodyExamples);
//     console.log("whatsappAccount being used:", {
//       id: whatsappAccount.id,
//       companyId: whatsappAccount.companyId,
//       wabaId: whatsappAccount.wabaId,
//       phoneNumberId: whatsappAccount.phoneNumberId,
//       status: whatsappAccount.status,
//     });
//     console.log("=============================================\n");

//     // ----------------------------------------------------------
//     // CALL META'S GRAPH API (using this company's own WABA + token)
//     // ----------------------------------------------------------

//     const metaResult = await createMetaTemplate(req.user.companyId, {
//       name: template.name,
//       category: template.category,
//       language: template.language,
//       headerType: template.headerType,
//       headerContent: template.headerContent,
//       bodyText: template.content,
//       bodyExamples: template.bodyExamples,
//       footerContent: template.footerContent,
//       buttons: savedButtonCheck.buttons, // 👈 NEW
//     });

//     // 👈 DEBUG — print exactly what Meta (or our own catch block) returned
//     console.log("\n========== META RESULT DEBUG ==========");
//     console.log(JSON.stringify(metaResult, null, 2));
//     console.log("==========================================\n");

//     if (!metaResult.success) {
//       const metaErrorMessage =
//         typeof metaResult.error === "string"
//           ? metaResult.error
//           : metaResult.error?.message || "Unknown error";

//       return res.status(400).json({
//         success: false,
//         message: `Meta rejected this template: ${metaErrorMessage}`,
//       });
//     }

//     // ----------------------------------------------------------
//     // UPDATE LOCAL RECORD WITH META'S RESPONSE
//     // ----------------------------------------------------------

//     // Save the REAL status Meta returned (it can already be REJECTED
//     // seconds after submission) instead of always writing "PENDING".
//     const VALID_META_STATUSES = ["PENDING", "APPROVED", "REJECTED", "PAUSED", "DISABLED"];
//     const metaStatus = VALID_META_STATUSES.includes(metaResult.data.status)
//       ? metaResult.data.status
//       : "PENDING";

//     const updatedTemplate = await prisma.template.update({
//       where: { id: template.id },
//       data: {
//         status: metaStatus,
//         metaTemplateId: String(metaResult.data.id),
//         rejectionReason: null,
//       },
//     });

//     // If Meta already decided, pull the rejection reason right away.
//     if (metaStatus !== "PENDING") {
//       require("../jobs/templateStatusSync")
//         .syncTemplatesForCompany(req.user.companyId)
//         .catch((e) => console.error("Template sync error:", e.message));
//     }

//     // ----------------------------------------------------------
//     // AUDIT LOG
//     // ----------------------------------------------------------

//     logAction({
//       req,
//       action: "STATUS_CHANGE",
//       module: "TEMPLATE",
//       entityId: updatedTemplate.id,
//       entityName: updatedTemplate.name,
//       changes: {
//         before: { status: template.status },
//         after: { status: updatedTemplate.status, metaTemplateId: metaResult.data.id },
//       },
//     });

//     // ----------------------------------------------------------
//     // RESPONSE
//     // ----------------------------------------------------------

//     return res.status(200).json({
//       success: true,
//       message: "Template submitted to Meta for approval.",
//       data: updatedTemplate,
//     });
//   } catch (error) {
//     console.error("Submit Template For Approval Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to submit template for approval.",
//       error: error.message,
//     });
//   }
// };

// // ============================================================
// // UPLOAD TEMPLATE HEADER IMAGE  👈 NEW
// // ============================================================
// // Used by the Create/Edit Template form when Header Type = IMAGE.
// // The browser sends a real image file (multipart/form-data, field
// // name "headerImage"); this uploads it to Cloudinary and returns a
// // public URL. That URL is what gets saved as the template's
// // headerContent, and it's exactly what submitTemplateForApproval
// // later sends on to Meta.

// const uploadTemplateHeaderImage = async (req, res) => {
//   try {
//     if (!req.file) {
//       return res.status(400).json({
//         success: false,
//         message: "No image file was uploaded.",
//       });
//     }

//     const uploadResult = await uploadCampaignImage(
//       req.file,
//       "template-headers"
//     );

//     if (!uploadResult?.imageUrl) {
//       return res.status(500).json({
//         success: false,
//         message: "Image upload failed. Please try again.",
//       });
//     }

//     return res.status(200).json({
//       success: true,
//       message: "Header image uploaded successfully.",
//       data: {
//         imageUrl: uploadResult.imageUrl,
//         publicId: uploadResult.publicId,
//       },
//     });
//   } catch (error) {
//     console.error("Upload Template Header Image Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to upload header image.",
//       error: error.message,
//     });
//   }
// };

// module.exports = {
//   createTemplate,
//   getTemplates,
//   getTemplateById,
//   updateTemplate,
//   deleteTemplate,
//   sendTemplate,
//   generateTemplateWithAI,
//   getTemplateRecipients,
//   uploadTemplateHeaderImage,
//   submitTemplateForApproval,
// };


const prisma = require("../config/prisma");
const { generateTemplate } = require("../services/geminiService");
const {
  sendTemplateMessage,
  createMetaTemplate,
} = require("../services/saasWhatsAppService");
const {
  sendCampaignImageTemplate,
} = require("../services/whatsappService");
const {
  getOrCreateSaaSConversation,
} = require("../helpers/saasConversationHelper");
const { logAction } = require("../services/auditLogService");
const { deleteMetaTemplate } = require("../services/metaTemplateDelete");
// 👈 NEW: WhatsApp template buttons (call / website / quick reply / copy code)
const {
  validateTemplateButtons,
  buildButtonSendComponents,
} = require("../utils/templateButtons");
// 👈 NEW: fills {{1}}, {{2}}... when a template is sent directly to customers
const {
  fillTemplateContent,
  validateVariableValues,
  resolveVariablesForCustomer,
} = require("../utils/templateVariables");
// 👈 NEW: reuses the same Cloudinary upload helper campaignController
// already uses for campaign images — just pointed at its own folder
// so template header samples don't mix in with campaign images.
const {
  uploadCampaignImage,
  uploadBufferToCloudinary, // 👈 NEW: video / PDF header samples
} = require("../services/cloudinaryService");
const crypto = require("crypto"); // 👈 NEW
const {
  HEADER_MEDIA_RULES,
} = require("../middleware/templateMediaUpload"); // 👈 NEW

// ============================================================
// HELPER: extract variable numbers from body text
// ============================================================
// Finds {{1}}, {{2}}, {{3}}... and returns a sorted, de-duplicated
// list of variable numbers as strings, e.g. ["1", "2"]

const extractVariables = (content) => {
  const matches = [...content.matchAll(/\{\{(\d+)\}\}/g)];
  const unique = [...new Set(matches.map((m) => m[1]))];
  return unique.sort((a, b) => Number(a) - Number(b));
};

// ============================================================
// CREATE TEMPLATE
// ============================================================

const createTemplate = async (req, res) => {
  try {
    const {
      name,
      category,
      purpose,
      language,
      headerType,
      headerContent,
      content,
      footerContent,
      bodyExamples, // 👈 NEW
      buttons, // 👈 NEW
    } = req.body;

    // ----------------------------------------------------------
    // VALIDATION
    // ----------------------------------------------------------

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Template name is required",
      });
    }

    if (!category) {
      return res.status(400).json({
        success: false,
        message: "Template category is required",
      });
    }

    if (!purpose) {
      return res.status(400).json({
        success: false,
        message: "Template purpose is required",
      });
    }

    if (!language) {
      return res.status(400).json({
        success: false,
        message: "Template language is required",
      });
    }

    if (!content || !content.trim()) {
      return res.status(400).json({
        success: false,
        message: "Template body is required",
      });
    }

    // ----------------------------------------------------------
    // HEADER VALIDATION
    // ----------------------------------------------------------

    if (
      headerType &&
      headerType !== "NONE" &&
      (!headerContent || !headerContent.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Header content is required",
      });
    }

    // ----------------------------------------------------------
    // BODY VARIABLE / EXAMPLE VALIDATION  👈 NEW
    // ----------------------------------------------------------
    // If the body has {{1}}, {{2}}, etc., every one of them needs
    // a matching sample value or Meta will reject the submission
    // later. Catch it here, at creation time, instead.

    const detectedVariables = extractVariables(content);

    if (detectedVariables.length > 0) {
      const examples = Array.isArray(bodyExamples) ? bodyExamples : [];

      if (examples.length < detectedVariables.length) {
        return res.status(400).json({
          success: false,
          message: `Sample values are required for all variables: ${detectedVariables
            .map((v) => `{{${v}}}`)
            .join(", ")}`,
        });
      }
    }

    // ----------------------------------------------------------
    // CREATE TEMPLATE
    // ----------------------------------------------------------

    const buttonCheck = validateTemplateButtons(buttons, category);

    if (buttonCheck.error) {
      return res.status(400).json({
        success: false,
        message: buttonCheck.error,
      });
    }

    const template = await prisma.template.create({
      data: {
        companyId: req.user.companyId,
        createdById: req.user.userId,

        name: name.trim(),

        category,
        purpose,
        language,

        headerType: headerType || "NONE",
        headerContent:
          headerType && headerType !== "NONE"
            ? headerContent?.trim() || null
            : null,

        content: content.trim(),

        footerContent:
          footerContent?.trim() || null,

        // 👈 NEW: store sample values as-is (Prisma Json field).
        // undefined if none were sent, so Prisma just skips setting it.
        bodyExamples: Array.isArray(bodyExamples) ? bodyExamples : undefined,
        // 👈 NEW: validated buttons ([] when none)
        buttons: buttonCheck.buttons,

        // IMPORTANT:
        // New templates always start as DRAFT.
        status: "DRAFT",

        // This is a local CRM setting.
        autoSend: false,
      },
    });

    // ----------------------------------------------------------
    // AUDIT LOG
    // ----------------------------------------------------------

    logAction({
      req,
      action: "CREATE",
      module: "TEMPLATE",
      entityId: template.id,
      entityName: template.name,
    });

    // ----------------------------------------------------------
    // RESPONSE
    // ----------------------------------------------------------

    return res.status(201).json({
      success: true,
      message: "Template saved as draft successfully",
      data: template,
    });
  } catch (error) {
    console.error("Create Template Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create template",
      error: error.message,
    });
  }
};

// ============================================================
// GET ALL TEMPLATES
// ============================================================

const getTemplates = async (req, res) => {
  try {
    const {
      search,
      category,
      purpose,
      language,
      status,
    } = req.query;

    // ----------------------------------------------------------
    // COMPANY ISOLATION
    // ----------------------------------------------------------

    const where = {
      companyId: req.user.companyId,
    };

    // ----------------------------------------------------------
    // SEARCH
    // ----------------------------------------------------------

    if (search && search.trim()) {
      where.name = {
        contains: search.trim(),
        mode: "insensitive",
      };
    }

    // ----------------------------------------------------------
    // FILTERS
    // ----------------------------------------------------------

    if (category) {
      where.category = category;
    }

    if (purpose) {
      where.purpose = purpose;
    }

    if (language) {
      where.language = language;
    }

    if (status) {
      where.status = status;
    }

    // ----------------------------------------------------------
    // FETCH
    // ----------------------------------------------------------

    const templates = await prisma.template.findMany({
      where,

      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },

        recipients: {
          select: {
            customerId: true,
            status: true,
            sentAt: true,
            deliveredAt: true,
            readAt: true,
            metaMessageId: true,
          },
        },
      },

      orderBy: {
        createdAt: "desc",
      },
    });

    return res.status(200).json({
      success: true,
      count: templates.length,
      data: templates,
    });
  } catch (error) {
    console.error("Get Templates Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch templates",
      error: error.message,
    });
  }
};

// ============================================================
// GET SINGLE TEMPLATE
// ============================================================

const getTemplateById = async (req, res) => {
  try {
    const { id } = req.params;

    const template = await prisma.template.findFirst({
      where: {
        id,
        companyId: req.user.companyId,
      },

      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },

        recipients: {
          select: {
            customerId: true,
            status: true,
            sentAt: true,
            deliveredAt: true,
            readAt: true,
            metaMessageId: true,
          },
        },
      },
    });

    if (!template) {
      return res.status(404).json({
        success: false,
        message: "Template not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: template,
    });
  } catch (error) {
    console.error("Get Template Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch template",
      error: error.message,
    });
  }
};

// ============================================================
// UPDATE TEMPLATE
// ============================================================

const updateTemplate = async (req, res) => {
  try {
    const { id } = req.params;

    const {
      name,
      category,
      purpose,
      language,
      headerType,
      headerContent,
      content,
      footerContent,
      bodyExamples, // 👈 NEW
      buttons, // 👈 NEW
    } = req.body;

    // ----------------------------------------------------------
    // FIND EXISTING TEMPLATE
    // ----------------------------------------------------------

    const existingTemplate =
      await prisma.template.findFirst({
        where: {
          id,
          companyId: req.user.companyId,
        },
      });

    if (!existingTemplate) {
      return res.status(404).json({
        success: false,
        message: "Template not found",
      });
    }

    // ----------------------------------------------------------
    // DON'T ALLOW EDITING APPROVED TEMPLATE DIRECTLY
    // ----------------------------------------------------------

    if (
      existingTemplate.status === "APPROVED" ||
      existingTemplate.status === "PENDING"
    ) {
      return res.status(400).json({
        success: false,
        message:
          existingTemplate.status === "APPROVED"
            ? "Approved templates cannot be edited directly. Create a new version instead."
            : "Templates pending approval cannot be edited.",
      });
    }

    // ----------------------------------------------------------
    // VALIDATION
    // ----------------------------------------------------------

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Template name is required",
      });
    }

    if (!category) {
      return res.status(400).json({
        success: false,
        message: "Template category is required",
      });
    }

    if (!purpose) {
      return res.status(400).json({
        success: false,
        message: "Template purpose is required",
      });
    }

    if (!language) {
      return res.status(400).json({
        success: false,
        message: "Template language is required",
      });
    }

    if (!content || !content.trim()) {
      return res.status(400).json({
        success: false,
        message: "Template body is required",
      });
    }

    if (
      headerType &&
      headerType !== "NONE" &&
      (!headerContent || !headerContent.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Header content is required",
      });
    }

    // ----------------------------------------------------------
    // BODY VARIABLE / EXAMPLE VALIDATION  👈 NEW
    // ----------------------------------------------------------

    const detectedVariables = extractVariables(content);

    if (detectedVariables.length > 0) {
      const examples = Array.isArray(bodyExamples) ? bodyExamples : [];

      if (examples.length < detectedVariables.length) {
        return res.status(400).json({
          success: false,
          message: `Sample values are required for all variables: ${detectedVariables
            .map((v) => `{{${v}}}`)
            .join(", ")}`,
        });
      }
    }

    // ----------------------------------------------------------
    // UPDATE
    // ----------------------------------------------------------

    const buttonCheck = validateTemplateButtons(buttons, category);

    if (buttonCheck.error) {
      return res.status(400).json({
        success: false,
        message: buttonCheck.error,
      });
    }

    const template = await prisma.template.update({
      where: {
        id,
      },

      data: {
        name: name.trim(),

        category,
        purpose,
        language,

        headerType: headerType || "NONE",

        headerContent:
          headerType && headerType !== "NONE"
            ? headerContent?.trim() || null
            : null,

        content: content.trim(),

        footerContent:
          footerContent?.trim() || null,

        // 👈 NEW
        bodyExamples: Array.isArray(bodyExamples) ? bodyExamples : undefined,
        // 👈 NEW: if the client did not send buttons, keep the old ones
        buttons: buttons === undefined ? undefined : buttonCheck.buttons,

        // Any modification puts the template back into draft.
        status: "DRAFT",
      },
    });

    // ----------------------------------------------------------
    // AUDIT LOG
    // ----------------------------------------------------------

    logAction({
      req,
      action: "UPDATE",
      module: "TEMPLATE",
      entityId: template.id,
      entityName: template.name,

      changes: {
        before: {
          name: existingTemplate.name,
          category: existingTemplate.category,
          purpose: existingTemplate.purpose,
          language: existingTemplate.language,
          headerType: existingTemplate.headerType,
          headerContent: existingTemplate.headerContent,
          content: existingTemplate.content,
          footerContent: existingTemplate.footerContent,
          status: existingTemplate.status,
        },

        after: {
          name: template.name,
          category: template.category,
          purpose: template.purpose,
          language: template.language,
          headerType: template.headerType,
          headerContent: template.headerContent,
          content: template.content,
          footerContent: template.footerContent,
          status: template.status,
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: "Template updated successfully",
      data: template,
    });
  } catch (error) {
    console.error("Update Template Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update template",
      error: error.message,
    });
  }
};

// ============================================================
// DELETE TEMPLATE
// ============================================================

const deleteTemplate = async (req, res) => {
  try {
    const { id } = req.params;

    // ?force=true -> delete only from the CRM even if Meta fails
    const force = req.query.force === "true";

    // ----------------------------------------------------------
    // FIND TEMPLATE
    // ----------------------------------------------------------

    const existingTemplate = await prisma.template.findFirst({
      where: {
        id,
        companyId: req.user.companyId,
      },
    });

    if (!existingTemplate) {
      return res.status(404).json({
        success: false,
        message: "Template not found",
      });
    }

    // ----------------------------------------------------------
    // DELETE FROM META FIRST
    // A pure DRAFT that was never submitted does not exist on Meta,
    // so it is only removed locally.
    // ----------------------------------------------------------

    const wasSubmittedToMeta =
      existingTemplate.status !== "DRAFT" || !!existingTemplate.metaTemplateId;

    let metaDeleted = false;

    if (wasSubmittedToMeta) {
      const metaResult = await deleteMetaTemplate(req.user.companyId, {
        name: existingTemplate.name,
        metaTemplateId: existingTemplate.metaTemplateId,
      });

      if (!metaResult.success && !force) {
        // Stop here so the CRM and Meta never get out of sync
        return res.status(502).json({
          success: false,
          canForceDelete: true,
          message: `Could not delete this template from Meta: ${metaResult.error}`,
        });
      }

      metaDeleted = metaResult.success;
    }

    // ----------------------------------------------------------
    // DELETE FROM CRM
    // ----------------------------------------------------------

    await prisma.template.delete({
      where: { id },
    });

    // ----------------------------------------------------------
    // AUDIT LOG
    // ----------------------------------------------------------

    logAction({
      req,
      action: "DELETE",
      module: "TEMPLATE",
      entityId: existingTemplate.id,
      entityName: existingTemplate.name,
      changes: {
        before: { status: existingTemplate.status },
        after: { deletedFromMeta: metaDeleted, forced: force },
      },
    });

    return res.status(200).json({
      success: true,
      metaDeleted,
      message: metaDeleted
        ? "Template deleted from CRM and Meta."
        : wasSubmittedToMeta
        ? "Template deleted from CRM only (Meta deletion failed)."
        : "Template deleted successfully.",
    });
  } catch (error) {
    console.error("Delete Template Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete template",
      error: error.message,
    });
  }
};

// ============================================================
// SEND TEMPLATE
// ============================================================

const sendTemplate = async (req, res) => {
  try {
    const {
      templateId,
      customerIds,
      variableValues, // 👈 NEW: [{ index, source: "name"|"company"|"custom", value }]
    } = req.body;

    // ----------------------------------------------------------
    // VALIDATION
    // ----------------------------------------------------------

    if (
      !templateId ||
      !Array.isArray(customerIds) ||
      customerIds.length === 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Template ID and customers are required.",
      });
    }

    // ----------------------------------------------------------
    // FIND TEMPLATE
    // ----------------------------------------------------------

    const template =
      await prisma.template.findFirst({
        where: {
          id: templateId,
          companyId: req.user.companyId,
        },
      });

    if (!template) {
      return res.status(404).json({
        success: false,
        message: "Template not found.",
      });
    }

    // ----------------------------------------------------------
    // ONLY APPROVED TEMPLATES CAN BE SENT
    // ----------------------------------------------------------

    if (template.status !== "APPROVED") {
      return res.status(400).json({
        success: false,
        message:
          "Only Meta-approved templates can be sent.",
      });
    }

    // 👈 NEW: video / document templates are sent from a Campaign.
    // (This button only sends text and image templates.)
    if (
      template.headerType === "VIDEO" ||
      template.headerType === "DOCUMENT"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Templates with a video or document header can't be sent from here. Please send it from a Campaign.",
      });
    }

    // ----------------------------------------------------------
    // CONFIRM COMPANY HAS A CONNECTED WHATSAPP ACCOUNT
    // ----------------------------------------------------------

    const whatsappAccount = await prisma.whatsAppAccount.findFirst({
      where: {
        companyId: req.user.companyId,
        status: "CONNECTED",
      },
    });

    if (!whatsappAccount) {
      return res.status(400).json({
        success: false,
        message:
          "No connected WhatsApp Business Account found for your company.",
      });
    }

    if (!template.metaTemplateId) {
      return res.status(400).json({
        success: false,
        message:
          "This template has not been submitted to Meta yet, so it has no approved Meta template name to send.",
      });
    }

    // ----------------------------------------------------------
    // 👈 NEW: TEMPLATE VARIABLE VALUES
    // ----------------------------------------------------------
    // If the frontend did not send values (old behaviour), use
    // {{1}} = customer name, {{2}} = customer company.

    const effectiveVariableValues = Array.isArray(variableValues)
      ? variableValues
      : [
          { index: 1, source: "name" },
          { index: 2, source: "company" },
        ];

    const variableCheck = validateVariableValues(
      template.content,
      effectiveVariableValues
    );

    if (!variableCheck.ok) {
      return res.status(400).json({
        success: false,
        message: variableCheck.message,
      });
    }

    // ----------------------------------------------------------
    // SEND TO CUSTOMERS
    // ----------------------------------------------------------

    const results = [];

    for (const customerId of customerIds) {
      try {
        // ------------------------------------------------------
        // FIND CUSTOMER
        // ------------------------------------------------------

        const customer =
          await prisma.customer.findFirst({
            where: {
              id: customerId,
              companyId: req.user.companyId,
            },
          });

        if (!customer) {
          results.push({
            customerId,
            status: "FAILED",
            reason: "Customer not found",
          });

          continue;
        }

        // ------------------------------------------------------
        // GET / CREATE CONVERSATION (scoped to this company)
        // ------------------------------------------------------

        const conversation = await getOrCreateSaaSConversation(
          req.user.companyId,
          whatsappAccount.id,
          customer.phone
        );

        // ------------------------------------------------------
        // SEND META TEMPLATE (using this company's own WABA/token)
        // ------------------------------------------------------
      

        const metaTemplateName = template.name;

        // 👈 CHANGED: values now come from the Send Template popup
        // (name / company / custom value) and are resolved per customer.
        const resolved = resolveVariablesForCustomer(
          template.content,
          effectiveVariableValues,
          customer
        );

        const variables = resolved.list;

        // The text the customer actually receives (shown in the CRM chat)
        const filledContent = fillTemplateContent(
          template.content,
          resolved.byNumber
        );

        const buttonComponents = buildButtonSendComponents(
          template.buttons
        );

        // Templates with an IMAGE header must send that image too.
        // Templates without an image header are sent as text only.
        const hasImageHeader =
          template.headerType === "IMAGE" &&
          typeof template.headerContent === "string" &&
          template.headerContent.trim() !== "";

        const result = hasImageHeader
          ? await sendCampaignImageTemplate(
              customer.phone,
              metaTemplateName,
              template.headerContent.trim(),
              variables,
              template.language || "en_US",
              whatsappAccount,
              buttonComponents
            )
          : await sendTemplateMessage(
              req.user.companyId,
              customer.phone,
              metaTemplateName,
              template.language,
              variables,
              buttonComponents
            );

        if (!result?.success) {
          console.error(
            `Template send failed for ${customer.phone}:`,
            JSON.stringify(result?.error)
          );
        }

        let sendStatus = "FAILED";
        let metaMessageId = null;

        if (result?.success) {
          sendStatus = "SENT";

          metaMessageId =
            result.data?.messages?.[0]?.id ||
            null;
        }

        // ------------------------------------------------------
        // SAVE MESSAGE
        // ------------------------------------------------------

        await prisma.message.create({
          data: {
            conversationId:
              conversation.id,

            sender: "AGENT",

            content: template.content,

            messageType: "TEXT",

            status: sendStatus,

            metaMessageId,

            // 👈 NEW: keep the template's buttons so the chat can show them
            buttons:
              Array.isArray(template.buttons) && template.buttons.length > 0
                ? template.buttons
                : undefined,
          },
        });

        // ------------------------------------------------------
        // TEMPLATE RECIPIENT
        // ------------------------------------------------------

        await prisma.templateRecipient.upsert({
          where: {
            templateId_customerId: {
              templateId,
              customerId,
            },
          },

          update: {
            status: sendStatus === "SENT"
              ? "SENT"
              : "FAILED",

            sentAt:
              sendStatus === "SENT"
                ? new Date()
                : null,

            metaMessageId,
          },

          create: {
            templateId,
            customerId,

            status: sendStatus === "SENT"
              ? "SENT"
              : "FAILED",

            sentAt:
              sendStatus === "SENT"
                ? new Date()
                : null,

            metaMessageId,
          },
        });

        // ------------------------------------------------------
        // UPDATE CONVERSATION
        // ------------------------------------------------------

        if (sendStatus === "SENT") {
          await prisma.conversation.update({
            where: {
              id: conversation.id,
            },

            data: {
              lastMessage: template.content,
              updatedAt: new Date(),
            },
          });
        }

        results.push({
          customerId,
          status: sendStatus,
          metaMessageId,
        });
      } catch (customerError) {
        console.error(
          `Template send failed for customer ${customerId}:`,
          customerError
        );

        results.push({
          customerId,
          status: "FAILED",
          reason: customerError.message,
        });
      }
    }

    // ----------------------------------------------------------
    // RESPONSE
    // ----------------------------------------------------------

    const successful =
      results.filter(
        (item) => item.status === "SENT"
      ).length;

    const failed =
      results.filter(
        (item) => item.status === "FAILED"
      ).length;

    return res.status(200).json({
      success: true,

      message:
        "Template sending completed.",

      summary: {
        total: results.length,
        successful,
        failed,
      },

      data: results,
    });
  } catch (error) {
    console.error(
      "Send Template Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to send template.",
      error: error.message,
    });
  }
};

// ============================================================
// GENERATE TEMPLATE WITH AI
// ============================================================

const generateTemplateWithAI = async (
  req,
  res
) => {
  try {
    const {
      topic,
      tone = "Professional",
    } = req.body;

    if (!topic || !topic.trim()) {
      return res.status(400).json({
        success: false,
        message: "Topic is required.",
      });
    }

    const content =
      await generateTemplate(
        topic.trim(),
        tone
      );

    return res.status(200).json({
      success: true,
      message:
        "Template generated successfully.",

      data: {
        content,
      },
    });
  } catch (error) {
    console.error(
      "Generate Template AI Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to generate template.",
      error: error.message,
    });
  }
};

// ============================================================
// GET TEMPLATE RECIPIENTS
// ============================================================

const getTemplateRecipients = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    // ----------------------------------------------------------
    // VERIFY TEMPLATE BELONGS TO COMPANY
    // ----------------------------------------------------------

    const template =
      await prisma.template.findFirst({
        where: {
          id,
          companyId: req.user.companyId,
        },
      });

    if (!template) {
      return res.status(404).json({
        success: false,
        message: "Template not found",
      });
    }

    // ----------------------------------------------------------
    // FETCH RECIPIENTS
    // ----------------------------------------------------------

    const recipients =
      await prisma.templateRecipient.findMany({
        where: {
          templateId: id,
        },

        select: {
          customerId: true,
          status: true,
          sentAt: true,
          deliveredAt: true,
          readAt: true,
          metaMessageId: true,
        },
      });

    return res.status(200).json({
      success: true,
      data: recipients,
    });
  } catch (error) {
    console.error(
      "Get Template Recipients Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch template recipients.",
      error: error.message,
    });
  }
};




// ============================================================
// SUBMIT TEMPLATE FOR APPROVAL  (now actually calls Meta)
// ============================================================

const submitTemplateForApproval = async (req, res) => {
  try {
    const { id } = req.params;

    // ----------------------------------------------------------
    // FIND TEMPLATE
    // ----------------------------------------------------------

    const template = await prisma.template.findFirst({
      where: {
        id,
        companyId: req.user.companyId,
      },
    });

    if (!template) {
      return res.status(404).json({
        success: false,
        message: "Template not found.",
      });
    }

    // ----------------------------------------------------------
    // ONLY DRAFT / REJECTED CAN BE SUBMITTED
    // ----------------------------------------------------------

    if (template.status !== "DRAFT" && template.status !== "REJECTED") {
      return res.status(400).json({
        success: false,
        message: `Template cannot be submitted from ${template.status} status.`,
      });
    }

    // ----------------------------------------------------------
    // VALIDATION
    // ----------------------------------------------------------

    if (!template.name?.trim()) {
      return res.status(400).json({ success: false, message: "Template name is required." });
    }
    if (!template.category) {
      return res.status(400).json({ success: false, message: "Template category is required." });
    }
    if (!template.language) {
      return res.status(400).json({ success: false, message: "Template language is required." });
    }
    if (!template.content?.trim()) {
      return res.status(400).json({ success: false, message: "Template body is required." });
    }

    // ----------------------------------------------------------
    // BODY VARIABLE / EXAMPLE VALIDATION
    // ----------------------------------------------------------

    // Meta only accepts numbered variables ({{1}}, {{2}}...). Named ones
    // like {{company}} are rejected with INVALID_FORMAT.
    const badVars = [...template.content.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)]
      .map((m) => m[1])
      .filter((v) => !/^\d+$/.test(v));

    if (badVars.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Use numbered variables like {{1}}, {{2}} instead of: ${[
          ...new Set(badVars),
        ]
          .map((v) => `{{${v}}}`)
          .join(", ")}`,
      });
    }

    const detectedVariables = extractVariables(template.content);

    if (detectedVariables.length > 0) {
      const examples = Array.isArray(template.bodyExamples)
        ? template.bodyExamples
        : [];

      if (examples.length < detectedVariables.length) {
        return res.status(400).json({
          success: false,
          message: `Sample values are required for all variables: ${detectedVariables
            .map((v) => `{{${v}}}`)
            .join(", ")} before submitting to Meta.`,
        });
      }
    }

    // ----------------------------------------------------------
    // CONFIRM COMPANY HAS A CONNECTED WHATSAPP ACCOUNT
    // ----------------------------------------------------------

    // 👈 NEW: re-check the saved buttons before sending them to Meta
    const savedButtonCheck = validateTemplateButtons(
      template.buttons,
      template.category
    );

    if (savedButtonCheck.error) {
      return res.status(400).json({
        success: false,
        message: savedButtonCheck.error,
      });
    }

    const whatsappAccount = await prisma.whatsAppAccount.findFirst({
      where: {
        companyId: req.user.companyId,
        status: "CONNECTED",
      },
    });

    if (!whatsappAccount || !whatsappAccount.wabaId) {
      return res.status(400).json({
        success: false,
        message:
          "No connected WhatsApp Business Account found for your company. Please connect WhatsApp before submitting templates.",
      });
    }

    if (!process.env.META_SYSTEM_USER_TOKEN) {
      return res.status(500).json({
        success: false,
        message:
          "Server is not configured with a WhatsApp system token. Contact support.",
      });
    }

    // 👈 DEBUG — print exactly what we're about to send to Meta
    console.log("\n========== SUBMIT TEMPLATE DEBUG ==========");
    console.log("req.user.companyId:", req.user.companyId);
    console.log("template.id:", template.id);
    console.log("template.name:", template.name);
    console.log("template.category:", template.category);
    console.log("template.language:", template.language);
    console.log("template.headerType:", template.headerType);
    console.log("template.headerContent:", template.headerContent);
    console.log("template.content:", template.content);
    console.log("template.bodyExamples:", template.bodyExamples);
    console.log("whatsappAccount being used:", {
      id: whatsappAccount.id,
      companyId: whatsappAccount.companyId,
      wabaId: whatsappAccount.wabaId,
      phoneNumberId: whatsappAccount.phoneNumberId,
      status: whatsappAccount.status,
    });
    console.log("=============================================\n");

    // ----------------------------------------------------------
    // CALL META'S GRAPH API (using this company's own WABA + token)
    // ----------------------------------------------------------

    const metaResult = await createMetaTemplate(req.user.companyId, {
      name: template.name,
      category: template.category,
      language: template.language,
      headerType: template.headerType,
      headerContent: template.headerContent,
      bodyText: template.content,
      bodyExamples: template.bodyExamples,
      footerContent: template.footerContent,
      buttons: savedButtonCheck.buttons, // 👈 NEW
    });

    // 👈 DEBUG — print exactly what Meta (or our own catch block) returned
    console.log("\n========== META RESULT DEBUG ==========");
    console.log(JSON.stringify(metaResult, null, 2));
    console.log("==========================================\n");

    if (!metaResult.success) {
      const metaErrorMessage =
        typeof metaResult.error === "string"
          ? metaResult.error
          : metaResult.error?.message || "Unknown error";

      return res.status(400).json({
        success: false,
        message: `Meta rejected this template: ${metaErrorMessage}`,
      });
    }

    // ----------------------------------------------------------
    // UPDATE LOCAL RECORD WITH META'S RESPONSE
    // ----------------------------------------------------------

    // Save the REAL status Meta returned (it can already be REJECTED
    // seconds after submission) instead of always writing "PENDING".
    const VALID_META_STATUSES = ["PENDING", "APPROVED", "REJECTED", "PAUSED", "DISABLED"];
    const metaStatus = VALID_META_STATUSES.includes(metaResult.data.status)
      ? metaResult.data.status
      : "PENDING";

    const updatedTemplate = await prisma.template.update({
      where: { id: template.id },
      data: {
        status: metaStatus,
        metaTemplateId: String(metaResult.data.id),
        rejectionReason: null,
      },
    });

    // If Meta already decided, pull the rejection reason right away.
    if (metaStatus !== "PENDING") {
      require("../jobs/templateStatusSync")
        .syncTemplatesForCompany(req.user.companyId)
        .catch((e) => console.error("Template sync error:", e.message));
    }

    // ----------------------------------------------------------
    // AUDIT LOG
    // ----------------------------------------------------------

    logAction({
      req,
      action: "STATUS_CHANGE",
      module: "TEMPLATE",
      entityId: updatedTemplate.id,
      entityName: updatedTemplate.name,
      changes: {
        before: { status: template.status },
        after: { status: updatedTemplate.status, metaTemplateId: metaResult.data.id },
      },
    });

    // ----------------------------------------------------------
    // RESPONSE
    // ----------------------------------------------------------

    return res.status(200).json({
      success: true,
      message: "Template submitted to Meta for approval.",
      data: updatedTemplate,
    });
  } catch (error) {
    console.error("Submit Template For Approval Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to submit template for approval.",
      error: error.message,
    });
  }
};

// ============================================================
// UPLOAD TEMPLATE HEADER IMAGE  👈 NEW
// ============================================================
// Used by the Create/Edit Template form when Header Type = IMAGE.
// The browser sends a real image file (multipart/form-data, field
// name "headerImage"); this uploads it to Cloudinary and returns a
// public URL. That URL is what gets saved as the template's
// headerContent, and it's exactly what submitTemplateForApproval
// later sends on to Meta.

const uploadTemplateHeaderImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No image file was uploaded.",
      });
    }

    const uploadResult = await uploadCampaignImage(
      req.file,
      "template-headers"
    );

    if (!uploadResult?.imageUrl) {
      return res.status(500).json({
        success: false,
        message: "Image upload failed. Please try again.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Header image uploaded successfully.",
      data: {
        imageUrl: uploadResult.imageUrl,
        publicId: uploadResult.publicId,
      },
    });
  } catch (error) {
    console.error("Upload Template Header Image Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to upload header image.",
      error: error.message,
    });
  }
};

// ============================================================
// UPLOAD TEMPLATE HEADER VIDEO / DOCUMENT  👈 NEW
// ============================================================
// Used by the Create/Edit Template form when Header Type is VIDEO or
// DOCUMENT. Uploads the sample file to Cloudinary and returns its
// public URL. That URL is saved as the template's headerContent, which
// submitTemplateForApproval sends on to Meta as the sample, and which
// campaigns later send as the real header.

const uploadTemplateHeaderMedia = async (req, res) => {
  try {
    const headerType = String(req.body?.headerType || "").toUpperCase();
    const rule = HEADER_MEDIA_RULES[headerType];

    if (!rule) {
      return res.status(400).json({
        success: false,
        message: "Header type must be VIDEO or DOCUMENT.",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file was uploaded.",
      });
    }

    if (!rule.mimeTypes.includes(req.file.mimetype)) {
      return res.status(400).json({
        success: false,
        message: `A ${headerType.toLowerCase()} header needs ${rule.label}.`,
      });
    }

    if (req.file.size > rule.maxBytes) {
      return res.status(400).json({
        success: false,
        message: `File is too large. A ${headerType.toLowerCase()} header needs ${rule.label}.`,
      });
    }

    // Video -> Cloudinary "video". PDF -> Cloudinary "raw" with a .pdf
    // name so the link ends in .pdf and is served as application/pdf.
    const uploadResult = await uploadBufferToCloudinary(
      req.file.buffer,
      headerType === "VIDEO"
        ? { folder: "template-headers", resourceType: "video" }
        : {
            folder: "template-headers",
            resourceType: "raw",
            publicId: `${crypto.randomUUID()}.pdf`,
          }
    );

    if (!uploadResult?.imageUrl) {
      return res.status(500).json({
        success: false,
        message: "Upload failed. Please try again.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Header file uploaded successfully.",
      data: {
        mediaUrl: uploadResult.imageUrl,
        publicId: uploadResult.publicId,
        headerType,
      },
    });
  } catch (error) {
    console.error("Upload Template Header Media Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to upload header file.",
      error: error.message,
    });
  }
};

module.exports = {
  createTemplate,
  getTemplates,
  getTemplateById,
  updateTemplate,
  deleteTemplate,
  sendTemplate,
  generateTemplateWithAI,
  getTemplateRecipients,
  uploadTemplateHeaderImage,
  uploadTemplateHeaderMedia, // 👈 NEW
  submitTemplateForApproval,
};