import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { Ticket } from '../types';
import { useAuth } from '../contexts/AuthContext';

export interface TicketFilters {
  status?: string;
  priority?: string;
  slaStatus?: string;
  departmentId?: string;
  supportGroupId?: string;
  assignedToUserId?: string;
  organizationId?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}

export function useScopedTickets(filters: TicketFilters = {}) {
  const { token, user } = useAuth();

  return useQuery<Ticket[]>({
    queryKey: ['scoped-tickets', user?.role, user?.departmentId, user?.organizationId, filters],
    queryFn: async () => {
      const activeToken = token || localStorage.getItem('token');
      if (!activeToken) return [];

      const params = new URLSearchParams();
      if (filters.status && filters.status !== 'ALL') params.append('status', filters.status);
      if (filters.priority && filters.priority !== 'ALL') params.append('priority', filters.priority);
      if (filters.slaStatus && filters.slaStatus !== 'ALL') params.append('slaStatus', filters.slaStatus);
      if (filters.departmentId && filters.departmentId !== 'ALL') params.append('departmentId', filters.departmentId);
      if (filters.supportGroupId && filters.supportGroupId !== 'ALL') params.append('supportGroupId', filters.supportGroupId);
      if (filters.assignedToUserId && filters.assignedToUserId !== 'ALL') params.append('assignedToUserId', filters.assignedToUserId);
      if (filters.organizationId && filters.organizationId !== 'ALL') params.append('organizationId', filters.organizationId);
      if (filters.search) params.append('search', filters.search);
      if (filters.startDate) params.append('startDate', filters.startDate);
      if (filters.endDate) params.append('endDate', filters.endDate);

      try {
        const res = await axios.get(`/api/tickets?${params.toString()}`, {
          headers: { Authorization: `Bearer ${activeToken}` },
        });
        return Array.isArray(res.data) ? res.data : [];
      } catch (err) {
        console.error('Error fetching scoped tickets:', err);
        return [];
      }
    },
    enabled: Boolean(token || localStorage.getItem('token')),
    staleTime: 5000,
  });
}
