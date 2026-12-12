import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Input, Button, Upload, Spin, Tooltip, message as antdMessage } from 'antd';
import type { UploadFile } from 'antd/es/upload/interface';
import { SendOutlined, PaperClipOutlined } from '@ant-design/icons';
import { Lock, Unlock, MessageSquare, Zap, Wrench } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { io, Socket } from 'socket.io-client';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';

const SUPPORT_ROLES = new Set([
  'SUPER_ADMIN',
  'ADMIN',
  'DEPT_MANAGER',
  'SUPPORT_MANAGER',
  'AGENT_L3',
  'AGENT_L2',
  'AGENT_L1',
  'FIELD_TECH',
  'AGENT',
  'NETWORK_ENG',
  'CYBER_ENG',
]);

interface Sender {
  id: number | string;
  fullName?: string;
  email: string;
  role: string;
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
    storagePath: string;
  }[];
}

interface TicketChatProps {
  ticketId: number;
}

export default function TicketChat({ ticketId }: TicketChatProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [text, setText] = useState<string>('');
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [isInternalNote, setIsInternalNote] = useState<boolean>(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: messages = [], isLoading } = useQuery<Message[]>({
    queryKey: ['messages', ticketId],
    queryFn: async () => {
      const res = await api.get(`/tickets/${ticketId}/messages`);
      return Array.isArray(res.data) ? res.data : [];
    },
    staleTime: 1000 * 60,
  });

  const sendMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.append('body', text);
      formData.append('isInternal', String(isInternalNote));
      files.forEach((f) => {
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
    onError: (err: any) => {
      antdMessage.error(err?.response?.data?.error || 'Failed to send message. Please try again.');
    },
  });

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    const wsUrl = import.meta.env.VITE_WS_URL || window.location.origin;
    const chatSocket: Socket = io(wsUrl, {
      auth: { token },
    });
    chatSocket.emit('joinTicket', ticketId);
    chatSocket.on('message:new', () => {
      queryClient.invalidateQueries({ queryKey: ['messages', ticketId] });
    });
    return () => {
      chatSocket.disconnect();
    };
  }, [ticketId, queryClient]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey && text.trim()) {
        e.preventDefault();
        sendMutation.mutate();
      }
    },
    [text, sendMutation]
  );

  const handleSend = useCallback(() => {
    if (text.trim()) {
      sendMutation.mutate();
    }
  }, [text, sendMutation]);

  const isSupport = Boolean(user?.role && SUPPORT_ROLES.has(user.role));

  const cannedResponses = useMemo(() => {
    return isSupport
      ? [
          {
            label: 'Investigate',
            text: 'Hello, we are investigating this incident now. An assigned engineer will update you shortly.',
          },
          {
            label: 'Request Logs',
            text: 'Could you please provide the affected asset tag, firmware version, and recent diagnostic logs?',
          },
          {
            label: 'Resolved',
            text: 'The operational issue has been resolved. Please verify and confirm if everything is operating normally.',
          },
        ]
      : [
          {
            label: 'Expedite Request',
            text: 'Hello support, production operations are impacted by this incident. Please prioritize if possible.',
          },
          {
            label: 'Attaching Logs',
            text: 'Attaching the diagnostic log files for your engineering review.',
          },
        ];
  }, [isSupport]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-10">
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Messages Viewport */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 min-h-[260px] max-h-[480px] bg-slate-50 rounded-xl border border-slate-200">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center text-center text-slate-400 my-auto py-10">
            <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-400 mb-3">
              <MessageSquare size={20} />
            </div>
            <p className="text-sm font-medium text-slate-600 m-0">No messages yet</p>
            <p className="text-xs text-slate-400 mt-1 mb-0">Start the conversation below.</p>
          </div>
        )}

        {messages.map((msg: Message) => {
          const isMine = String(msg.senderId) === String(user?.id);
          const isStaff = Boolean(msg.sender?.role && SUPPORT_ROLES.has(msg.sender.role));
          const isInternal = msg.isInternal;

          let bubbleClasses =
            'px-4 py-3 rounded-2xl max-w-[78%] break-words text-sm leading-relaxed border';
          if (isInternal) {
            bubbleClasses += ' bg-amber-50 border-amber-200 text-amber-900';
          } else if (isMine) {
            bubbleClasses += isSupport
              ? ' bg-blue-50 border-blue-200 text-slate-900 rounded-br-sm'
              : ' bg-blue-600 border-blue-600 text-white rounded-br-sm';
          } else {
            bubbleClasses += ' bg-white border-slate-200 text-slate-800 rounded-bl-sm';
          }

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
            >
              {!isMine && (
                <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1 px-1 font-medium">
                  {isStaff && <Wrench size={11} className="text-blue-600" />}
                  <span>{msg.sender?.fullName || msg.sender?.email || 'Participant'}</span>
                  {isInternal && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 ml-1">
                      <Lock size={10} /> INTERNAL
                    </span>
                  )}
                </div>
              )}

              {isMine && isInternal && (
                <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 mb-1 px-1">
                  <Lock size={10} /> INTERNAL NOTE
                </div>
              )}

              <div className={bubbleClasses}>
                <div className="whitespace-pre-wrap">{msg.body}</div>
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="mt-2 text-xs flex items-center gap-1.5 opacity-80">
                    <PaperClipOutlined /> <span>{msg.attachments.length} attachment(s)</span>
                  </div>
                )}
                <div
                  className={`text-[11px] mt-1.5 text-right font-medium tabular-nums ${
                    isInternal
                      ? 'text-amber-700'
                      : isMine && !isSupport
                      ? 'text-blue-100'
                      : 'text-slate-400'
                  }`}
                >
                  {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Canned Responses */}
      <div className="my-3 flex items-center gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 mr-1">
          <Zap size={12} className="text-blue-600" /> Quick Replies:
        </span>
        {cannedResponses.map((macro, idx) => (
          <Button
            key={idx}
            size="small"
            className="text-xs font-medium text-slate-700 bg-white border-slate-200 hover:border-blue-400"
            onClick={() => setText(macro.text)}
          >
            {macro.label}
          </Button>
        ))}
      </div>

      {/* Internal Note Toggle */}
      {isSupport && (
        <div
          className={`mb-3 flex items-center gap-3 rounded-lg transition-colors ${
            isInternalNote ? 'bg-amber-50 border border-amber-200 px-3 py-2' : ''
          }`}
        >
          <Button
            type={isInternalNote ? 'primary' : 'default'}
            danger={isInternalNote}
            onClick={() => setIsInternalNote((prev) => !prev)}
            icon={isInternalNote ? <Lock size={13} /> : <Unlock size={13} />}
            size="small"
            className="font-medium whitespace-nowrap"
          >
            {isInternalNote ? 'Internal Team Note' : 'Public Client Reply'}
          </Button>
          <span className={`text-xs font-medium ${isInternalNote ? 'text-amber-800' : 'text-slate-500'}`}>
            {isInternalNote ? 'Visible only to internal support staff' : 'Visible to the customer organization'}
          </span>
        </div>
      )}

      {/* Input Area */}
      <div className="flex gap-2 items-end bg-white p-1.5 rounded-xl border border-slate-200 focus-within:border-blue-500 transition-colors">
        <Input.TextArea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isInternalNote ? 'Write an internal note for support staff...' : 'Write a reply... (Press Enter to send)'}
          autoSize={{ minRows: 1, maxRows: 5 }}
          variant="borderless"
          className="text-sm text-slate-900"
        />

        <div className="flex gap-1.5 pr-1 pb-1">
          <Upload
            beforeUpload={() => false}
            fileList={files}
            onChange={({ fileList }) => setFiles(fileList)}
            showUploadList={false}
            multiple
          >
            <Tooltip title="Attach files">
              <Button icon={<PaperClipOutlined />} type="text" className="text-slate-500 hover:text-slate-800" />
            </Tooltip>
          </Upload>
          <Button
            type="primary"
            icon={<SendOutlined />}
            onClick={handleSend}
            loading={sendMutation.isPending}
            disabled={!text.trim()}
            style={{
              background: isInternalNote ? '#d97706' : '#2563eb',
              borderColor: isInternalNote ? '#d97706' : '#2563eb',
            }}
          />
        </div>
      </div>

      {files.length > 0 && (
        <div className="mt-2 text-xs text-blue-600 font-medium flex items-center gap-1.5">
          <PaperClipOutlined /> {files.length} file(s) attached
        </div>
      )}
    </div>
  );
}
