import {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback
} from 'react';

import {
  Modal,
  Input,
  List,
  Tag,
  Typography,
  Empty
} from 'antd';

import {
  SearchOutlined,
  ThunderboltOutlined,
  FileTextOutlined,
  PlusOutlined,
  BarChartOutlined,
  InboxOutlined
} from '@ant-design/icons';

const { Text } = Typography;

interface Ticket {
  id: string | number;
  title?: string;
  ticketKey?: string;
  otAssetTag?: string;
  status?: string;
  priority?: string;
}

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
  onOpenCreate
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const inputRef = useRef<any>(null);

  /**
   * Focus input when opened
   */
  useEffect(() => {
    if (!visible) return;

    setQuery('');
    setSelectedIndex(0);

    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 80);

    return () => clearTimeout(timer);
  }, [visible]);

  /**
   * ESC close
   */
  useEffect(() => {
    if (!visible) return;

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleEscape);

    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [visible, onClose]);

  /**
   * Normalize search
   */
  const normalizedQuery = query.trim().toLowerCase();

  /**
   * Command actions
   */
  const actions: CommandItem[] = useMemo(
    () => [
      {
        key: 'analytics',
        title: 'Operational Insights',
        subtitle: 'View analytics dashboard',
        type: 'action',
        icon: <BarChartOutlined />,
        badge: 'CTRL+1',
        handler: () => {
          onNavigate('analytics');
          onClose();
        }
      },
      {
        key: 'tickets',
        title: 'Tickets Command Queue',
        subtitle: 'Open tickets dashboard',
        type: 'action',
        icon: <InboxOutlined />,
        badge: 'CTRL+2',
        handler: () => {
          onNavigate('tickets');
          onClose();
        }
      },
      {
        key: 'create-ticket',
        title: 'Submit New Ticket',
        subtitle: 'Create incident or request',
        type: 'action',
        icon: <PlusOutlined />,
        badge: 'CTRL+N',
        handler: () => {
          onOpenCreate();
          onClose();
        }
      }
    ],
    [onNavigate, onClose, onOpenCreate]
  );

  /**
   * Filtered tickets
   */
  const filteredTickets: CommandItem[] = useMemo(() => {
    if (!normalizedQuery) return [];

    return tickets
      .filter((ticket) => {
        const title = (ticket.title || '').toLowerCase();
        const key = (ticket.ticketKey || '').toLowerCase();
        const asset = (ticket.otAssetTag || '').toLowerCase();

        return (
          title.includes(normalizedQuery) ||
          key.includes(normalizedQuery) ||
          asset.includes(normalizedQuery)
        );
      })
      .slice(0, 20)
      .map((ticket) => ({
        key: `ticket-${ticket.id}`,
        title: `${ticket.ticketKey || 'TICKET'} — ${ticket.title || 'Untitled Ticket'}`,
        subtitle: ticket.otAssetTag
          ? `Asset: ${ticket.otAssetTag}`
          : 'Ticket Result',
        type: 'ticket',
        icon: <FileTextOutlined />,
        badge: ticket.priority || ticket.status,
        handler: () => {
          onSelectTicket(ticket);
          onClose();
        }
      }));
  }, [tickets, normalizedQuery, onSelectTicket, onClose]);

  /**
   * Final items
   */
  const items = useMemo(() => {
    return [...actions, ...filteredTickets];
  }, [actions, filteredTickets]);

  /**
   * Safe keyboard navigation
   */
  const moveSelection = useCallback(
    (direction: 'up' | 'down') => {
      if (items.length === 0) return;

      setSelectedIndex((prev) => {
        if (direction === 'down') {
          return (prev + 1) % items.length;
        }

        return (prev - 1 + items.length) % items.length;
      });
    },
    [items]
  );

  /**
   * Keyboard handler
   */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        moveSelection('down');
        break;

      case 'ArrowUp':
        e.preventDefault();
        moveSelection('up');
        break;

      case 'Enter':
        e.preventDefault();

        if (!items[selectedIndex]) return;

        items[selectedIndex].handler();
        break;

      default:
        break;
    }
  };

  /**
   * Prevent invalid index
   */
  useEffect(() => {
    if (selectedIndex >= items.length) {
      setSelectedIndex(0);
    }
  }, [items.length, selectedIndex]);

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      footer={null}
      closable={false}
      centered
      width={720}
      destroyOnClose
      bodyStyle={{
        padding: 0,
        overflow: 'hidden',
        borderRadius: 18
      }}
      modalRender={(modal) => (
        <div
          style={{
            borderRadius: 18,
            overflow: 'hidden',
            backdropFilter: 'blur(18px)',
            boxShadow:
              '0 30px 60px rgba(0,0,0,0.45)'
          }}
        >
          {modal}
        </div>
      )}
    >
      {/* HEADER */}
      <div
        style={{
          background: '#020617',
          borderBottom: '1px solid #1e293b',
          padding: '18px 20px',
          display: 'flex',
          alignItems: 'center',
          gap: 14
        }}
      >
        <SearchOutlined
          style={{
            color: '#818cf8',
            fontSize: 20
          }}
        />

        <Input
          ref={inputRef}
          value={query}
          bordered={false}
          placeholder="Search commands, tickets, assets..."
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIndex(0);
          }}
          onKeyDown={handleKeyDown}
          style={{
            color: '#fff',
            fontSize: 16,
            padding: 0
          }}
        />

        <Tag
          color="purple"
          style={{
            borderRadius: 999,
            paddingInline: 10
          }}
        >
          ESC
        </Tag>
      </div>

      {/* LABEL */}
      <div
        style={{
          background: '#0f172a',
          padding: '10px 16px',
          borderBottom: '1px solid #1e293b',
          color: '#64748b',
          fontSize: 11,
          letterSpacing: 1,
          fontWeight: 700
        }}
      >
        ⚡ COMMAND CENTER
      </div>

      {/* CONTENT */}
      <div
        style={{
          background: '#020617',
          maxHeight: 420,
          overflowY: 'auto'
        }}
      >
        {items.length === 0 ? (
          <div
            style={{
              padding: 40
            }}
          >
            <Empty
              description={
                <Text style={{ color: '#94a3b8' }}>
                  No matching commands or tickets
                </Text>
              }
            />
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
                    padding: '14px 18px',
                    cursor: 'pointer',
                    transition: 'all 0.18s ease',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: selected
                      ? 'rgba(99,102,241,0.14)'
                      : 'transparent',
                    borderLeft: selected
                      ? '4px solid #818cf8'
                      : '4px solid transparent'
                  }}
                >
                  {/* LEFT */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                      flex: 1
                    }}
                  >
                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background:
                          item.type === 'action'
                            ? 'rgba(245,158,11,0.12)'
                            : 'rgba(99,102,241,0.12)',
                        color:
                          item.type === 'action'
                            ? '#f59e0b'
                            : '#818cf8',
                        fontSize: 16
                      }}
                    >
                      {item.type === 'action' ? (
                        <ThunderboltOutlined />
                      ) : (
                        item.icon
                      )}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column'
                      }}
                    >
                      <Text
                        style={{
                          color: '#f8fafc',
                          fontSize: 14,
                          fontWeight: 600
                        }}
                      >
                        {item.title}
                      </Text>

                      {item.subtitle && (
                        <Text
                          style={{
                            color: '#94a3b8',
                            fontSize: 12
                          }}
                        >
                          {item.subtitle}
                        </Text>
                      )}
                    </div>
                  </div>

                  {/* RIGHT */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10
                    }}
                  >
                    {item.badge && (
                      <Tag
                        color={
                          item.type === 'action'
                            ? 'gold'
                            : 'blue'
                        }
                        style={{
                          borderRadius: 999
                        }}
                      >
                        {item.badge}
                      </Tag>
                    )}

                    {selected && (
                      <Tag
                        color="processing"
                        style={{
                          borderRadius: 999,
                          fontSize: 10
                        }}
                      >
                        ENTER
                      </Tag>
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