
// const prisma = require("../config/prisma");
// const { getDefaultBotEnabled } = require("../utils/botDefault");

// // CREATE CONVERSATION
// const createConversation = async (req, res) => {
//   try {
//     const {
//       customerId,
//       status = "OPEN",
//       channel = "WHATSAPP",
//       lastMessage = "",
//       unreadCount = 0,
//     } = req.body;

//     if (!customerId) {
//       return res.status(400).json({
//         success: false,
//         message: "Customer ID is required",
//       });
//     }

//     const companyId = req.user.companyId;

//     // 1. Check customer belongs to this company
//     const customer = await prisma.customer.findFirst({
//       where: {
//         id: customerId,
//         companyId,
//       },
//     });

//     if (!customer) {
//       return res.status(404).json({
//         success: false,
//         message: "Customer not found",
//       });
//     }

//     // 2. Get connected WhatsApp account for this company
//     const whatsappAccount =
//       await prisma.whatsAppAccount.findFirst({
//         where: {
//           companyId,
//           status: "CONNECTED",
//         },
//       });

//     // 3. Check whether this customer already has a conversation
//     const existingConversation =
//       await prisma.conversation.findUnique({
//         where: {
//           customerId,
//         },
//         include: {
//           customer: true,
//           whatsappAccount: true,
//           messages: {
//             orderBy: {
//               createdAt: "asc",
//             },
//           },
//         },
//       });

//     // 4. If conversation already exists, reuse it
//     if (existingConversation) {
//       let conversation = existingConversation;

//       // Attach connected WhatsApp account if missing
//       if (
//         !existingConversation.whatsappAccountId &&
//         whatsappAccount
//       ) {
//         conversation = await prisma.conversation.update({
//           where: {
//             id: existingConversation.id,
//           },
//           data: {
//             whatsappAccountId: whatsappAccount.id,
//           },
//           include: {
//             customer: true,
//             whatsappAccount: true,
//             messages: {
//               orderBy: {
//                 createdAt: "asc",
//               },
//             },
//           },
//         });
//       }

//       return res.status(200).json({
//         success: true,
//         message: "Conversation already exists",
//         conversation,
//       });
//     }

//     // 5. Check if an old conversation exists with this phone
//     // but is not linked to a customer yet
//     const phoneConversation =
//       await prisma.conversation.findFirst({
//         where: {
//           phone: customer.phone,
//           companyId,
//           customerId: null,
//         },
//         include: {
//           customer: true,
//           whatsappAccount: true,
//           messages: {
//             orderBy: {
//               createdAt: "asc",
//             },
//           },
//         },
//       });

//     // 6. Link old conversation to this customer
//     if (phoneConversation) {
//       const updatedConversation =
//         await prisma.conversation.update({
//           where: {
//             id: phoneConversation.id,
//           },
//           data: {
//             customerId: customer.id,
//             ...(whatsappAccount && {
//               whatsappAccountId: whatsappAccount.id,
//             }),
//           },
//           include: {
//             customer: true,
//             whatsappAccount: true,
//             messages: {
//               orderBy: {
//                 createdAt: "asc",
//               },
//             },
//           },
//         });

//       return res.status(200).json({
//         success: true,
//         message: "Existing conversation linked to customer",
//         conversation: updatedConversation,
//       });
//     }

//     // 7. Create a brand-new conversation
//     const conversation = await prisma.conversation.create({
//       data: {
//         companyId,
//         customerId: customer.id,
//         phone: customer.phone,
//         status,
//         channel,
//         lastMessage,
//         unreadCount,
//         // Bot starts ON/OFF following Settings > AI Auto-Reply
//         botEnabled: await getDefaultBotEnabled(companyId),
//         ...(whatsappAccount && {
//           whatsappAccountId: whatsappAccount.id,
//         }),
//       },
//       include: {
//         customer: true,
//         whatsappAccount: true,
//         messages: {
//           orderBy: {
//             createdAt: "asc",
//           },
//         },
//       },
//     });

//     return res.status(201).json({
//       success: true,
//       message: "Conversation created successfully",
//       conversation,
//     });
//   } catch (error) {
//     console.error("Create conversation error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to create conversation",
//       error: error.message,
//     });
//   }
// };

// // GET ALL CONVERSATIONS
// const getConversations = async (req, res) => {
//   try {
//     const conversations = await prisma.conversation.findMany({
//       where: {
//         companyId: req.user.companyId,
//       },
//       include: {
//         customer: true,
//         // Which Instagram account / Facebook Page received this chat.
//         // Only safe fields - never the access token.
//         facebookPage: {
//           select: {
//             id: true,
//             pageName: true,
//             instagramAccountId: true,
//             instagramUsername: true,
//             connectionType: true,
//             status: true,
//           },
//         },
//       },
//       orderBy: {
//         updatedAt: "desc",
//       },
//     });

//     return res.status(200).json({
//       success: true,
//       conversations,
//     });
//   } catch (error) {
//     console.error("Get conversations error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to fetch conversations",
//     });
//   }
// };

// // GET CONVERSATION BY CUSTOMER ID
// const getConversationByCustomerId = async (req, res) => {
//   try {
//     const { customerId } = req.params;

//     // Make sure customer belongs to logged-in company
//     const customer = await prisma.customer.findFirst({
//       where: {
//         id: customerId,
//         companyId: req.user.companyId,
//       },
//     });

//     if (!customer) {
//       return res.status(404).json({
//         success: false,
//         message: "Customer not found",
//       });
//     }

//     const conversation =
//       await prisma.conversation.findFirst({
//         where: {
//           customerId,
//           companyId: req.user.companyId,
//         },
//         include: {
//           customer: true,
//           messages: {
//             orderBy: {
//               createdAt: "asc",
//             },
//           },
//         },
//       });

//     return res.status(200).json({
//       success: true,
//       conversation: conversation || null,
//     });
//   } catch (error) {
//     console.error(
//       "Get conversation by customer error:",
//       error
//     );

//     return res.status(500).json({
//       success: false,
//       message: "Failed to fetch customer conversation",
//     });
//   }
// };

// // GET CONVERSATION BY ID
// const getConversationById = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const conversation =
//       await prisma.conversation.findFirst({
//         where: {
//           id,
//           companyId: req.user.companyId,
//         },
//         include: {
//           customer: true,
//           // Which Instagram account / Facebook Page received this chat.
//           facebookPage: {
//             select: {
//               id: true,
//               pageName: true,
//               instagramAccountId: true,
//               instagramUsername: true,
//               connectionType: true,
//               status: true,
//             },
//           },
//           messages: {
//             orderBy: {
//               createdAt: "asc",
//             },
//           },
//         },
//       });

//     if (!conversation) {
//       return res.status(404).json({
//         success: false,
//         message: "Conversation not found",
//       });
//     }

//     return res.status(200).json({
//       success: true,
//       conversation,
//     });
//   } catch (error) {
//     console.error(
//       "Get conversation by ID error:",
//       error
//     );

//     return res.status(500).json({
//       success: false,
//       message: "Failed to fetch conversation",
//     });
//   }
// };

// // UPDATE CONVERSATION STATUS
// const updateConversationStatus = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const { status } = req.body;

//     const conversation =
//       await prisma.conversation.updateMany({
//         where: {
//           id,
//           companyId: req.user.companyId,
//         },
//         data: {
//           status,
//         },
//       });

//     if (conversation.count === 0) {
//       return res.status(404).json({
//         success: false,
//         message: "Conversation not found",
//       });
//     }

//     const updatedConversation =
//       await prisma.conversation.findUnique({
//         where: {
//           id,
//         },
//       });

//     return res.status(200).json({
//       success: true,
//       message: "Conversation updated successfully",
//       conversation: updatedConversation,
//     });
//   } catch (error) {
//     console.error(
//       "Update conversation status error:",
//       error
//     );

//     return res.status(500).json({
//       success: false,
//       message: "Failed to update conversation",
//     });
//   }
// };

// // MARK CONVERSATION AS READ
// const markConversationAsRead = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const conversation =
//       await prisma.conversation.updateMany({
//         where: {
//           id,
//           companyId: req.user.companyId,
//         },
//         data: {
//           unreadCount: 0,
//         },
//       });

//     if (conversation.count === 0) {
//       return res.status(404).json({
//         success: false,
//         message: "Conversation not found",
//       });
//     }

//     return res.status(200).json({
//       success: true,
//       message: "Conversation marked as read",
//     });
//   } catch (error) {
//     console.error(
//       "Mark conversation as read error:",
//       error
//     );

//     return res.status(500).json({
//       success: false,
//       message: "Failed to mark conversation as read",
//     });
//   }
// };

// // MARK CONVERSATION AS UNREAD
// const markConversationAsUnread = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const conversation =
//       await prisma.conversation.updateMany({
//         where: {
//           id,
//           companyId: req.user.companyId,
//         },
//         data: {
//           unreadCount: 1,
//         },
//       });

//     if (conversation.count === 0) {
//       return res.status(404).json({
//         success: false,
//         message: "Conversation not found",
//       });
//     }

//     return res.status(200).json({
//       success: true,
//       message: "Conversation marked as unread",
//     });
//   } catch (error) {
//     console.error(
//       "Mark conversation as unread error:",
//       error
//     );

//     return res.status(500).json({
//       success: false,
//       message: "Failed to mark conversation as unread",
//     });
//   }
// };

// // TOGGLE BOT
// const toggleConversationBot = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const { botEnabled } = req.body;

//     if (typeof botEnabled !== "boolean") {
//       return res.status(400).json({
//         success: false,
//         message: "botEnabled must be true or false",
//       });
//     }

//     const conversation =
//       await prisma.conversation.updateMany({
//         where: {
//           id,
//           companyId: req.user.companyId,
//         },
//         data: {
//           botEnabled,
//         },
//       });

//     if (conversation.count === 0) {
//       return res.status(404).json({
//         success: false,
//         message: "Conversation not found",
//       });
//     }

//     return res.status(200).json({
//       success: true,
//       message: `Bot ${
//         botEnabled ? "enabled" : "disabled"
//       } for this conversation`,
//     });
//   } catch (error) {
//     console.error(
//       "Toggle conversation bot error:",
//       error
//     );

//     return res.status(500).json({
//       success: false,
//       message: "Failed to update bot status",
//     });
//   }
// };

// // CLEAR CHAT
// const clearConversationMessages = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const conversation =
//       await prisma.conversation.findFirst({
//         where: {
//           id,
//           companyId: req.user.companyId,
//         },
//       });

//     if (!conversation) {
//       return res.status(404).json({
//         success: false,
//         message: "Conversation not found",
//       });
//     }

//     await prisma.message.deleteMany({
//       where: {
//         conversationId: id,
//       },
//     });

//     const updatedConversation =
//       await prisma.conversation.update({
//         where: {
//           id,
//         },
//         data: {
//           lastMessage: "",
//           unreadCount: 0,
//         },
//       });

//     return res.status(200).json({
//       success: true,
//       message: "Chat cleared successfully",
//       conversation: updatedConversation,
//     });
//   } catch (error) {
//     console.error(
//       "Clear conversation messages error:",
//       error
//     );

//     return res.status(500).json({
//       success: false,
//       message: "Failed to clear chat",
//     });
//   }
// };

// // DELETE CONVERSATION
// const deleteConversation = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const conversation =
//       await prisma.conversation.findFirst({
//         where: {
//           id,
//           companyId: req.user.companyId,
//         },
//       });

//     if (!conversation) {
//       return res.status(404).json({
//         success: false,
//         message: "Conversation not found",
//       });
//     }

//     await prisma.conversation.delete({
//       where: {
//         id,
//       },
//     });

//     return res.status(200).json({
//       success: true,
//       message: "Conversation deleted successfully",
//     });
//   } catch (error) {
//     console.error(
//       "Delete conversation error:",
//       error
//     );

//     return res.status(500).json({
//       success: false,
//       message: "Failed to delete conversation",
//     });
//   }
// };

// module.exports = {
//   createConversation,
//   getConversations,
//   getConversationByCustomerId,
//   getConversationById,
//   updateConversationStatus,
//   toggleConversationBot,
//   markConversationAsRead,
//   markConversationAsUnread,
//   clearConversationMessages,
//   deleteConversation,
// };



const prisma = require("../config/prisma");
const { getDefaultBotEnabled } = require("../utils/botDefault");

// CREATE CONVERSATION
const createConversation = async (req, res) => {
  try {
    const {
      customerId,
      status = "OPEN",
      channel = "WHATSAPP",
      lastMessage = "",
      unreadCount = 0,
    } = req.body;

    if (!customerId) {
      return res.status(400).json({
        success: false,
        message: "Customer ID is required",
      });
    }

    const companyId = req.user.companyId;

    // 1. Check customer belongs to this company
    const customer = await prisma.customer.findFirst({
      where: {
        id: customerId,
        companyId,
      },
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    // 2. Get connected WhatsApp account for this company
    const whatsappAccount =
      await prisma.whatsAppAccount.findFirst({
        where: {
          companyId,
          status: "CONNECTED",
        },
      });

    // 3. Check whether this customer already has a conversation
    const existingConversation =
      await prisma.conversation.findUnique({
        where: {
          customerId,
        },
        include: {
          customer: true,
          whatsappAccount: true,
          messages: {
            orderBy: {
              createdAt: "asc",
            },
          },
        },
      });

    // 4. If conversation already exists, reuse it
    if (existingConversation) {
      let conversation = existingConversation;

      // Attach connected WhatsApp account if missing
      if (
        !existingConversation.whatsappAccountId &&
        whatsappAccount
      ) {
        conversation = await prisma.conversation.update({
          where: {
            id: existingConversation.id,
          },
          data: {
            whatsappAccountId: whatsappAccount.id,
          },
          include: {
            customer: true,
            whatsappAccount: true,
            messages: {
              orderBy: {
                createdAt: "asc",
              },
            },
          },
        });
      }

      return res.status(200).json({
        success: true,
        message: "Conversation already exists",
        conversation,
      });
    }

    // 5. Check if an old conversation exists with this phone
    // but is not linked to a customer yet
    const phoneConversation =
      await prisma.conversation.findFirst({
        where: {
          phone: customer.phone,
          companyId,
          customerId: null,
        },
        include: {
          customer: true,
          whatsappAccount: true,
          messages: {
            orderBy: {
              createdAt: "asc",
            },
          },
        },
      });

    // 6. Link old conversation to this customer
    if (phoneConversation) {
      const updatedConversation =
        await prisma.conversation.update({
          where: {
            id: phoneConversation.id,
          },
          data: {
            customerId: customer.id,
            ...(whatsappAccount && {
              whatsappAccountId: whatsappAccount.id,
            }),
          },
          include: {
            customer: true,
            whatsappAccount: true,
            messages: {
              orderBy: {
                createdAt: "asc",
              },
            },
          },
        });

      return res.status(200).json({
        success: true,
        message: "Existing conversation linked to customer",
        conversation: updatedConversation,
      });
    }

    // 7. Create a brand-new conversation
    const conversation = await prisma.conversation.create({
      data: {
        companyId,
        customerId: customer.id,
        phone: customer.phone,
        status,
        channel,
        lastMessage,
        unreadCount,
        // Bot starts ON/OFF following Settings > AI Auto-Reply
        botEnabled: await getDefaultBotEnabled(companyId),
        ...(whatsappAccount && {
          whatsappAccountId: whatsappAccount.id,
        }),
      },
      include: {
        customer: true,
        whatsappAccount: true,
        messages: {
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    });

    return res.status(201).json({
      success: true,
      message: "Conversation created successfully",
      conversation,
    });
  } catch (error) {
    console.error("Create conversation error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create conversation",
      error: error.message,
    });
  }
};

// GET ALL CONVERSATIONS
//
// Without `limit` this works exactly as before (every conversation).
// With `limit` it returns one page, newest first:
//   limit, beforeUpdatedAt + beforeId (cursor = last row of the previous page),
//   channel (WHATSAPP | MESSENGER | INSTAGRAM), search, unread, customerId
const CONVERSATION_LIST_INCLUDE = {
  customer: true,
  // Which Instagram account / Facebook Page received this chat.
  // Only safe fields - never the access token.
  facebookPage: {
    select: {
      id: true,
      pageName: true,
      instagramAccountId: true,
      instagramUsername: true,
      connectionType: true,
      status: true,
    },
  },
};

const getConversations = async (req, res) => {
  try {
    const companyId = req.user.companyId;

    const pageSize = Math.min(parseInt(req.query.limit, 10) || 0, 100);

    // ---------------------------------------------------------------
    // Old behaviour: no paging, return everything
    // ---------------------------------------------------------------
    if (!pageSize) {
      const conversations = await prisma.conversation.findMany({
        where: {
          companyId,
        },
        include: CONVERSATION_LIST_INCLUDE,
        orderBy: {
          updatedAt: "desc",
        },
      });

      return res.status(200).json({
        success: true,
        conversations,
      });
    }

    // ---------------------------------------------------------------
    // Paged
    // ---------------------------------------------------------------
    const { channel, customerId, beforeUpdatedAt, beforeId } = req.query;
    const search = String(req.query.search || "").trim();
    const unreadOnly =
      req.query.unread === "true" || req.query.unread === "1";

    // Part 1: company + channel (+ customer). Used for the unread total.
    const baseWhere = { companyId };

    if (channel === "WHATSAPP") {
      // Same rule the screen uses: anything that is not Messenger /
      // Instagram is treated as WhatsApp.
      baseWhere.channel = { notIn: ["MESSENGER", "INSTAGRAM"] };
    } else if (channel === "MESSENGER" || channel === "INSTAGRAM") {
      baseWhere.channel = channel;
    }

    if (customerId) {
      baseWhere.customerId = String(customerId);
    }

    // Part 2: search + unread filter. Used for the list and its total.
    const filters = [];

    if (unreadOnly) {
      filters.push({ unreadCount: { gt: 0 } });
    }

    if (search) {
      filters.push({
        OR: [
          { customer: { name: { contains: search, mode: "insensitive" } } },
          { customer: { phone: { contains: search } } },
          { phone: { contains: search } },
          { contactName: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    const filteredWhere = filters.length
      ? { AND: [baseWhere, ...filters] }
      : baseWhere;

    // Part 3: "everything older than the last row I already have"
    const cursorDate = beforeUpdatedAt ? new Date(beforeUpdatedAt) : null;
    const hasCursor =
      cursorDate && !Number.isNaN(cursorDate.getTime()) && beforeId;

    const pageWhere = hasCursor
      ? {
          AND: [
            filteredWhere,
            {
              OR: [
                { updatedAt: { lt: cursorDate } },
                { updatedAt: cursorDate, id: { lt: String(beforeId) } },
              ],
            },
          ],
        }
      : filteredWhere;

    // Totals are only needed for the first page (the screen keeps them)
    const [rows, total, unreadTotal] = await Promise.all([
      prisma.conversation.findMany({
        where: pageWhere,
        include: CONVERSATION_LIST_INCLUDE,
        // id is added so chats with the same updatedAt never swap pages
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        take: pageSize + 1,
      }),

      hasCursor
        ? Promise.resolve(null)
        : prisma.conversation.count({ where: filteredWhere }),

      hasCursor
        ? Promise.resolve(null)
        : prisma.conversation.count({
            where: { AND: [baseWhere, { unreadCount: { gt: 0 } }] },
          }),
    ]);

    const hasMore = rows.length > pageSize;
    const conversations = hasMore ? rows.slice(0, pageSize) : rows;
    const last = conversations[conversations.length - 1];

    return res.status(200).json({
      success: true,
      conversations,
      pagination: {
        limit: pageSize,
        hasMore,
        nextCursor:
          hasMore && last
            ? { updatedAt: last.updatedAt, id: last.id }
            : null,
        total,
        unreadTotal,
      },
    });
  } catch (error) {
    console.error("Get conversations error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch conversations",
    });
  }
};

// GET CONVERSATION BY CUSTOMER ID
const getConversationByCustomerId = async (req, res) => {
  try {
    const { customerId } = req.params;

    // Make sure customer belongs to logged-in company
    const customer = await prisma.customer.findFirst({
      where: {
        id: customerId,
        companyId: req.user.companyId,
      },
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    const conversation =
      await prisma.conversation.findFirst({
        where: {
          customerId,
          companyId: req.user.companyId,
        },
        include: {
          customer: true,
          messages: {
            orderBy: {
              createdAt: "asc",
            },
          },
        },
      });

    return res.status(200).json({
      success: true,
      conversation: conversation || null,
    });
  } catch (error) {
    console.error(
      "Get conversation by customer error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to fetch customer conversation",
    });
  }
};

// GET CONVERSATION BY ID
const getConversationById = async (req, res) => {
  try {
    const { id } = req.params;

    const conversation =
      await prisma.conversation.findFirst({
        where: {
          id,
          companyId: req.user.companyId,
        },
        include: {
          customer: true,
          // Which Instagram account / Facebook Page received this chat.
          facebookPage: {
            select: {
              id: true,
              pageName: true,
              instagramAccountId: true,
              instagramUsername: true,
              connectionType: true,
              status: true,
            },
          },
          messages: {
            orderBy: {
              createdAt: "asc",
            },
          },
        },
      });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    return res.status(200).json({
      success: true,
      conversation,
    });
  } catch (error) {
    console.error(
      "Get conversation by ID error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to fetch conversation",
    });
  }
};

// UPDATE CONVERSATION STATUS
const updateConversationStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const conversation =
      await prisma.conversation.updateMany({
        where: {
          id,
          companyId: req.user.companyId,
        },
        data: {
          status,
        },
      });

    if (conversation.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    const updatedConversation =
      await prisma.conversation.findUnique({
        where: {
          id,
        },
      });

    return res.status(200).json({
      success: true,
      message: "Conversation updated successfully",
      conversation: updatedConversation,
    });
  } catch (error) {
    console.error(
      "Update conversation status error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to update conversation",
    });
  }
};

// MARK CONVERSATION AS READ
const markConversationAsRead = async (req, res) => {
  try {
    const { id } = req.params;

    const conversation =
      await prisma.conversation.updateMany({
        where: {
          id,
          companyId: req.user.companyId,
        },
        data: {
          unreadCount: 0,
        },
      });

    if (conversation.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Conversation marked as read",
    });
  } catch (error) {
    console.error(
      "Mark conversation as read error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to mark conversation as read",
    });
  }
};

// MARK CONVERSATION AS UNREAD
const markConversationAsUnread = async (req, res) => {
  try {
    const { id } = req.params;

    const conversation =
      await prisma.conversation.updateMany({
        where: {
          id,
          companyId: req.user.companyId,
        },
        data: {
          unreadCount: 1,
        },
      });

    if (conversation.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Conversation marked as unread",
    });
  } catch (error) {
    console.error(
      "Mark conversation as unread error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to mark conversation as unread",
    });
  }
};

// TOGGLE BOT
const toggleConversationBot = async (req, res) => {
  try {
    const { id } = req.params;
    const { botEnabled } = req.body;

    if (typeof botEnabled !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "botEnabled must be true or false",
      });
    }

    const conversation =
      await prisma.conversation.updateMany({
        where: {
          id,
          companyId: req.user.companyId,
        },
        data: {
          botEnabled,
        },
      });

    if (conversation.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Bot ${
        botEnabled ? "enabled" : "disabled"
      } for this conversation`,
    });
  } catch (error) {
    console.error(
      "Toggle conversation bot error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to update bot status",
    });
  }
};

// CLEAR CHAT
const clearConversationMessages = async (req, res) => {
  try {
    const { id } = req.params;

    const conversation =
      await prisma.conversation.findFirst({
        where: {
          id,
          companyId: req.user.companyId,
        },
      });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    await prisma.message.deleteMany({
      where: {
        conversationId: id,
      },
    });

    const updatedConversation =
      await prisma.conversation.update({
        where: {
          id,
        },
        data: {
          lastMessage: "",
          unreadCount: 0,
        },
      });

    return res.status(200).json({
      success: true,
      message: "Chat cleared successfully",
      conversation: updatedConversation,
    });
  } catch (error) {
    console.error(
      "Clear conversation messages error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to clear chat",
    });
  }
};

// DELETE CONVERSATION
const deleteConversation = async (req, res) => {
  try {
    const { id } = req.params;

    const conversation =
      await prisma.conversation.findFirst({
        where: {
          id,
          companyId: req.user.companyId,
        },
      });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    await prisma.conversation.delete({
      where: {
        id,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Conversation deleted successfully",
    });
  } catch (error) {
    console.error(
      "Delete conversation error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to delete conversation",
    });
  }
};

module.exports = {
  createConversation,
  getConversations,
  getConversationByCustomerId,
  getConversationById,
  updateConversationStatus,
  toggleConversationBot,
  markConversationAsRead,
  markConversationAsUnread,
  clearConversationMessages,
  deleteConversation,
};