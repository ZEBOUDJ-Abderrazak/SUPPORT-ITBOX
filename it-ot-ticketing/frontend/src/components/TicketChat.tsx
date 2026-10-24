import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Input, Button, Upload, Spin, Tooltip, message as antdMessage } from 'antd';
import type { UploadFile } from 'antd/es/upload/interface';
import { SendOutlined, PaperClipOutlined } from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { io, Socket } from 'socket.io-client';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';

let socket: Socket | null = null;

// --- Interfaces ---
interface Sender {
  id: number | string;
  fullName?: string;
  email: string;
  role: 'CLIENT' | 'AGENT' | 'ADMIN';
}

interface Message {
  id: number;
  body: string;
  isInternal: boolean;
  createdAt: string;
  senderId: number | string;
  sender?: Sender;
  attachments?: {
    id: number | string;
    fileName: string;
    s3Path: string;
  }[];
}

interface TicketChatProps {
  ticketId: number;
}

export default function TicketChat({ ticketId }: TicketChatProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // --- State ---
  const [text, setText] = useState<string>('');
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [isInternalNote, setIsInternalNote] = useState<boolean>(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // --- Queries & Mutations ---
  const { data: messages = [], isLoading } = useQuery<Message[]>({
    queryKey: ['messages', ticketId],
    queryFn: async () => {
      const res = await api.get(`/tickets/${ticketId}/messages`);
      return res.data;
    },
    staleTime: 1000 * 60, // 1 minute
  });

  const sendMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.append('body', text);
      formData.append('isInternal', String(isInternalNote));
      files.forEach(f => {
        if (f.originFileObj) {
          formData.append('files', f.originFileObj);
        }
      });
      return api.post(`/tickets/${ticketId}/messages`, formData);
    },
    onSuccess: () => {
      setText('');
      setFiles([]);
      setIsInternalNote(false);
      queryClient.invalidateQueries({ queryKey: ['messages', ticketId] });
    },
    onError: () => {
      antdMessage.error('Failed to send message. Please try again.');
    }
  });

  // --- Effects ---
  useEffect(() => {
    const wsUrl = import.meta.env.VITE_WS_URL || 'http://localhost:5000';
    socket = io(wsUrl);
    socket.emit('joinTicket', ticketId);
    socket.on('message:new', () => {
      queryClient.invalidateQueries({ queryKey: ['messages', ticketId] });
    });
    return () => {
      socket?.disconnect();
    };
  }, [ticketId, queryClient]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // --- Handlers ---
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && text.trim()) {
      e.preventDefault();
      sendMutation.mutate();
    }
  }, [text, sendMutation]);

  const handleSend = useCallback(() => {
    if (text.trim()) {
      sendMutation.mutate();
    }
  }, [text, sendMutation]);

  // --- Derived Data ---
  const isSupport = user?.role === 'ADMIN' || user?.role === 'AGENT';

  const cannedResponses = useMemo(() => {
    return isSupport
      ? [
          { label: '🔍 Investigate', text: 'Hello, we are looking into this OT issue immediately. Our technician will contact you shortly.' },
          { label: '📋 Request Info', text: 'Can you please provide the OT asset model number, active firmware version, and recent log files?' },
          { label: '✅ Resolved', text: 'The operational issue has been resolved successfully. Please verify and let us know if there are any further concerns.' }
        ]
      : [
          { label: '🚨 Expedite', text: 'Hello support, we are losing active production time due to this issue, please expedite. Thanks!' },
          { label: '📎 Sending Log', text: 'Attaching the operational system log files for your review.' }
        ];
  }, [isSupport]);

  // --- Render ---
  if (isLoading) {
    return (
      <div style={{ textAlign: 'center', padding: 24, flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Messages Viewport */}
      <div
        style={{
          flex: 1, 
          overflowY: 'auto', 
          padding: '20px', 
          display: 'flex',
          flexDirection: 'column', 
          gap: 16, 
          minHeight: 250, 
          maxHeight: 500,
          background: '#f8fafc', 
          borderRadius: 12, 
          border: '1px solid #e2e8f0',
        }}
      >
        {messages.length === 0 && (
          <div style={{ textAlign: 'center', color: '#94a3b8', marginTop: 40, animation: 'fadeIn 0.5s ease-out' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>💬</div>
            <p style={{ fontSize: 16, fontWeight: 500 }}>No messages yet. Start the conversation!</p>
          </div>
        )}
        
        {messages.map((msg: Message) => {
          const isMine = msg.senderId === user?.id;
          const isStaff = msg.sender?.role === 'ADMIN' || msg.sender?.role === 'AGENT';
          const isInternal = msg.isInternal;

          let bubbleStyle: React.CSSProperties = {
            padding: '12px 18px',
            borderRadius: 16,
            maxWidth: '75%',
            wordBreak: 'break-word',
            boxShadow: '0 4px 12px rgba(0,0,0,0.03)',
            position: 'relative',
            fontSize: 14,
            lineHeight: 1.6,
          };

          if (isInternal) {
            bubbleStyle = {
              ...bubbleStyle,
              background: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#92400e',
              borderBottomRightRadius: isMine ? 4 : 16,
              borderBottomLeftRadius: isMine ? 16 : 4,
            };
          } else if (isMine) {
            bubbleStyle = {
              ...bubbleStyle,
              background: isSupport ? '#e0e7ff' : '#4f46e5',
              color: isSupport ? '#312e81' : '#fff',
              borderBottomRightRadius: 4,
            };
          } else {
            bubbleStyle = {
              ...bubbleStyle,
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              color: '#1e293b',
              borderBottomLeftRadius: 4,
            };
          }

          return (
            <div
              key={msg.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: isMine ? 'flex-end' : 'flex-start',
                animation: 'slideUpFade 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              {!isMine && (
                <div style={{ fontSize: 12, color: '#64748b', marginBottom: 4, paddingLeft: 4, fontWeight: 500 }}>
                  {isStaff ? '🔧 ' : ''}{msg.sender?.fullName || msg.sender?.email}
                  {isInternal && <span style={{ color: '#d97706', fontWeight: 700, marginLeft: 8 }}>🔒 INTERNAL</span>}
                </div>
              )}
              
              {isMine && isInternal && (
                <div style={{ fontSize: 12, color: '#d97706', fontWeight: 700, marginBottom: 4, paddingRight: 4 }}>
                  🔒 INTERNAL NOTE
                </div>
              )}
              
              <div style={bubbleStyle}>
                <div>{msg.body}</div>
                {msg.attachments && msg.attachments.length > 0 && (
                  <div style={{ marginTop: 8, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, opacity: 0.8 }}>
                    <PaperClipOutlined /> <em>{msg.attachments.length} Attachment(s)</em>
                  </div>
                )}
                <div style={{
                  fontSize: 11,
                  marginTop: 6,
                  textAlign: 'right',
                  fontWeight: 500,
                  color: isInternal ? '#b45309' : (isMine && !isSupport ? 'rgba(255,255,255,0.7)' : '#94a3b8')
                }}>
                  {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Canned Responses */}
      <div style={{ margin: '12px 0', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b', marginRight: 4 }}>⚡ Macros:</span>
        {cannedResponses.map((macro, idx) => (
          <Button
            key={idx}
            size="small"
            style={{ borderRadius: 16, fontSize: 12, background: '#f1f5f9', border: '1px solid #cbd5e1', color: '#475569', fontWeight: 500 }}
            onClick={() => setText(macro.text)}
          >
            {macro.label}
          </Button>
        ))}
      </div>

      {/* Internal Note Toggle */}
      {isSupport && (
        <div style={{ marginBottom: 12, display: 'flex', gap: 12, alignItems: 'center', background: isInternalNote ? '#fffbeb' : 'transparent', padding: isInternalNote ? '8px 12px' : 0, borderRadius: 8, transition: 'all 0.3s ease' }}>
          <Button
            type={isInternalNote ? 'primary' : 'default'}
            danger={isInternalNote}
            onClick={() => setIsInternalNote(prev => !prev)}
            style={{ borderRadius: 8, fontSize: 13, fontWeight: 600 }}
            size="small"
          >
            {isInternalNote ? '🔒 Posting as Internal Note' : '🔓 Post as Public Reply'}
          </Button>
          <span style={{ fontSize: 12, color: isInternalNote ? '#b45309' : '#64748b', fontWeight: 500 }}>
            {isInternalNote ? 'Visible only to team members' : 'Visible to client'}
          </span>
        </div>
      )}

      {/* Input Area */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', background: '#fff', padding: 4, borderRadius: 12, border: '1px solid #cbd5e1', boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
        <Input.TextArea
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isInternalNote ? "Type an internal team note..." : "Type a message... (Enter to send)"}
          autoSize={{ minRows: 1, maxRows: 5 }}
          bordered={false}
          style={{ padding: '8px 12px', fontSize: 14 }}
        />
        
        <div style={{ display: 'flex', gap: 6, padding: '0 8px 8px 0' }}>
          <Upload
            beforeUpload={() => false}
            fileList={files}
            onChange={({ fileList }) => setFiles(fileList)}
            showUploadList={false}
            multiple
          >
            <Tooltip title="Attach files">
              <Button icon={<PaperClipOutlined />} type="text" style={{ borderRadius: 8, height: 36, width: 36, color: '#64748b' }} />
            </Tooltip>
          </Upload>
          <Button
            type="primary"
            icon={<SendOutlined />}
            onClick={handleSend}
            loading={sendMutation.isPending}
            disabled={!text.trim()}
            style={{
              borderRadius: 8, height: 36, width: 44,
              background: isInternalNote ? '#d97706' : 'linear-gradient(135deg, #4f46e5, #8b5cf6)',
              border: 'none',
              boxShadow: isInternalNote ? 'none' : '0 4px 12px rgba(79, 70, 229, 0.3)',
            }}
          />
        </div>
      </div>
      
      {files.length > 0 && (
        <div style={{ marginTop: 8, fontSize: 13, color: '#4f46e5', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
          <PaperClipOutlined /> {files.length} file(s) ready to attach
        </div>
      )}
    </div>
  );
}
