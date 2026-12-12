export type CanonicalPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export const SLA_HOURS_BY_PRIORITY: Record<CanonicalPriority, number> = {
  CRITICAL: 1,
  HIGH: 4,
  MEDIUM: 12,
  LOW: 24,
};

export const TERMINAL_TICKET_STATUSES = ['RESOLVED', 'COMPLETED', 'CLOSED'] as const;

export function isTicketResolvedStatus(status?: string | null): boolean {
  if (!status) return false;
  return (TERMINAL_TICKET_STATUSES as readonly string[]).includes(status);
}

export function getSlaHoursForPriority(priority?: string | null): number {
  const key = (priority || 'MEDIUM').toUpperCase() as CanonicalPriority;
  return SLA_HOURS_BY_PRIORITY[key] ?? SLA_HOURS_BY_PRIORITY.MEDIUM;
}

export function computeSlaDeadline(priority?: string | null, baseTimestampMs = Date.now()): string {
  const hours = getSlaHoursForPriority(priority);
  return new Date(baseTimestampMs + hours * 3600000).toISOString();
}
