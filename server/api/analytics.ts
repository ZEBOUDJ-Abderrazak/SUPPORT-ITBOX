import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { authenticate, authorize, AuthenticatedRequest, Role } from '../middleware/rbac';
import { Resource, Action } from '../../shared/rbac';
import { auditDenial } from '../utils/accessLog';
import { TicketStatus } from '../../src/types';

const router = Router();
const prismaClient = prisma as any;

router.use(authenticate);

function scopeAnalyticsTickets(allTickets: any[], user: any) {
  const role = user.role as Role;
  if (role === Role.SUPER_ADMIN || role === Role.ADMIN || role === Role.FINANCE || role === Role.AUDITOR || role === Role.API_SERVICE) {
    return allTickets;
  }
  if (role === Role.DEPT_MANAGER || role === Role.AGENT_L3 || role === Role.AGENT_L2) {
    const deptId = user.departmentId || user.defaultDeptId;
    return deptId ? allTickets.filter((t: any) => (t.assignedDeptId || t.departmentId) === deptId) : [];
  }
  if (role === Role.AGENT_L1) {
    const deptId = user.departmentId || user.defaultDeptId;
    if (!deptId) return [];
    return allTickets.filter((t: any) => {
      const matchDept = (t.assignedDeptId || t.departmentId) === deptId;
      const assignedId = t.assignedToUserId || t.assignedAgentId;
      return matchDept && (!assignedId || assignedId === user.id);
    });
  }
  if (role === Role.FIELD_TECH) {
    return allTickets.filter((t: any) => t.assignedToUserId === user.id || t.assignedAgentId === user.id);
  }
  if (role === Role.CLIENT_ADMIN || (user.role as string) === 'CUSTOMER_ADMIN') {
    return user.organizationId
      ? allTickets.filter((t: any) => t.organizationId === user.organizationId)
      : allTickets.filter((t: any) => t.createdById === user.id);
  }
  if (role === Role.CLIENT_USER || (user.role as string) === 'CUSTOMER_USER' || (user.role as string) === 'USER') {
    return allTickets.filter((t: any) => t.createdById === user.id);
  }
  return [];
}

router.get('/dashboard', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    if (user.role === Role.TELEPHONY_OPERATOR) {
      auditDenial(user, Resource.REPORT, Action.READ, req, null, 'Telephony Operator denied dashboard analytics');
      return res.status(403).json({ error: 'FORBIDDEN: Role does not have REPORT read permission' });
    }

    const {
      startDate,
      endDate,
      timeRange = '7d',
      departmentId,
      supportGroupId,
      agentId,
      priority,
      status,
      organizationId,
    } = req.query;

    const [rawTickets, allUsers, allDepts, allCsat] = await Promise.all([
      prismaClient.ticket.findMany(),
      prismaClient.user.findMany(),
      prismaClient.department.findMany(),
      prismaClient.csatFeedback.findMany(),
    ]);

    const scopedTickets = scopeAnalyticsTickets(rawTickets, user);

    // Apply global filters (never allowing scoped role to override its boundary)
    const filteredTickets = scopedTickets.filter((t: any) => {
      if (departmentId && departmentId !== 'ALL' && t.assignedDeptId !== departmentId) return false;
      if (supportGroupId && supportGroupId !== 'ALL' && t.supportGroupId !== supportGroupId) return false;
      if (agentId && agentId !== 'ALL' && t.assignedToUserId !== agentId) return false;
      if (priority && priority !== 'ALL' && t.priority !== priority) return false;
      if (status && status !== 'ALL' && t.status !== status) return false;
      if (organizationId && organizationId !== 'ALL' && t.organizationId !== organizationId) return false;

      const createdTime = new Date(t.createdAt).getTime();
      if (startDate) {
        const start = new Date(startDate as string).getTime();
        if (!Number.isNaN(start) && createdTime < start) return false;
      }
      if (endDate) {
        const end = new Date(endDate as string).getTime() + 86400000;
        if (!Number.isNaN(end) && createdTime > end) return false;
      }
      return true;
    });

    const now = Date.now();
    const oneDayMs = 86400000;
    let periodDays = 7;
    if (timeRange === 'today' || timeRange === '24h') periodDays = 1;
    else if (timeRange === '30d') periodDays = 30;
    else if (timeRange === 'all') periodDays = 90;

    const currentPeriodStart = now - periodDays * oneDayMs;
    const previousPeriodStart = currentPeriodStart - periodDays * oneDayMs;

    const isUnsolved = (t: any) => !['COMPLETED', 'RESOLVED', 'CLOSED'].includes(t.status);
    const isResolved = (t: any) => ['COMPLETED', 'RESOLVED', 'CLOSED'].includes(t.status);
    const isCriticalOpen = (t: any) => isUnsolved(t) && t.priority === 'CRITICAL';
    const isBreached = (t: any) => {
      if (t.slaStatus === 'BREACHED') return true;
      if (t.slaDeadline && new Date(t.slaDeadline).getTime() < now && isUnsolved(t)) return true;
      return false;
    };
    const isSlaCompliant = (t: any) => !isBreached(t);
    const isUnassigned = (t: any) => isUnsolved(t) && (!t.assignedToUserId || t.assignedToUserId === 'unassigned');
    const isWaitingCust = (t: any) => t.status === 'PENDING_CUSTOMER' || t.status === 'WAITING_CUSTOMER';
    const isOverdue = (t: any) => {
      if (!isUnsolved(t)) return false;
      const due = t.dueDate ? new Date(t.dueDate).getTime() : t.slaDeadline ? new Date(t.slaDeadline).getTime() : 0;
      return due > 0 && due < now;
    };

    const currentPeriodTickets = filteredTickets.filter((t: any) => new Date(t.createdAt).getTime() >= currentPeriodStart);
    const previousPeriodTickets = filteredTickets.filter((t: any) => {
      const time = new Date(t.createdAt).getTime();
      return time >= previousPeriodStart && time < currentPeriodStart;
    });

    const calculateKpi = (
      title: string,
      currentVal: number,
      previousVal: number,
      isGoodWhenHigher: boolean,
      definition: string,
      filterKey?: string,
      filterValue?: string,
      suffix?: string
    ) => {
      const delta = currentVal - previousVal;
      let percentChange = 0;
      if (previousVal > 0) {
        percentChange = Math.round(((currentVal - previousVal) / previousVal) * 100);
      } else if (currentVal > 0) {
        percentChange = 100;
      }

      let trend: 'up' | 'down' | 'neutral' = 'neutral';
      if (delta > 0) trend = 'up';
      else if (delta < 0) trend = 'down';

      const isGoodTrend = isGoodWhenHigher ? delta >= 0 : delta <= 0;

      return {
        title,
        current: suffix ? `${currentVal}${suffix}` : currentVal,
        previous: suffix ? `${previousVal}${suffix}` : previousVal,
        delta: delta >= 0 ? `+${delta}` : `${delta}`,
        percentChange: Math.abs(percentChange),
        trend,
        isGoodTrend,
        definition,
        filterKey,
        filterValue,
        suffix,
      };
    };

    const isOpenAtSnapshot = (t: any, snapshotMs: number) => {
      const created = new Date(t.createdAt).getTime();
      if (created > snapshotMs) return false;
      const completed = t.completedAt ? new Date(t.completedAt).getTime() : Infinity;
      return completed > snapshotMs && (isUnsolved(t) || completed <= now);
    };

    const openCurrent = filteredTickets.filter(isUnsolved).length;
    const openPrevious = filteredTickets.filter((t: any) => isOpenAtSnapshot(t, currentPeriodStart)).length;

    const critCurrent = filteredTickets.filter(isCriticalOpen).length;
    const critPrevious = filteredTickets.filter((t: any) => t.priority === 'CRITICAL' && isOpenAtSnapshot(t, currentPeriodStart)).length;

    const totalAssessed = filteredTickets.length;
    const compliantCount = filteredTickets.filter(isSlaCompliant).length;
    const slaRateCurrent = totalAssessed > 0 ? Math.round((compliantCount / totalAssessed) * 100) : 100;
    const prevAssessed = previousPeriodTickets.length;
    const slaRatePrevious = prevAssessed > 0
      ? Math.round((previousPeriodTickets.filter(isSlaCompliant).length / prevAssessed) * 100)
      : slaRateCurrent;

    const breachedCurrent = filteredTickets.filter(isBreached).length;
    const breachedPrevious = filteredTickets.filter((t: any) => isOpenAtSnapshot(t, currentPeriodStart) && isBreached(t)).length;

    const unassignedCurrent = filteredTickets.filter(isUnassigned).length;
    const unassignedPrevious = filteredTickets.filter((t: any) => isOpenAtSnapshot(t, currentPeriodStart) && (!t.assignedToUserId || t.assignedToUserId === 'unassigned')).length;

    const todayStart = new Date().setHours(0, 0, 0, 0);
    const yesterdayStart = todayStart - oneDayMs;
    const resolvedTodayCurrent = filteredTickets.filter((t: any) => {
      const compTime = t.completedAt ? new Date(t.completedAt).getTime() : 0;
      return compTime >= todayStart;
    }).length;
    const resolvedTodayPrevious = filteredTickets.filter((t: any) => {
      const compTime = t.completedAt ? new Date(t.completedAt).getTime() : 0;
      return compTime >= yesterdayStart && compTime < todayStart;
    }).length;

    const ticketsWithResponse = filteredTickets.filter((t: any) => typeof t.firstResponseTimeMinutes === 'number');
    const avgResponseCurrent = ticketsWithResponse.length
      ? Math.round(ticketsWithResponse.reduce((acc: number, t: any) => acc + t.firstResponseTimeMinutes, 0) / ticketsWithResponse.length)
      : 0;
    const prevResponseTickets = previousPeriodTickets.filter((t: any) => typeof t.firstResponseTimeMinutes === 'number');
    const avgResponsePrevious = prevResponseTickets.length
      ? Math.round(prevResponseTickets.reduce((acc: number, t: any) => acc + t.firstResponseTimeMinutes, 0) / prevResponseTickets.length)
      : avgResponseCurrent;

    const ticketsWithResolution = filteredTickets.filter((t: any) => typeof t.resolutionTimeHours === 'number');
    const avgResolutionCurrent = ticketsWithResolution.length
      ? Number((ticketsWithResolution.reduce((acc: number, t: any) => acc + t.resolutionTimeHours, 0) / ticketsWithResolution.length).toFixed(1))
      : 0;
    const prevResTickets = previousPeriodTickets.filter((t: any) => typeof t.resolutionTimeHours === 'number');
    const avgResolutionPrevious = prevResTickets.length
      ? Number((prevResTickets.reduce((acc: number, t: any) => acc + t.resolutionTimeHours, 0) / prevResTickets.length).toFixed(1))
      : avgResolutionCurrent;

    const createdTodayCurrent = filteredTickets.filter((t: any) => new Date(t.createdAt).getTime() >= todayStart).length;
    const createdTodayPrevious = filteredTickets.filter((t: any) => {
      const ct = new Date(t.createdAt).getTime();
      return ct >= yesterdayStart && ct < todayStart;
    }).length;

    const waitingCustCurrent = filteredTickets.filter(isWaitingCust).length;
    const waitingCustPrevious = previousPeriodTickets.filter(isWaitingCust).length;

    const agentRoles = new Set(['AGENT_L1', 'AGENT_L2', 'AGENT_L3', 'DEPT_MANAGER', 'FIELD_TECH', 'ADMIN', 'SUPER_ADMIN']);
    const isScopedDeptRole = [Role.DEPT_MANAGER, Role.AGENT_L1, Role.AGENT_L2, Role.AGENT_L3].includes(user.role);
    const userDeptId = user.departmentId || user.defaultDeptId;
    const agentsList = allUsers.filter((u: any) => {
      if (!agentRoles.has(u.role)) return false;
      if (isScopedDeptRole && userDeptId) {
        return u.departmentId === userDeptId || u.defaultDeptId === userDeptId;
      }
      if (departmentId && departmentId !== 'ALL') {
        return u.departmentId === departmentId || u.defaultDeptId === departmentId;
      }
      return true;
    });
    const activeAgentsCount = agentsList.filter((a: any) => a.isActive !== false && !a.isBlocked && (a.availability === 'ONLINE' || a.availability === 'BUSY' || !a.availability)).length;
    const activeAgentsPrevious = activeAgentsCount;

    const overdueCurrent = filteredTickets.filter(isOverdue).length;
    const overduePrevious = previousPeriodTickets.filter(isOverdue).length;

    const kpis = {
      openTickets: calculateKpi('Open Tickets', openCurrent, openPrevious, false, 'Active tickets requiring support intervention', 'status', 'OPEN'),
      criticalOpen: calculateKpi('Critical Open Cases', critCurrent, critPrevious, false, 'Highest priority severity incidents impacting operations', 'priority', 'CRITICAL'),
      slaComplianceRate: calculateKpi('SLA Compliance Rate', slaRateCurrent, slaRatePrevious, true, 'Percentage of tickets acknowledged and resolved within SLA target', undefined, undefined, '%'),
      slaBreached: calculateKpi('SLA Breached Tickets', breachedCurrent, breachedPrevious, false, 'Cases that exceeded contractual resolution thresholds', 'slaStatus', 'BREACHED'),
      unassignedTickets: calculateKpi('Unassigned Tickets', unassignedCurrent, unassignedPrevious, false, 'Newly logged tickets pending technician assignment', 'assignedToUserId', 'unassigned'),
      resolvedToday: calculateKpi('Resolved Today', resolvedTodayCurrent, resolvedTodayPrevious, true, 'Tickets verified and marked resolved today', 'status', 'RESOLVED'),
      avgFirstResponseTime: calculateKpi('Avg First Response', avgResponseCurrent, avgResponsePrevious, false, 'Mean duration in minutes from creation to first response', undefined, undefined, 'm'),
      avgResolutionTime: calculateKpi('Avg Resolution Time', avgResolutionCurrent, avgResolutionPrevious, false, 'Mean elapsed hours to resolve incidents', undefined, undefined, 'h'),
      createdToday: calculateKpi('Created Today', createdTodayCurrent, createdTodayPrevious, false, 'New service requests and incident logs submitted today'),
      waitingCustomer: calculateKpi('Pending Customer', waitingCustCurrent, waitingCustPrevious, false, 'Tickets awaiting client confirmation or diagnostic feedback', 'status', 'PENDING_CUSTOMER'),
      activeAgents: calculateKpi('Active Agents', activeAgentsCount, activeAgentsPrevious, true, 'Engineers currently online and handling queue assignments'),
      overdueTickets: calculateKpi('Overdue Tickets', overdueCurrent, overduePrevious, false, 'Tickets exceeding their targeted completion date', 'slaStatus', 'OVERDUE'),
    };

    const statusMap: Record<string, { label: string; color: string }> = {
      NEW: { label: 'New', color: '#38bdf8' },
      OPEN: { label: 'Open', color: '#6366f1' },
      ASSIGNED: { label: 'Assigned', color: '#818cf8' },
      IN_PROGRESS: { label: 'In Progress', color: '#f59e0b' },
      PENDING_CUSTOMER: { label: 'Pending Customer', color: '#fbbf24' },
      PENDING_VENDOR: { label: 'Pending Vendor', color: '#e879f9' },
      ESCALATED: { label: 'Escalated', color: '#ef4444' },
      RESOLVED: { label: 'Resolved', color: '#10b981' },
      COMPLETED: { label: 'Completed', color: '#059669' },
      CLOSED: { label: 'Closed', color: '#64748b' },
      REOPENED: { label: 'Reopened', color: '#f43f5e' },
    };

    const statusCounts: Record<string, number> = {};
    filteredTickets.forEach((t: any) => {
      const st = t.status || 'OPEN';
      statusCounts[st] = (statusCounts[st] || 0) + 1;
    });

    const statusDistribution = Object.keys(statusMap)
      .filter(st => (statusCounts[st] || 0) > 0)
      .map(st => ({
        status: st as TicketStatus,
        label: statusMap[st].label,
        count: statusCounts[st] || 0,
        percentage: Math.round(((statusCounts[st] || 0) / (filteredTickets.length || 1)) * 100),
        color: statusMap[st].color,
      }));

    // Deterministic Volume Over Time
    const volumePoints: Array<{ period: string; created: number; resolved: number; open: number }> = [];
    const daysToShow = periodDays === 1 ? 8 : periodDays === 30 ? 15 : 7;

    if (periodDays === 1) {
      for (let h = 0; h < 24; h += 3) {
        const hourStr = `${String(h).padStart(2, '0')}:00`;
        const cr = filteredTickets.filter((t: any) => {
          const dt = new Date(t.createdAt);
          return dt.getTime() >= currentPeriodStart && dt.getHours() >= h && dt.getHours() < h + 3;
        }).length;
        const resCount = filteredTickets.filter((t: any) => {
          if (!t.completedAt) return false;
          const dt = new Date(t.completedAt);
          return dt.getTime() >= currentPeriodStart && dt.getHours() >= h && dt.getHours() < h + 3;
        }).length;
        volumePoints.push({
          period: hourStr,
          created: cr,
          resolved: resCount,
          open: Math.max(0, openCurrent),
        });
      }
    } else {
      for (let d = daysToShow - 1; d >= 0; d--) {
        const dDate = new Date(now - d * oneDayMs);
        const dayLabel = dDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        const dayStart = new Date(dDate.getFullYear(), dDate.getMonth(), dDate.getDate()).getTime();
        const dayEnd = dayStart + oneDayMs;

        const cr = filteredTickets.filter((t: any) => {
          const ct = new Date(t.createdAt).getTime();
          return ct >= dayStart && ct < dayEnd;
        }).length;

        const resCount = filteredTickets.filter((t: any) => {
          if (!t.completedAt) return false;
          const comp = new Date(t.completedAt).getTime();
          return comp >= dayStart && comp < dayEnd;
        }).length;

        const backlogAtDayEnd = filteredTickets.filter((t: any) => {
          const ct = new Date(t.createdAt).getTime();
          const comp = t.completedAt ? new Date(t.completedAt).getTime() : Infinity;
          return ct < dayEnd && comp >= dayEnd;
        }).length;

        volumePoints.push({
          period: dayLabel,
          created: cr,
          resolved: resCount,
          open: backlogAtDayEnd,
        });
      }
    }

    // Deterministic SLA Performance Trends (zero Math.random)
    const slaTrends = volumePoints.map((v) => {
      const total = v.created + v.resolved;
      const breachedInWindow = filteredTickets.filter((t: any) => {
        if (!isBreached(t)) return false;
        const label = new Date(t.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        return label === v.period;
      }).length;
      const compliance = total > 0 ? Math.max(0, Math.round(((total - breachedInWindow) / total) * 100)) : slaRateCurrent;
      return {
        period: v.period,
        compliance,
        breached: breachedInWindow,
      };
    });

    const slaPerformance = {
      withinSlaCount: compliantCount,
      approachingDeadlineCount: filteredTickets.filter((t: any) => t.slaStatus === 'APPROACHING_DEADLINE').length,
      breachedCount: breachedCurrent,
      complianceRate: slaRateCurrent,
      trends: slaTrends,
    };

    // Aging Tickets Breakdown
    const agingBuckets = { under24h: 0, days1to3: 0, days3to7: 0, over7d: 0 };
    filteredTickets.filter(isUnsolved).forEach((t: any) => {
      const ageHours = (now - new Date(t.createdAt).getTime()) / 3600000;
      if (ageHours < 24) agingBuckets.under24h++;
      else if (ageHours < 72) agingBuckets.days1to3++;
      else if (ageHours < 168) agingBuckets.days3to7++;
      else agingBuckets.over7d++;
    });

    // Escalation Rate
    const escalatedCount = filteredTickets.filter((t: any) => t.status === 'ESCALATED').length;
    const escalationRate = filteredTickets.length > 0 ? Number(((escalatedCount / filteredTickets.length) * 100).toFixed(1)) : 0;

    // CSAT Summary scoped to filtered tickets/department
    const ticketIdSet = new Set(filteredTickets.map((t: any) => Number(t.id)));
    const isGlobalAnalytics = [Role.SUPER_ADMIN, Role.ADMIN, Role.AUDITOR, Role.FINANCE].includes(user.role);
    const scopedCsat = allCsat.filter((c: any) =>
      ticketIdSet.has(Number(c.ticketId)) ||
      (!departmentId && !organizationId && isGlobalAnalytics)
    );
    const csatResponses = scopedCsat.length;
    const csatAvg = csatResponses ? Number((scopedCsat.reduce((s: number, c: any) => s + c.rating, 0) / csatResponses).toFixed(2)) : 0;
    const csatSatisfactionRate = csatResponses ? Math.round((scopedCsat.filter((c: any) => c.rating >= 4).length / csatResponses) * 100) : 0;

    const technicianWorkload = agentsList.map((agent: any) => {
      const agentTickets = filteredTickets.filter((t: any) => t.assignedToUserId === agent.id || t.assignedAgentId === agent.id);
      const agentOpen = agentTickets.filter(isUnsolved).length;
      const agentCrit = agentTickets.filter(isCriticalOpen).length;
      const agentRes = agentTickets.filter(isResolved).length;
      const agentOverdue = agentTickets.filter(isOverdue).length;
      const limit = agent.workloadLimit || 10;

      return {
        id: agent.id,
        name: agent.fullName || agent.email.split('@')[0],
        avatarUrl: agent.avatarUrl,
        role: agent.jobTitle || agent.role,
        supportGroup: agent.supportGroups?.[0] || 'Technical Support',
        openTickets: agentOpen,
        criticalTickets: agentCrit,
        resolvedTickets: agentRes,
        overdueTickets: agentOverdue,
        avgResolutionHours: agent.avgResolutionTimeHours || 0,
        slaCompliance: agent.slaCompliance ?? 100,
        availability: agent.availability || 'ONLINE',
        workloadPercentage: Math.min(100, Math.round((agentOpen / limit) * 100)),
        workloadLimit: limit,
        agentLevel: agent.agentLevel,
        isClientFidelity: Boolean(agent.isClientFidelity),
      };
    });

    const visibleDepts = isScopedDeptRole && userDeptId
      ? allDepts.filter((d: any) => d.id === userDeptId)
      : allDepts;

    const categoriesByDepartment = visibleDepts.map((dept: any) => {
      const deptTickets = filteredTickets.filter((t: any) => t.assignedDeptId === dept.id);
      const catCounts: Record<string, number> = {};
      deptTickets.forEach((t: any) => {
        const cat = t.category || 'General';
        catCounts[cat] = (catCounts[cat] || 0) + 1;
      });
      const categories = Object.keys(catCounts).map(cat => ({
        category: cat,
        count: catCounts[cat],
        percentage: Math.round((catCounts[cat] / (deptTickets.length || 1)) * 100),
      }));
      return { department: dept.name, categories };
    });

    const priorityByDepartment = visibleDepts.map((dept: any) => {
      const deptTickets = filteredTickets.filter((t: any) => t.assignedDeptId === dept.id);
      return {
        department: dept.name.split(' ')[0],
        critical: deptTickets.filter((t: any) => t.priority === 'CRITICAL').length,
        high: deptTickets.filter((t: any) => t.priority === 'HIGH').length,
        medium: deptTickets.filter((t: any) => t.priority === 'MEDIUM').length,
        low: deptTickets.filter((t: any) => t.priority === 'LOW').length,
        total: deptTickets.length,
      };
    });

    const recentActivityFeed = filteredTickets
      .slice(0, 8)
      .map((t: any, index: number) => ({
        id: `act-${t.id}-${index}`,
        type: isResolved(t) ? 'RESOLVED' : t.priority === 'CRITICAL' ? 'ESCALATION' : 'TICKET_UPDATE',
        message: `${t.title} (${t.status})`,
        ticketKey: t.ticketKey,
        ticketId: t.id,
        user: t.assignedAgent?.fullName || t.requesterName || 'Unassigned',
        timestamp: new Date(t.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        priority: t.priority,
        status: t.status,
      }));

    res.json({
      kpis,
      statusDistribution,
      volumeOverTime: volumePoints,
      slaPerformance,
      technicianWorkload,
      categoriesByDepartment,
      priorityByDepartment,
      recentActivityFeed,
      agingTickets: agingBuckets,
      escalationRate,
      escalatedCount,
      csatSummary: {
        totalResponses: csatResponses,
        avgScore: csatAvg,
        satisfactionRate: csatSatisfactionRate,
      },
      totalCount: filteredTickets.length,
      currentPeriodCount: currentPeriodTickets.length,
    });
  } catch (err: any) {
    console.error('Analytics error:', err);
    res.status(500).json({ error: 'Failed to calculate analytics: ' + err.message });
  }
});

// Real-Time Department Operational Health Scoreboard (scoped by role)
router.get('/departments-health', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    if (user.role === Role.TELEPHONY_OPERATOR) {
      auditDenial(user, Resource.REPORT, Action.READ, req, null, 'Telephony denied department health');
      return res.status(403).json({ error: 'FORBIDDEN' });
    }
    if (user.role === Role.CLIENT_ADMIN || user.role === Role.CLIENT_USER) {
      return res.json([]);
    }

    const [departments, rawTickets, allUsers] = await Promise.all([
      prismaClient.department.findMany(),
      prismaClient.ticket.findMany(),
      prismaClient.user.findMany(),
    ]);

    const isScopedDeptRole = [Role.DEPT_MANAGER, Role.AGENT_L1, Role.AGENT_L2, Role.AGENT_L3].includes(user.role);
    const userDeptId = user.departmentId || user.defaultDeptId;
    const visibleDepts = isScopedDeptRole && userDeptId
      ? departments.filter((d: any) => d.id === userDeptId)
      : departments;

    const healthList = visibleDepts.map((dept: any) => {
      const deptTickets = rawTickets.filter((t: any) => t.assignedDeptId === dept.id);
      const totalTickets = deptTickets.length;

      const openTickets = deptTickets.filter((t: any) => !['COMPLETED', 'RESOLVED', 'CLOSED'].includes(t.status)).length;
      const unassignedTickets = deptTickets.filter((t: any) => !t.assignedToUserId && !['COMPLETED', 'RESOLVED', 'CLOSED'].includes(t.status)).length;
      const inProgressTickets = deptTickets.filter((t: any) => t.status === 'IN_PROGRESS').length;
      const resolvedTickets = deptTickets.filter((t: any) => ['COMPLETED', 'RESOLVED', 'CLOSED'].includes(t.status)).length;
      const criticalTickets = deptTickets.filter((t: any) => t.priority === 'CRITICAL' && !['COMPLETED', 'RESOLVED', 'CLOSED'].includes(t.status)).length;
      const overdueTickets = deptTickets.filter((t: any) => t.slaStatus === 'BREACHED').length;

      const slaComplianceRate = totalTickets > 0
        ? Math.max(0, Math.min(100, Math.round(((totalTickets - overdueTickets) / totalTickets) * 100)))
        : 100;

      const activeAgents = allUsers.filter((u: any) =>
        (u.departmentId === dept.id || u.defaultDeptId === dept.id) &&
        u.isActive !== false &&
        u.isBlocked !== true
      );

      let healthStatus: 'HEALTHY' | 'WARNING' | 'CRITICAL' = 'HEALTHY';
      if (criticalTickets > 1 || overdueTickets > 2 || slaComplianceRate < 80) {
        healthStatus = 'CRITICAL';
      } else if (overdueTickets > 0 || unassignedTickets > 3 || slaComplianceRate < 92) {
        healthStatus = 'WARNING';
      }

      const resolvedWithHours = deptTickets.filter((t: any) => typeof t.resolutionTimeHours === 'number');
      const avgResolutionHours = resolvedWithHours.length
        ? Number((resolvedWithHours.reduce((s: number, t: any) => s + t.resolutionTimeHours, 0) / resolvedWithHours.length).toFixed(1))
        : 0;

      return {
        departmentId: dept.id,
        departmentName: dept.name,
        type: dept.type || 'IT',
        slaHours: dept.slaHours || 24,
        totalTickets,
        openTickets,
        unassignedTickets,
        inProgressTickets,
        resolvedTickets,
        criticalTickets,
        overdueTickets,
        slaComplianceRate,
        avgResolutionHours,
        activeAgentsCount: activeAgents.length,
        healthStatus,
      };
    });

    res.json(healthList);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to calculate department health: ' + err.message });
  }
});

export default router;
