import {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from 'react';
import { Modal, Input, List, Tag, Typography, Empty } from 'antd';
import { Search, Zap, FileText, Plus, BarChart2, Inbox, Command } from 'lucide-react';
import { Ticket } from '../types';

const { Text } = Typography;

interface CommandPaletteProps {
  visible: boolean;
  onClose: () => void;
  tickets: Ticket[];
  onSelectTicket: (ticket: Ticket) => void;
  onNavigate: (key: string) => void;
  onOpenCreate: () => void;
}

interface CommandItem {
  key: string;
  title: string;
  subtitle?: string;
  type: 'action' | 'ticket';
  icon?: React.ReactNode;
  badge?: string;
  handler: () => void;
}

export default function CommandPalette({
  visible,
  onClose,
  tickets,
  onSelectTicket,
  onNavigate,
  onOpenCreate,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<any>(null);

  useEffect(() => {
    if (!visible) return;
    setQuery('');
    setSelectedIndex(0);
    const timer = setTimeout(() => inputRef.current?.focus(), 80);
    return () => clearTimeout(timer);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [visible, onClose]);

  const normalizedQuery = query.trim().toLowerCase();

  const actions: CommandItem[] = useMemo(
    () => [
      {
        key: 'analytics',
        title: 'Operational Insights',
        subtitle: 'Open executive dashboard & analytics',
        type: 'action',
        icon: <BarChart2 size={15} />,
        badge: 'CTRL+1',
        handler: () => {
          onNavigate('analytics');
          onClose();
        },
      },
      {
        key: 'tickets',
        title: 'Tickets Command Queue',
        subtitle: 'Jump to active incident & service queue',
        type: 'action',
        icon: <Inbox size={15} />,
        badge: 'CTRL+2',
        handler: () => {
          onNavigate('tickets');
          onClose();
        },
      },
      {
        key: 'create-ticket',
        title: 'Submit New Ticket',
        subtitle: 'Log a new incident or service request',
        type: 'action',
        icon: <Plus size={15} />,
        badge: 'CTRL+N',
        handler: () => {
          onOpenCreate();
          onClose();
        },
      },
    ],
    [onNavigate, onClose, onOpenCreate]
  );

  const filteredTickets: CommandItem[] = useMemo(() => {
    if (!normalizedQuery) return [];
    return tickets
      .filter((ticket) => {
        const title = (ticket.title || '').toLowerCase();
        const key = (ticket.ticketKey || '').toLowerCase();
        const asset = (ticket.otAssetTag || '').toLowerCase();
        return title.includes(normalizedQuery) || key.includes(normalizedQuery) || asset.includes(normalizedQuery);
      })
      .slice(0, 20)
      .map((ticket) => ({
        key: `ticket-${ticket.id}`,
        title: `${ticket.ticketKey || 'TICKET'} — ${ticket.title || 'Untitled Ticket'}`,
        subtitle: ticket.otAssetTag ? `Asset: ${ticket.otAssetTag}` : ticket.organizationName || 'Ticket Record',
        type: 'ticket',
        icon: <FileText size={15} />,
        badge: ticket.priority || ticket.status,
        handler: () => {
          onSelectTicket(ticket);
          onClose();
        },
      }));
  }, [tickets, normalizedQuery, onSelectTicket, onClose]);

  const items = useMemo(() => [...actions, ...filteredTickets], [actions, filteredTickets]);

  const moveSelection = useCallback(
    (direction: 'up' | 'down') => {
      if (items.length === 0) return;
      setSelectedIndex((prev) => (direction === 'down' ? (prev + 1) % items.length : (prev - 1 + items.length) % items.length));
    },
    [items]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveSelection('down');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveSelection('up');
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[selectedIndex]) items[selectedIndex].handler();
    }
  };

  useEffect(() => {
    if (selectedIndex >= items.length) setSelectedIndex(0);
  }, [items.length, selectedIndex]);

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      footer={null}
      closable={false}
      centered
      width={680}
      destroyOnHidden
      styles={{ body: { padding: 0, overflow: 'hidden', borderRadius: 12 } }}
      modalRender={(modal) => (
        <div
          style={{
            borderRadius: 12,
            overflow: 'hidden',
            border: '1px solid #e2e8f0',
            boxShadow: '0 20px 48px rgba(15, 23, 42, 0.14)',
            background: '#ffffff',
          }}
        >
          {modal}
        </div>
      )}
    >
      <div
        style={{
          background: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <Search size={18} className="text-blue-600 shrink-0" />
        <Input
          ref={inputRef}
          value={query}
          variant="borderless"
          placeholder="Search commands, ticket keys, titles, or asset tags..."
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIndex(0);
          }}
          onKeyDown={handleKeyDown}
          style={{ color: '#0f172a', fontSize: 15, padding: 0 }}
        />
        <kbd className="px-2 py-0.5 text-[11px] font-mono font-medium text-slate-500 bg-slate-100 border border-slate-200 rounded-md">
          ESC
        </kbd>
      </div>

      <div
        style={{
          background: '#f8fafc',
          padding: '8px 18px',
          borderBottom: '1px solid #e2e8f0',
          color: '#64748b',
          fontSize: 11,
          letterSpacing: '0.04em',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <Command size={12} className="text-slate-500" />
        <span>COMMAND PALETTE</span>
      </div>

      <div style={{ background: '#ffffff', maxHeight: 400, overflowY: 'auto' }}>
        {items.length === 0 ? (
          <div style={{ padding: 40 }}>
            <Empty description={<Text style={{ color: '#64748b' }}>No matching commands or tickets</Text>} />
          </div>
        ) : (
          <List
            dataSource={items}
            renderItem={(item, index) => {
              const selected = selectedIndex === index;
              return (
                <div
                  onClick={item.handler}
                  onMouseEnter={() => setSelectedIndex(index)}
                  style={{
                    padding: '12px 18px',
                    cursor: 'pointer',
                    transition: 'background 0.12s ease',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderBottom: '1px solid #f1f5f9',
                    background: selected ? '#eff6ff' : '#ffffff',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 8,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: selected ? '#dbeafe' : '#f1f5f9',
                        color: selected ? '#2563eb' : '#475569',
                      }}
                    >
                      {item.type === 'action' ? item.icon || <Zap size={15} /> : item.icon}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                      <Text style={{ color: '#0f172a', fontSize: 13.5, fontWeight: 600 }} ellipsis>
                        {item.title}
                      </Text>
                      {item.subtitle && (
                        <Text style={{ color: '#64748b', fontSize: 12 }} ellipsis>
                          {item.subtitle}
                        </Text>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 12 }}>
                    {item.badge && (
                      <Tag
                        color={item.type === 'action' ? 'blue' : 'default'}
                        style={{ borderRadius: 6, fontFamily: 'var(--font-mono)', fontSize: 11, margin: 0 }}
                      >
                        {item.badge}
                      </Tag>
                    )}
                    {selected && (
                      <kbd className="px-1.5 py-0.5 text-[10px] font-mono text-blue-700 bg-blue-100 border border-blue-200 rounded">
                        ENTER
                      </kbd>
                    )}
                  </div>
                </div>
              );
            }}
          />
        )}
      </div>
    </Modal>
  );
}