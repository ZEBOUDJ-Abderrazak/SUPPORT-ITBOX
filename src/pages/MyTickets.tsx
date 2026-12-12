import { Table, Tag, Button, Space, notification } from 'antd';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { useNavigate } from 'react-router-dom';

export default function MyTickets() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: tickets, isLoading } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: async () => {
      const res = await api.get('/tickets');
      return res.data;
    },
  });

  const completeMutation = useMutation({
    mutationFn: (id: number) => api.patch(`/tickets/${id}/complete`),
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Ticket marked as completed' });
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
    },
  });

  const openMutation = useMutation({
    mutationFn: (id: number) => api.patch(`/tickets/${id}/open`),
    onSuccess: () => {
      notification.success({ message: 'Success', description: 'Ticket reopened' });
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
    },
  });

  const columns = [
    { title: 'ID', dataIndex: 'ticketKey', render: (key: string) => <Tag color="blue">{key}</Tag> },
    { title: 'Title', dataIndex: 'title' },
    { title: 'Status', render: (_: any, rec: any) => <Tag color={rec.status === 'OPEN' ? 'red' : 'green'}>{rec.status}</Tag> },
    { title: 'Priority', dataIndex: 'priority' },
    { title: 'Department', dataIndex: ['assignedDept', 'name'] },
    { title: 'Created At', render: (_: any, rec: any) => new Date(rec.createdAt).toLocaleString() },
    {
      title: 'Action',
      render: (_: any, rec: any) => (
        <Space>
          {rec.status !== 'COMPLETED' && (
            <Button size="small" type="primary" onClick={() => completeMutation.mutate(rec.id)}>Complete</Button>
          )}
          {rec.status === 'COMPLETED' && (
            <Button size="small" onClick={() => openMutation.mutate(rec.id)}>Reopen</Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: 24, maxWidth: 1000, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2>My Tickets</h2>
        <Button type="primary" onClick={() => navigate('/')}>Create New Ticket</Button>
      </div>
      <Table dataSource={Array.isArray(tickets) ? tickets : []} columns={columns} loading={isLoading} rowKey="id" />
    </div>
  );
}
