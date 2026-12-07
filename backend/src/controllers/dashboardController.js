const prisma = require("../config/prisma");

// ---------------------------------------------------------------------
// Short-lived in-memory cache, so opening / refreshing the dashboard does
// not hit the database every time. The numbers can be up to
// DASHBOARD_CACHE_TTL_MS old. Admins of a company share one entry;
// every employee has their own (their tasks / tickets are filtered).
// ---------------------------------------------------------------------
const DASHBOARD_CACHE_TTL_MS = 30 * 1000;
const DASHBOARD_CACHE_MAX = 500;

const dashboardCache = new Map(); // key -> { data, expires }
const dashboardInFlight = new Map(); // key -> Promise (same request running)

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// Turns [{ status, _count: { _all } }] into { TODO: 3, DONE: 1 }
const countsByStatus = (groups) => {
  const result = {};

  for (const group of groups) {
    result[group.status] = group._count._all;
  }

  return result;
};

const sumCounts = (counts) =>
  Object.values(counts).reduce((sum, value) => sum + value, 0);

// Builds the dashboard numbers. Every query runs at the same time.
const buildDashboardStats = async ({ userId, role, companyId }) => {
  const taskFilter =
    role === "ADMIN"
      ? { companyId }
      : { companyId, assignedToId: userId };

  const ticketFilter =
    role === "ADMIN"
      ? { companyId }
      : { companyId, assignedToId: userId };

  const [
    totalCustomers,
    totalEmployees,
    totalConversations,
    unreadConversations,
    totalLeads,
    totalCampaigns,
    totalTemplates,
    leadGrowthRaw,
    taskGroups,
    ticketGroups,
  ] = await Promise.all([
    prisma.customer.count({
      where: {
        companyId,
      },
    }),

    prisma.user.count({
      where: {
        companyId,
        role: "USER",
      },
    }),

    prisma.conversation.count({
      where: {
        customer: {
          companyId,
        },
      },
    }),

    prisma.conversation.count({
      where: {
        unreadCount: {
          gt: 0,
        },
        customer: {
          companyId,
        },
      },
    }),

    prisma.lead.count({
      where: {
        companyId,
      },
    }),

    prisma.campaign.count({
      where: {
        companyId,
      },
    }),

    prisma.template.count({
      where: {
        companyId,
      },
    }),

    // Lead Growth (Last 6 Months)
    prisma.$queryRaw`
      SELECT
        TO_CHAR(DATE_TRUNC('month', "createdAt"), 'Mon') AS month,
        COUNT(*)::int AS leads
      FROM "Lead"
      WHERE "companyId" = ${companyId}
      AND "createdAt" >= DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '5 months'
      GROUP BY DATE_TRUNC('month', "createdAt")
      ORDER BY DATE_TRUNC('month', "createdAt");
    `,

    // Task statistics: ONE query for every status
    prisma.task.groupBy({
      by: ["status"],
      where: taskFilter,
      _count: { _all: true },
    }),

    // Ticket statistics: ONE query for every status
    prisma.ticket.groupBy({
      by: ["status"],
      where: ticketFilter,
      _count: { _all: true },
    }),
  ]);

  // ===========================
  // Fill Missing Months
  // ===========================

  const currentMonth = new Date().getMonth();

  const lastSixMonths = [];

  for (let i = 5; i >= 0; i--) {
    const monthIndex = (currentMonth - i + 12) % 12;

    lastSixMonths.push({
      month: MONTH_NAMES[monthIndex],
      leads: 0,
    });
  }

  leadGrowthRaw.forEach((item) => {
    const month = lastSixMonths.find((m) => m.month === item.month);

    if (month) {
      month.leads = Number(item.leads);
    }
  });

  // ===========================
  // Task / Ticket numbers
  // ===========================

  const tasks = countsByStatus(taskGroups);
  const tickets = countsByStatus(ticketGroups);

  return {
    totalCustomers,
    totalEmployees,
    totalConversations,
    unreadConversations,
    totalLeads,
    totalCampaigns,
    totalTemplates,

    tasks: {
      total: sumCounts(tasks),
      todo: tasks.TODO || 0,
      inProgress: tasks.IN_PROGRESS || 0,
      review: tasks.REVIEW || 0,
      completed: tasks.COMPLETED || 0,
    },

    tickets: {
      total: sumCounts(tickets),
      open: tickets.OPEN || 0,
      inProgress: tickets.IN_PROGRESS || 0,
      resolved: tickets.RESOLVED || 0,
      closed: tickets.CLOSED || 0,
    },

    leadGrowth: lastSixMonths,
  };
};

const getDashboardStats = async (req, res) => {
  try {
    const { userId, role, companyId } = req.user;

    const cacheKey =
      role === "ADMIN"
        ? `${companyId}:ADMIN`
        : `${companyId}:${userId}`;

    // 1. Fresh answer already saved
    const hit = dashboardCache.get(cacheKey);

    if (hit && hit.expires > Date.now()) {
      return res.status(200).json({
        success: true,
        data: hit.data,
      });
    }

    // 2. Same numbers are being calculated right now: wait for them
    let running = dashboardInFlight.get(cacheKey);

    if (!running) {
      running = buildDashboardStats({ userId, role, companyId }).finally(
        () => dashboardInFlight.delete(cacheKey)
      );

      dashboardInFlight.set(cacheKey, running);
    }

    const data = await running;

    if (dashboardCache.size >= DASHBOARD_CACHE_MAX) {
      dashboardCache.clear();
    }

    dashboardCache.set(cacheKey, {
      data,
      expires: Date.now() + DASHBOARD_CACHE_TTL_MS,
    });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("Dashboard Stats Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch dashboard stats",
    });
  }
};

// ===========================
// Recent Conversations (for dashboard widget)
// ===========================

const getRecentConversations = async (req, res) => {
  try {
    const { companyId } = req.user;
    const limit = Math.min(parseInt(req.query.limit) || 5, 20);

    const conversations = await prisma.conversation.findMany({
      where: { companyId },
      include: {
        customer: {
          select: { name: true, phone: true },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: limit,
    });

    return res.status(200).json({
      success: true,
      conversations,
    });
  } catch (error) {
    console.error("Get recent conversations error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch recent conversations",
    });
  }
};

module.exports = {
  getDashboardStats,
  getRecentConversations,
};