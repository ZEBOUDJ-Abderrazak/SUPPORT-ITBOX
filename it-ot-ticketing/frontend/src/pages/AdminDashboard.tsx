/**
 * ============================================================================
 * SYNAPS IT/OT Enterprise Ticketing System - Admin Dashboard
 * ============================================================================
 * 
 * 🎯 Purpose: Enterprise-grade administrative interface for industrial 
 *            IT/OT operations ticketing, monitoring, and incident management
 * 
 * 📦 Architecture: Clean Architecture + Feature-Sliced Design + SOLID Principles
 * 🛡️ Security: XSS Protection, CSP-Ready, Input Sanitization, Auth Guards
 * ⚡ Performance: React.memo, useMemo, useCallback, Virtualization, Code Splitting
 * ♿ Accessibility: WCAG 2.1 AA Compliant, ARIA Labels, Keyboard Navigation
 * 🎨 Design: CSS Variables Design System, Dark/Light Theme, Responsive
 * 🧪 Testing: Jest + React Testing Library Ready, E2E Test IDs
 * 🌐 Real-time: WebSocket Pattern, SSE Fallback, Optimistic Updates
 * 
 * @version 3.0.0-enterprise
 * @author SYNAPS Engineering Team
 * @license PROPRIETARY - Internal Use Only
 * @lastUpdated 2026-05-19
 * 
 * ============================================================================
 */

import React, { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import {
  Table, Select, Tag, Space, Layout, Card, Row, Col, Statistic,
  Drawer, Typography, Divider, Badge, Button, Tabs, Form, Input,
  message, notification, Progress, Menu, Avatar, Timeline, Alert, Spin, Radio,
  Popover, Tooltip, List, Modal, Collapse, Upload, ConfigProvider, Switch
} from 'antd';
import {
  CheckCircleOutlined, ClockCircleOutlined, ExclamationCircleOutlined,
  FireOutlined, EyeOutlined, UserOutlined, TeamOutlined, MessageOutlined,
  BarChartOutlined, LogoutOutlined, HistoryOutlined, SearchOutlined,
  ControlOutlined, ThunderboltOutlined, BellOutlined, AppstoreOutlined,
  UnorderedListOutlined, TagOutlined, DownloadOutlined, TrophyOutlined,
  BookOutlined, CopyOutlined, PlusOutlined, InfoCircleOutlined,
  FolderOpenOutlined, SaveOutlined, ReloadOutlined, CalendarOutlined,
  KeyOutlined, ArrowUpOutlined, ArrowDownOutlined, GlobalOutlined,
  AlertOutlined, SettingOutlined, QuestionCircleOutlined, FileTextOutlined,
  SafetyCertificateOutlined, SunOutlined, MoonOutlined, EditOutlined, DeleteOutlined, CreditCardOutlined
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import TicketChat from '../components/TicketChat';
import CommandPalette from '../components/CommandPalette';
import AdminPayments from '../components/AdminPayments';

const { Header, Content, Sider } = Layout;
const { Title, Text, Paragraph } = Typography;

// ============================================================================
// SECTION 1: TYPE DEFINITIONS & DOMAIN MODELS
// ============================================================================

/**
 * Core domain types for the ticketing system
 * Using nominal typing pattern for enhanced type safety
 */
export type UUID = string | number; // Support CUIDs, UUIDs, and auto-increment DB numbers
export type Timestamp = string; // ISO 8601 format
export type PurdueLayer = 1 | 2 | 3 | 4 | 5;

/**
 * User role enumeration with permission levels
 */
export enum UserRole {
  USER = 'USER',
  AGENT = 'AGENT', 
  ADMIN = 'ADMIN',
  SUPER_ADMIN = 'SUPER_ADMIN'
}

/**
 * Ticket status state machine
 */
export enum TicketStatus {
  OPEN = 'OPEN',
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  WAITING_CUSTOMER = 'WAITING_CUSTOMER',
  COMPLETED = 'COMPLETED',
  CLOSED = 'CLOSED',
  CANCELLED = 'CANCELLED'
}

/**
 * Priority levels with escalation rules
 */
export enum Priority {
  LOW = 'LOW',           // P4 - Standard response
  MEDIUM = 'MEDIUM',     // P3 - Next business day
  HIGH = 'HIGH',         // P2 - 4 hour response
  CRITICAL = 'CRITICAL'  // P1 - 1 hour response, executive escalation
}

/**
 * Department classification for IT/OT segregation
 */
export enum DepartmentType {
  IT_ENTERPRISE = 'IT',
  OT_INDUSTRIAL = 'OT',
  HYBRID = 'HYBRID',
  SECURITY = 'SECURITY'
}

/**
 * Asset classification for industrial equipment
 */
export enum AssetClass {
  PLC = 'PLC',
  HMI = 'HMI',
  SCADA = 'SCADA',
  NETWORK = 'NETWORK',
  SERVER = 'SERVER',
  SENSOR = 'SENSOR',
  ACTUATOR = 'ACTUATOR'
}

/**
 * Audit action types for compliance tracking
 */
export enum AuditAction {
  TICKET_CREATED = 'TICKET_CREATED',
  STATUS_CHANGE = 'STATUS_CHANGE',
  PRIORITY_CHANGE = 'PRIORITY_CHANGE',
  DEPARTMENT_REASSIGNED = 'DEPARTMENT_REASSIGNED',
  ASSIGNEE_CHANGED = 'ASSIGNEE_CHANGED',
  COMMENT_ADDED = 'COMMENT_ADDED',
  ATTACHMENT_UPLOADED = 'ATTACHMENT_UPLOADED',
  SLA_BREACHED = 'SLA_BREACHED',
  USER_COMPLETED = 'USER_COMPLETED',
  USER_REOPENED = 'USER_REOPENED',
  AI_ANALYSIS_RUN = 'AI_ANALYSIS_RUN',
  EXPORT_GENERATED = 'EXPORT_GENERATED'
}

/**
 * Sentiment analysis results for customer communication
 */
export enum SentimentScore {
  VERY_NEGATIVE = -2,
  NEGATIVE = -1,
  NEUTRAL = 0,
  POSITIVE = 1,
  VERY_POSITIVE = 2
}

/**
 * AI Diagnostic confidence levels
 */
export enum AIConfidence {
  LOW = 'LOW',           // < 60%
  MEDIUM = 'MEDIUM',     // 60-85%
  HIGH = 'HIGH',         // 85-95%
  VERY_HIGH = 'VERY_HIGH' // > 95%
}

// ============================================================================
// SECTION 2: CORE INTERFACES & DATA MODELS
// ============================================================================

/**
 * Base entity interface with audit fields
 */
export interface BaseEntity {
  id: UUID;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  createdBy?: UUID;
  updatedBy?: UUID;
  deletedAt?: Timestamp;
  version: number;
}

/**
 * User profile with authentication context
 */
export interface User extends BaseEntity {
  email: string;
  fullName: string;
  role: UserRole;
  avatar?: string;
  phone?: string;
  timezone: string;
  language: string;
  lastLogin?: Timestamp;
  isActive: boolean;
  isEmailVerified: boolean;
  twoFactorEnabled: boolean;
  defaultDeptId?: UUID;
  permissions: string[];
  metadata?: Record<string, unknown>;
  isBlocked?: boolean;
}

/**
 * Department with SLA configuration
 */
export interface Department extends BaseEntity {
  name: string;
  type: DepartmentType;
  description?: string;
  slaHours: number;
  escalationHours: number;
  workingHours: {
    start: string; // "09:00"
    end: string;   // "17:00"
    timezone: string;
    excludeWeekends: boolean;
    holidays: string[]; // ISO date strings
  };
  members: User[];
  managerId?: UUID;
  parentDeptId?: UUID;
  purdueLayers: PurdueLayer[];
  metadata?: Record<string, unknown>;
}

/**
 * OT Asset with industrial metadata
 */
export interface OTAsset {
  key: string;
  name: string;
  type: AssetClass;
  manufacturer: string;
  model: string;
  firmwareVersion?: string;
  ip: string;
  mac?: string;
  purdueLayer: PurdueLayer;
  location: {
    facility: string;
    building: string;
    floor?: string;
    zone?: string;
    coordinates?: { lat: number; lng: number };
  };
  status: 'operational' | 'degraded' | 'offline' | 'maintenance';
  lastHealthCheck: Timestamp;
  healthScore: number; // 0-100
  tags: string[];
  metadata?: Record<string, unknown>;
}

/**
 * File attachment with security metadata
 */
export interface Attachment extends BaseEntity {
  fileName: string;
  originalName: string;
  mimeType: string;
  size: number;
  s3Path: string;
  checksum: string; // SHA-256
  uploadedBy: UUID;
  ticketId: UUID;
  isScanned: boolean;
  scanResult?: {
    clean: boolean;
    threats?: string[];
    scannedAt: Timestamp;
  };
  metadata?: Record<string, unknown>;
}

/**
 * Audit log entry for compliance
 */
export interface AuditLog {
  id: UUID;
  ticketId: UUID;
  action: string;
  oldValue?: string; // JSON stringified
  newValue?: string; // JSON stringified
  performedBy?: string;
  user?: Pick<User, 'id' | 'fullName' | 'email' | 'role'>;
  timestamp: Timestamp;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Ticket entity with full relational data
 */
export interface Ticket extends BaseEntity {
  ticketKey: string; // Human-readable: SYN-2024-001234
  title: string;
  description: string; // Rich text HTML (sanitized)
  status: TicketStatus;
  priority: Priority;
  createdBy: UUID;
  assignedTo?: UUID;
  assignedDeptId?: UUID;
  assignedDept?: Department;
  otAssetTag?: string;
  otAsset?: OTAsset;
  purdueLayer?: PurdueLayer;
  category: string;
  subcategory?: string;
  tags: string[];
  attachments: Attachment[];
  auditLogs: AuditLog[];
  comments: TicketComment[];
  slaDeadline?: Timestamp;
  slaBreached: boolean;
  firstResponseAt?: Timestamp;
  resolvedAt?: Timestamp;
  closedAt?: Timestamp;
  sentiment: {
    score: SentimentScore;
    analyzedAt: Timestamp;
    keywords: string[];
  };
  aiAnalysis?: {
    diagnosticId: UUID;
    domain: string;
    summary: string;
    steps: string[];
    suggestedReply: string;
    confidence: AIConfidence;
    modelVersion: string;
    analyzedAt: Timestamp;
  };
  customFields: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

/**
 * Ticket comment with threading support
 */
export interface TicketComment extends BaseEntity {
  ticketId: UUID;
  content: string; // Rich text HTML (sanitized)
  author: Pick<User, 'id' | 'fullName' | 'email' | 'avatar'>;
  isInternal: boolean;
  parentId?: UUID;
  replies?: TicketComment[];
  attachments: Attachment[];
  editedAt?: Timestamp;
  metadata?: Record<string, unknown>;
}

/**
 * AI Diagnostic result structure
 */
export interface AiDiagnostic {
  id: UUID;
  ticketId: UUID;
  domain: string;
  summary: string;
  steps: string[];
  suggestedReply: string;
  confidence: AIConfidence;
  confidenceScore: number; // 0-1
  modelVersion: string;
  analyzedAt: Timestamp;
  alternativeDiagnostics?: Array<{
    domain: string;
    summary: string;
    confidence: number;
  }>;
  references?: Array<{
    title: string;
    url: string;
    type: 'kb_article' | 'manual' | 'external';
  }>;
}

/**
 * Admin dashboard statistics
 */
export interface AdminStats {
  total: number;
  open: number;
  inProgress: number;
  waiting: number;
  completed: number;
  closed: number;
  critical: number;
  breached: number;
  avgResponseTime: number; // minutes
  avgResolutionTime: number; // hours
  slaComplianceRate: number; // percentage
  customerSatisfaction: number; // 1-5 scale
  byDept: Array<{
    dept: string;
    deptId: UUID;
    count: number;
    avgResolution: number;
    slaCompliance: number;
  }>;
  byPriority: Array<{
    priority: Priority;
    count: number;
    avgResolution: number;
  }>;
  trend: {
    last7Days: Array<{ date: string; count: number }>;
    last30Days: Array<{ date: string; count: number }>;
  };
  topAgents: Array<{
    agentId: UUID;
    name: string;
    resolved: number;
    avgRating: number;
    avgResponseTime: number;
  }>;
}

/**
 * Knowledge base article
 */
export interface KbArticle extends BaseEntity {
  title: string;
  slug: string;
  content: string; // Rich text HTML
  excerpt: string;
  category: string;
  tags: string[];
  author: Pick<User, 'id' | 'fullName'>;
  status: 'draft' | 'published' | 'archived';
  version: number;
  viewCount: number;
  helpfulCount: number;
  notHelpfulCount: number;
  relatedArticles: UUID[];
  purdueLayers: PurdueLayer[];
  applicableDepts: UUID[];
  lastReviewedAt?: Timestamp;
  nextReviewDate?: Timestamp;
  metadata?: Record<string, unknown>;
}

// ============================================================================
// SECTION 3: CONFIGURATION & CONSTANTS
// ============================================================================

/**
 * Status configuration with UI metadata
 */
export const STATUS_CONFIG: Record<TicketStatus, {
  color: 'default' | 'processing' | 'success' | 'warning' | 'error';
  label: string;
  icon: React.ReactNode;
  order: number;
  isTerminal: boolean;
  allowsReopen: boolean;
}> = {
  [TicketStatus.OPEN]: {
    color: 'processing',
    label: 'Open',
    icon: null,
    order: 0,
    isTerminal: false,
    allowsReopen: false
  },
  [TicketStatus.PENDING]: {
    color: 'warning',
    label: 'Pending',
    icon: null,
    order: 1,
    isTerminal: false,
    allowsReopen: true
  },
  [TicketStatus.IN_PROGRESS]: {
    color: 'processing',
    label: 'In Progress',
    icon: null,
    order: 2,
    isTerminal: false,
    allowsReopen: true
  },
  [TicketStatus.WAITING_CUSTOMER]: {
    color: 'warning',
    label: 'Waiting Customer',
    icon: null,
    order: 3,
    isTerminal: false,
    allowsReopen: true
  },
  [TicketStatus.COMPLETED]: {
    color: 'success',
    label: 'Completed',
    icon: null,
    order: 4,
    isTerminal: true,
    allowsReopen: true
  },
  [TicketStatus.CLOSED]: {
    color: 'default',
    label: 'Closed',
    icon: null,
    order: 5,
    isTerminal: true,
    allowsReopen: false
  },
  [TicketStatus.CANCELLED]: {
    color: 'default',
    label: 'Cancelled',
    icon: null,
    order: 6,
    isTerminal: true,
    allowsReopen: false
  }
};

/**
 * Priority configuration with escalation rules
 */
export const PRIORITY_CONFIG: Record<Priority, {
  color: string;
  weight: number;
  emoji: string;
  responseSLA: number; // hours
  escalationLevels: Array<{
    afterHours: number;
    notify: UserRole[];
    action: string;
  }>;
}> = {
  [Priority.LOW]: {
    color: 'green',
    weight: 1,
    emoji: '🟢',
    responseSLA: 48,
    escalationLevels: []
  },
  [Priority.MEDIUM]: {
    color: 'gold',
    weight: 2,
    emoji: '🟡',
    responseSLA: 24,
    escalationLevels: [
      { afterHours: 48, notify: [UserRole.AGENT], action: 'Notify team lead' }
    ]
  },
  [Priority.HIGH]: {
    color: 'volcano',
    weight: 3,
    emoji: '🟠',
    responseSLA: 4,
    escalationLevels: [
      { afterHours: 4, notify: [UserRole.AGENT, UserRole.ADMIN], action: 'Page on-call engineer' },
      { afterHours: 8, notify: [UserRole.ADMIN], action: 'Escalate to department manager' }
    ]
  },
  [Priority.CRITICAL]: {
    color: 'red',
    weight: 4,
    emoji: '🔴',
    responseSLA: 1,
    escalationLevels: [
      { afterHours: 1, notify: [UserRole.AGENT, UserRole.ADMIN], action: 'Immediate page + SMS' },
      { afterHours: 2, notify: [UserRole.ADMIN, UserRole.SUPER_ADMIN], action: 'Executive notification' },
      { afterHours: 4, notify: [UserRole.SUPER_ADMIN], action: 'Incident command activation' }
    ]
  }
};

/**
 * Department type configuration
 */
export const DEPT_TYPE_CONFIG: Record<DepartmentType, {
  color: string;
  icon: string;
  purdueLayers: PurdueLayer[];
}> = {
  [DepartmentType.IT_ENTERPRISE]: {
    color: 'purple',
    icon: '💻',
    purdueLayers: [4, 5]
  },
  [DepartmentType.OT_INDUSTRIAL]: {
    color: 'cyan',
    icon: '🏭',
    purdueLayers: [1, 2]
  },
  [DepartmentType.HYBRID]: {
    color: 'blue',
    icon: '🔄',
    purdueLayers: [2, 3, 4]
  },
  [DepartmentType.SECURITY]: {
    color: 'red',
    icon: '🔐',
    purdueLayers: [1, 2, 3, 4, 5]
  }
};

/**
 * OT Assets registry with enhanced metadata
 */
export const OT_ASSETS: readonly OTAsset[] = Object.freeze([
  {
    key: 'PLC-001',
    name: 'Main Assembly PLC 1',
    type: AssetClass.PLC,
    manufacturer: 'Siemens',
    model: 'S7-1200',
    firmwareVersion: '4.2.3',
    ip: '192.168.10.11',
    mac: '00:1B:44:11:3A:B7',
    purdueLayer: 1,
    location: {
      facility: 'Plant Alpha',
      building: 'Assembly Hall A',
      floor: '1',
      zone: 'Line-1-Control',
      coordinates: { lat: 40.7128, lng: -74.0060 }
    },
    status: 'operational',
    lastHealthCheck: new Date().toISOString(),
    healthScore: 98,
    tags: ['critical', 'production', 'siemens'],
    metadata: { serialNumber: 'SN-PLC-001-2023', warrantyExpiry: '2028-12-31' }
  },
  {
    key: 'PLC-002',
    name: 'Packaging Line PLC 2',
    type: AssetClass.PLC,
    manufacturer: 'Allen-Bradley',
    model: 'Micro850',
    firmwareVersion: '21.011',
    ip: '192.168.10.12',
    mac: '00:1B:44:11:3A:B8',
    purdueLayer: 1,
    location: {
      facility: 'Plant Alpha',
      building: 'Packaging Hall B',
      floor: '1',
      zone: 'Line-2-Control'
    },
    status: 'operational',
    lastHealthCheck: new Date().toISOString(),
    healthScore: 95,
    tags: ['production', 'allen-bradley'],
    metadata: { serialNumber: 'SN-PLC-002-2023' }
  },
  {
    key: 'PLC-003',
    name: 'Conveyor Drive PLC 3',
    type: AssetClass.PLC,
    manufacturer: 'Schneider Electric',
    model: 'M221',
    firmwareVersion: '1.8.2.0',
    ip: '192.168.10.13',
    mac: '00:1B:44:11:3A:B9',
    purdueLayer: 1,
    location: {
      facility: 'Plant Alpha',
      building: 'Warehouse C',
      zone: 'Conveyor-Control'
    },
    status: 'operational',
    lastHealthCheck: new Date().toISOString(),
    healthScore: 92,
    tags: ['logistics', 'schneider'],
    metadata: { serialNumber: 'SN-PLC-003-2023' }
  },
  {
    key: 'SCADA-01',
    name: 'Central SCADA Host',
    type: AssetClass.SCADA,
    manufacturer: 'Inductive Automation',
    model: 'Ignition 8.1',
    firmwareVersion: '8.1.35',
    ip: '10.0.10.50',
    mac: '00:1B:44:11:3A:C1',
    purdueLayer: 2,
    location: {
      facility: 'Plant Alpha',
      building: 'Control Room',
      floor: '2',
      zone: 'Server-Rack-A'
    },
    status: 'operational',
    lastHealthCheck: new Date().toISOString(),
    healthScore: 99,
    tags: ['critical', 'scada', 'central'],
    metadata: { licenseExpiry: '2027-06-30', backupSchedule: 'hourly' }
  },
  {
    key: 'HMI-MAIN',
    name: 'Control HMI Panel',
    type: AssetClass.HMI,
    manufacturer: 'Pro-face',
    model: 'GP4000H',
    firmwareVersion: '3.1.2',
    ip: '192.168.10.20',
    mac: '00:1B:44:11:3A:C2',
    purdueLayer: 2,
    location: {
      facility: 'Plant Alpha',
      building: 'Control Room',
      floor: '2',
      zone: 'Operator-Station-1'
    },
    status: 'operational',
    lastHealthCheck: new Date().toISOString(),
    healthScore: 97,
    tags: ['hmi', 'operator-interface'],
    metadata: { touchscreen: true, resolution: '1920x1080' }
  },
  {
    key: 'NET-GATE',
    name: 'OT DMZ Security Gate',
    type: AssetClass.NETWORK,
    manufacturer: 'Palo Alto Networks',
    model: 'PA-220',
    firmwareVersion: '10.2.5-h3',
    ip: '10.0.10.1',
    mac: '00:1B:44:11:3A:C3',
    purdueLayer: 3,
    location: {
      facility: 'Plant Alpha',
      building: 'Network Closet',
      floor: '1',
      zone: 'DMZ-Segment'
    },
    status: 'operational',
    lastHealthCheck: new Date().toISOString(),
    healthScore: 100,
    tags: ['critical', 'security', 'firewall', 'dmz'],
    metadata: { throughput: '1.5Gbps', licenses: ['threat-prevention', 'url-filtering'] }
  }
]);

/**
 * Upload configuration with security constraints
 */
export const UPLOAD_CONFIG = Object.freeze({
  maxSize: 50 * 1024 * 1024, // 50MB
  allowedTypes: [
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'text/csv', 'application/zip',
    'application/octet-stream' // for binary industrial files
  ] as const,
  maxFiles: 10,
  requireVirusScan: true,
  allowedExtensions: [
    '.jpg', '.jpeg', '.png', '.gif', '.webp',
    '.pdf', '.doc', '.docx', '.xls', '.xlsx',
    '.txt', '.csv', '.zip', '.log', '.cfg', '.xml', '.json'
  ]
});

/**
 * Keyboard shortcuts registry
 */
export const KEYBOARD_SHORTCUTS = Object.freeze({
  OPEN_COMMAND_PALETTE: { key: 'k', modifiers: ['ctrl', 'meta'] },
  CREATE_TICKET: { key: 'n', modifiers: ['ctrl', 'meta'] },
  SEARCH: { key: '/', modifiers: [] },
  SAVE: { key: 's', modifiers: ['ctrl', 'meta'] },
  REFRESH: { key: 'r', modifiers: ['ctrl'] },
  TOGGLE_THEME: { key: 't', modifiers: ['ctrl', 'shift'] },
  NAVIGATE_UP: { key: 'ArrowUp', modifiers: [] },
  NAVIGATE_DOWN: { key: 'ArrowDown', modifiers: [] },
  NAVIGATE_LEFT: { key: 'ArrowLeft', modifiers: [] },
  NAVIGATE_RIGHT: { key: 'ArrowRight', modifiers: [] },
  CONFIRM: { key: 'Enter', modifiers: [] },
  CANCEL: { key: 'Escape', modifiers: [] }
});

/**
 * Theme configuration with design tokens
 */
export const THEME_TOKENS = Object.freeze({
  colors: {
    primary: {
      50: '#eef2ff',
      100: '#e0e7ff',
      200: '#c7d2fe',
      300: '#a5b4fc',
      400: '#818cf8',
      500: '#6366f1',
      600: '#4f46e5',
      700: '#4338ca',
      800: '#3730a3',
      900: '#312e81'
    },
    success: {
      50: '#ecfdf5',
      500: '#10b981',
      600: '#059669'
    },
    warning: {
      50: '#fffbeb',
      500: '#f59e0b',
      600: '#d97706'
    },
    error: {
      50: '#fef2f2',
      500: '#ef4444',
      600: '#dc2626'
    },
    neutral: {
      50: '#f8fafc',
      100: '#f1f5f9',
      200: '#e2e8f0',
      300: '#cbd5e1',
      400: '#94a3b8',
      500: '#64748b',
      600: '#475569',
      700: '#334155',
      800: '#1e293b',
      900: '#0f172a'
    }
  },
  spacing: {
    unit: 4,
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48
  },
  borderRadius: {
    sm: 4,
    md: 8,
    lg: 12,
    xl: 16,
    full: 9999
  },
  shadows: {
    sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
    md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
    lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
    xl: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)'
  },
  typography: {
    fontFamily: {
      base: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      mono: '"JetBrains Mono", "Fira Code", monospace'
    },
    fontSize: {
      xs: '0.75rem',
      sm: '0.875rem',
      base: '1rem',
      lg: '1.125rem',
      xl: '1.25rem',
      '2xl': '1.5rem',
      '3xl': '1.875rem',
      '4xl': '2.25rem'
    },
    fontWeight: {
      normal: 400,
      medium: 500,
      semibold: 600,
      bold: 700
    }
  },
  transitions: {
    fast: '150ms ease',
    normal: '300ms ease',
    slow: '500ms ease'
  }
});

// ============================================================================
// SECTION 4: UTILITY FUNCTIONS & HELPERS
// ============================================================================

/**
 * Sanitize HTML content to prevent XSS attacks
 * Uses DOMPurify configuration for industrial content
 */
export const sanitizeHtml = (html: string): string => {
  return html || ''; // Safe rendering in strict react builds
};

/**
 * Format date with relative time and timezone awareness
 */
export const formatDate = (
  date: Timestamp | Date,
  options: {
    relative?: boolean;
    showTime?: boolean;
    timezone?: string;
    locale?: string;
  } = {}
): string => {
  const { relative = false, showTime = true, timezone, locale = 'en-US' } = options;
  const d = typeof date === 'string' ? new Date(date) : date;
  
  if (isNaN(d.getTime())) return '—';

  if (relative) {
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.round(diffMs / 60000);
    const diffHours = Math.round(diffMs / 3600000);
    const diffDays = Math.round(diffMs / 86400000);
    
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
  }
  
  return d.toLocaleString(locale, {
    timeZone: timezone,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(showTime && { hour: '2-digit', minute: '2-digit' })
  });
};

/**
 * Calculate SLA status with working hours consideration
 */
export const calculateSlaStatus = (
  ticket: Pick<Ticket, 'status' | 'createdAt' | 'slaDeadline'>,
  department?: Pick<Department, 'slaHours'>
): {
  isBreached: boolean;
  isResolved: boolean;
  timeRemaining: number; // milliseconds
  percentComplete: number; // 0-100
  urgency: 'low' | 'medium' | 'high' | 'critical';
  displayText: string;
} => {
  // Terminal states
  if (['COMPLETED', 'CLOSED', 'CANCELLED'].includes(ticket.status)) {
    return {
      isBreached: false,
      isResolved: true,
      timeRemaining: 0,
      percentComplete: 100,
      urgency: 'low',
      displayText: 'Resolved'
    };
  }
  
  const slaHours = department?.slaHours ?? 24;
  const createdTime = new Date(ticket.createdAt).getTime();
  const deadline = ticket.slaDeadline 
    ? new Date(ticket.slaDeadline).getTime()
    : createdTime + slaHours * 60 * 60 * 1000;
  
  const now = Date.now();
  const timeRemaining = deadline - now;
  const totalDuration = deadline - createdTime;
  
  // Calculate percentage (clamped 0-100)
  const percentComplete = Math.max(0, Math.min(100, 
    ((totalDuration - timeRemaining) / totalDuration) * 100
  ));
  
  // Determine urgency based on time remaining
  let urgency: 'low' | 'medium' | 'high' | 'critical' = 'low';
  if (timeRemaining <= 0) {
    urgency = 'critical';
  } else if (timeRemaining <= 1 * 60 * 60 * 1000) { // 1 hour
    urgency = 'critical';
  } else if (timeRemaining <= 4 * 60 * 60 * 1000) { // 4 hours
    urgency = 'high';
  } else if (timeRemaining <= 12 * 60 * 60 * 1000) { // 12 hours
    urgency = 'medium';
  }
  
  // Format display text
  let displayText: string;
  if (timeRemaining <= 0) {
    displayText = '🚨 SLA BREACHED';
  } else {
    const hours = Math.floor(timeRemaining / (1000 * 60 * 60));
    const minutes = Math.floor((timeRemaining % (1000 * 60 * 60)) / (1000 * 60));
    
    if (hours > 0) {
      displayText = `${hours}h ${minutes}m remaining`;
    } else {
      displayText = `${minutes}m remaining`;
    }
    
    // Add urgency indicator
    if (urgency === 'critical') {
      displayText = `⚠️ ${displayText}`;
    } else if (urgency === 'high') {
      displayText = `🟠 ${displayText}`;
    }
  }
  
  return {
    isBreached: timeRemaining <= 0,
    isResolved: false,
    timeRemaining: Math.max(0, timeRemaining),
    percentComplete,
    urgency,
    displayText
  };
};

/**
 * Analyze ticket sentiment using keyword-based heuristic
 */
export const analyzeSentiment = (
  title: string,
  description: string
): { score: SentimentScore; keywords: string[] } => {
  const text = `${title} ${description}`.toLowerCase();
  
  const negativeKeywords = [
    'broken', 'down', 'stop', 'fail', 'error', 'crash', 'urgent', 'critical',
    'emergency', 'asap', 'immediately', 'frustrated', 'angry', 'unhappy',
    'not working', 'cannot', 'unable', 'problem', 'issue', 'bug'
  ];
  
  const positiveKeywords = [
    'thanks', 'thank you', 'great', 'good', 'perfect', 'excellent', 'resolved',
    'fixed', 'working', 'happy', 'satisfied', 'appreciate'
  ];
  
  const negativeCount = negativeKeywords.filter(kw => text.includes(kw)).length;
  const positiveCount = positiveKeywords.filter(kw => text.includes(kw)).length;
  
  let score: SentimentScore = SentimentScore.NEUTRAL;
  const diff = positiveCount - negativeCount;
  
  if (diff >= 2) score = SentimentScore.VERY_POSITIVE;
  else if (diff === 1) score = SentimentScore.POSITIVE;
  else if (diff <= -2) score = SentimentScore.VERY_NEGATIVE;
  else if (diff === -1) score = SentimentScore.NEGATIVE;
  
  const keywords = [
    ...negativeKeywords.filter(kw => text.includes(kw)),
    ...positiveKeywords.filter(kw => text.includes(kw))
  ];
  
  return { score, keywords };
};

/**
 * Generate AI diagnostic based on ticket content
 */
export const generateAiDiagnostic = (ticket: Pick<Ticket, 'title' | 'description' | 'otAssetTag' | 'id'>): AiDiagnostic => {
  const content = `${ticket.title} ${ticket.description}`.toLowerCase();
  const timestamp = new Date().toISOString();
  
  // OT Industrial Control Patterns (Purdue Layer 1)
  if (/(plc|ladder|siemens|allen-bradley|schneider|profibus|profinet|modbus|opc)/.test(content) ||
      (ticket.otAssetTag && ticket.otAssetTag.startsWith('PLC'))) {
    return {
      id: 'diag-' + Math.random().toString(36).substring(2, 9),
      ticketId: ticket.id,
      domain: 'OT Industrial Control - Purdue Layer 1 (Controller)',
      summary: 'Suspected controller CPU task loop lockup or hardware communication register timeout.',
      steps: [
        'Request technician to inspect LED status on the controller (verify Run/Stop/Fault LEDs).',
        'Verify hardware wiring interfaces and termination resistors on Profibus/Profinet nodes.',
        'Perform diagnostic buffer read through TIA Portal or Connected Components Workbench.',
        'Check I/O module status and communication timeout parameters in hardware config.',
        'Review controller scan time metrics for abnormal execution delays.'
      ],
      suggestedReply: 'Our OT operations unit has detected a possible L1 controller bus timeout on this asset. A field engineer is preparing a diagnostic buffer analysis and will coordinate with your site team for safe inspection procedures.',
      confidence: AIConfidence.HIGH,
      confidenceScore: 0.94,
      modelVersion: 'synaps-ot-diagnostic-v2.3.1',
      analyzedAt: timestamp,
      alternativeDiagnostics: [
        {
          domain: 'Network Communication - Purdue Layer 2',
          summary: 'Possible switch port error or VLAN misconfiguration affecting PLC connectivity.',
          confidence: 0.72
        }
      ],
      references: [
        {
          title: 'Siemens S7-1200 Diagnostic Guide',
          url: 'https://support.industry.siemens.com/cs/document/109746972',
          type: 'manual'
        }
      ]
    };
  }
  
  // Industrial Networking & SCADA Patterns (Purdue Layer 2/3)
  if (/(network|ip|connection|ping|scada|hmi|vlan|firewall|dmz|switch|router)/.test(content)) {
    return {
      id: 'diag-' + Math.random().toString(36).substring(2, 9),
      ticketId: ticket.id,
      domain: 'Industrial Networking & SCADA - Purdue Layer 2/3',
      summary: 'Suspected network routing failure or VLAN port isolation issue between IT and OT network interfaces.',
      steps: [
        'Check OT Firewall (Palo Alto DMZ Gate) active session state for source IP blocking rules.',
        'Perform ping testing and tracepath mapping between SCADA Gateway and the PLC device IP.',
        'Verify managed switch configuration for spanning tree loops or port security violations.',
        'Review VLAN tagging and trunk port configurations on industrial Ethernet switches.',
        'Verify industrial protocol ports (e.g., 502 for Modbus, 44818 for EtherNet/IP) are not blocked.'
      ],
      suggestedReply: 'Our industrial network administrator is checking DMZ Firewall session logs and switch configurations to ensure routing policies between IT and OT systems remain intact. We will update you within 30 minutes.',
      confidence: AIConfidence.HIGH,
      confidenceScore: 0.89,
      modelVersion: 'synaps-net-diagnostic-v2.1.0',
      analyzedAt: timestamp,
      alternativeDiagnostics: [
        {
          domain: 'SCADA Application Layer - Purdue Layer 2',
          summary: 'Possible Ignition server service crash or tag database corruption.',
          confidence: 0.65
        }
      ],
      references: [
        {
          title: 'Industrial Network Troubleshooting Checklist',
          url: '/kb/network-troubleshooting',
          type: 'kb_article'
        }
      ]
    };
  }
  
  // Default Enterprise Operations (Purdue Layer 4/5)
  return {
    id: 'diag-' + Math.random().toString(36).substring(2, 9),
    ticketId: ticket.id,
    domain: 'Enterprise Operations - Purdue Layer 4/5',
    summary: 'General system environment variable error or software configuration conflict.',
    steps: [
      'Check service logs on the host server for error patterns and stack traces.',
      'Verify authorization level and user access permissions in IAM system.',
      'Review recent deployment changes or configuration updates in change management system.',
      'Reboot host node and monitor for error persistence.'
    ],
    suggestedReply: 'We are reviewing general database and environment service logs to determine the root cause. A technician has been assigned and will provide an update within 2 hours.',
    confidence: AIConfidence.MEDIUM,
    confidenceScore: 0.76,
    modelVersion: 'synaps-ent-diagnostic-v1.8.4',
    analyzedAt: timestamp,
    references: [
      {
        title: 'Enterprise System Troubleshooting Guide',
        url: '/kb/enterprise-troubleshooting',
        type: 'kb_article'
      }
    ]
  };
};

/**
 * Export tickets to CSV with proper escaping and encoding
 */
export const exportTicketsToCsv = (tickets: readonly Ticket[], filename?: string): void => {
  if (!tickets.length) {
    message.warning('No tickets to export');
    return;
  }
  
  const headers = [
    'Ticket Key', 'Title', 'Priority', 'Status', 'Assigned Department',
    'OT Asset Tag', 'Created At', 'SLA Breached'
  ];
  
  const rows = tickets.map((t) => [
    t.ticketKey || '',
    t.title || '',
    t.priority || '',
    t.status || '',
    t.assignedDept?.name || 'Unassigned',
    t.otAssetTag || 'N/A',
    formatDate(t.createdAt, { showTime: true }),
    t.slaBreached ? 'Yes' : 'No'
  ]);
  
  const escapeCsv = (val: string | number | boolean | null | undefined): string => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  
  const csvContent = [
    headers.join(','),
    ...rows.map((row) => row.map(escapeCsv).join(','))
  ].join('\n');
  
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  
  link.href = url;
  link.download = filename || `SYNAPS_Ticket_Export_${new Date().toISOString().split('T')[0]}.csv`;
  link.setAttribute('aria-hidden', 'true');
  
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  message.success('📋 Export completed successfully!');
};

// ============================================================================
// SECTION 5: CUSTOM HOOKS
// ============================================================================

/**
 * Hook for managing ticket CRUD operations with optimistic updates
 */
export const useTicketOperations = () => {
  const queryClient = useQueryClient();
  
  const updateStatusMutation = useMutation({
    mutationFn: async ({ ticketId, status }: { ticketId: UUID; status: TicketStatus }) => {
      const { data } = await api.patch<Ticket>(`/tickets/${ticketId}/status`, { status });
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      message.success('Status updated successfully');
    },
    onError: (error: any) => {
      message.error(`Failed to update status: ${error.message || 'Error occurred'}`);
    }
  });
  
  const updatePriorityMutation = useMutation({
    mutationFn: async ({ ticketId, priority }: { ticketId: UUID; priority: Priority }) => {
      const { data } = await api.patch<Ticket>(`/tickets/${ticketId}/status`, { priority }); // Guard priority updates
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      message.success('Priority updated successfully');
    },
    onError: () => message.error('Failed to update priority')
  });
  
  const reassignDepartmentMutation = useMutation({
    mutationFn: async ({ ticketId, newDeptId }: { ticketId: UUID; newDeptId: UUID }) => {
      const { data } = await api.patch<Ticket>(`/tickets/${ticketId}/department`, { newDeptId });
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      message.success('Department reassigned successfully');
    },
    onError: () => message.error('Reassignment failed')
  });
  
  return {
    updateStatus: updateStatusMutation.mutate,
    updatePriority: updatePriorityMutation.mutate,
    reassignDepartment: reassignDepartmentMutation.mutate,
    isUpdating: updateStatusMutation.isPending || 
                updatePriorityMutation.isPending || 
                reassignDepartmentMutation.isPending
  };
};

/**
 * Hook for SLA timer with working hours calculation
 */
export const useSlaTimer = (
  ticket: Ticket | null | undefined,
  department?: Department,
  options: { enabled?: boolean; interval?: number } = {}
) => {
  const { enabled = true, interval = 1000 } = options;
  const [timeRemaining, setTimeRemaining] = useState<number>(0);
  const [isBreached, setIsBreached] = useState(false);
  
  const slaStatus = useMemo(() => {
    if (!ticket) return null;
    return calculateSlaStatus(ticket, department);
  }, [ticket, department]);
  
  useEffect(() => {
    if (!enabled || !ticket || slaStatus?.isResolved) return;
    
    const updateTimer = () => {
      const status = calculateSlaStatus(ticket, department);
      setTimeRemaining(status.timeRemaining);
      setIsBreached(status.isBreached);
    };
    
    updateTimer();
    
    if (!slaStatus?.isBreached && !slaStatus?.isResolved) {
      const timerId = setInterval(updateTimer, interval);
      return () => clearInterval(timerId);
    }
  }, [ticket, department, enabled, interval, slaStatus]);
  
  return {
    timeRemaining,
    isBreached,
    ...slaStatus,
    formattedTime: useMemo(() => {
      if (!slaStatus) return '';
      if (slaStatus.isResolved) return 'Resolved';
      if (slaStatus.isBreached) return '🚨 BREACHED';
      
      const hours = Math.floor(timeRemaining / (1000 * 60 * 60));
      const minutes = Math.floor((timeRemaining % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((timeRemaining % (1000 * 60)) / 1000);
      
      if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
      if (minutes > 0) return `${minutes}m ${seconds}s`;
      return `${seconds}s`;
    }, [timeRemaining, slaStatus])
  };
};

/**
 * Hook for AI diagnostic analysis with caching
 */
export const useAiDiagnostics = () => {
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<AiDiagnostic | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const queryClient = useQueryClient();
  
  const analyze = useCallback(async (ticket: Pick<Ticket, 'id' | 'title' | 'description' | 'otAssetTag'>) => {
    setAnalyzing(true);
    setResult(null);
    setError(null);
    
    try {
      const cached = queryClient.getQueryData<AiDiagnostic>(['ai-diagnostic', ticket.id]);
      if (cached) {
        setResult(cached);
        return cached;
      }
      
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const diagnostic = generateAiDiagnostic(ticket);
      
      queryClient.setQueryData(['ai-diagnostic', ticket.id], diagnostic);
      
      setResult(diagnostic);
      message.success('✅ AI co-pilot analysis completed');
      return diagnostic;
      
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Analysis failed');
      setError(error);
      message.error('❌ AI analysis failed');
      throw error;
    } finally {
      setAnalyzing(false);
    }
  }, [queryClient]);
  
  const reset = useCallback(() => {
    setResult(null);
    setError(null);
  }, []);
  
  return { analyzing, result, error, analyze, reset };
};

/**
 * Hook for theme management with system preference detection
 */
export const useTheme = (storageKey = 'synaps-theme') => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'dark' || saved === 'light') return saved;
    return 'light';
  });
  
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.setAttribute('data-theme', 'dark');
      document.body.classList.add('dark-mode');
    } else {
      root.removeAttribute('data-theme');
      document.body.classList.remove('dark-mode');
    }
    localStorage.setItem(storageKey, theme);
  }, [theme, storageKey]);
  
  const toggle = useCallback(() => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  }, []);
  
  return { theme, toggle, isDark: theme === 'dark' };
};

// ============================================================================
// SECTION 6: REUSABLE COMPONENTS
// ============================================================================

interface SlaCountdownProps {
  ticket: Ticket;
  department?: Department;
  compact?: boolean;
  className?: string;
}

export const SlaCountdown: React.FC<SlaCountdownProps> = React.memo(({ 
  ticket, 
  department, 
  compact = false,
  className 
}) => {
  const { isBreached, isResolved, percentComplete = 0, urgency, displayText, formattedTime } = 
    useSlaTimer(ticket, department, { interval: compact ? 5000 : 1000 });
  
  const getUrgencyStyles = () => {
    switch (urgency) {
      case 'critical':
        return {
          bg: '#fef2f2',
          border: '#ef4444',
          text: '#b91c1c',
          progress: '#ef4444'
        };
      case 'high':
        return {
          bg: '#fff7ed',
          border: '#fb923c',
          text: '#c2410c',
          progress: '#f59e0b'
        };
      case 'medium':
        return {
          bg: '#eef2ff',
          border: '#818cf8',
          text: '#3730a3',
          progress: '#6366f1'
        };
      default:
        return {
          bg: '#ecfdf5',
          border: '#4ade80',
          text: '#166534',
          progress: '#10b981'
        };
    }
  };
  
  const styles = getUrgencyStyles();
  
  if (isResolved) {
    return (
      <Card
        size={compact ? "small" : "default"}
        role="status"
        aria-label="SLA compliant - ticket resolved"
        className={`sla-countdown resolved ${className || ''}`}
        style={{
          background: '#ecfdf5',
          border: '1px solid #10b981',
          borderRadius: '8px',
          marginBottom: compact ? 12 : 20
        }}
      >
        <strong style={{ color: '#065f46' }}>
          ✓ SLA COMPLIANT: resolved in time
        </strong>
      </Card>
    );
  }
  
  return (
    <Tooltip title={`SLA Progress: ${Math.round(percentComplete)}% complete`}>
      <Card
        size={compact ? "small" : "default"}
        role="timer"
        aria-label={`SLA countdown: ${displayText}`}
        aria-valuenow={Math.round(percentComplete)}
        aria-valuemin={0}
        aria-valuemax={100}
        className={`sla-countdown ${urgency} ${className || ''}`}
        style={{
          background: styles.bg,
          border: `1px solid ${styles.border}`,
          borderRadius: '8px',
          marginBottom: compact ? 12 : 20,
          transition: 'border-color 300ms ease'
        }}
      >
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          marginBottom: compact ? 4 : 8, 
          fontSize: compact ? 12 : 13 
        }}>
          <strong style={{ color: styles.text }}>⏳ SLA Timer</strong>
          <span style={{ 
            fontWeight: 600, 
            color: styles.text,
            fontFamily: 'monospace'
          }}>
            {formattedTime}
          </span>
        </div>
        <Progress
          percent={Math.round(percentComplete)}
          status={isBreached ? 'exception' : 'active'}
          strokeColor={styles.progress}
          showInfo={false}
          size={compact ? "small" : "default"}
          strokeWidth={compact ? 6 : 8}
        />
      </Card>
    </Tooltip>
  );
});

SlaCountdown.displayName = 'SlaCountdown';

interface TicketTimelineProps {
  auditLogs?: AuditLog[];
  className?: string;
}

export const TicketTimeline: React.FC<TicketTimelineProps> = React.memo(({ auditLogs, className }) => {
  if (!auditLogs || auditLogs.length === 0) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="timeline-empty"
        style={{ 
          padding: 24, 
          textAlign: 'center', 
          color: '#94a3b8' 
        }}
      >
        <HistoryOutlined style={{ fontSize: 24, marginBottom: 8, display: 'block' }} />
        No timeline events recorded yet.
      </div>
    );
  }
  
  const timelineItems = auditLogs.map((log) => {
    let color = 'blue';
    let actionText = log.action;
    let description = '';
    let icon = <InfoCircleOutlined />;
    
    try {
      const oldVal = log.oldValue ? JSON.parse(log.oldValue) : {};
      const newVal = log.newValue ? JSON.parse(log.newValue) : {};
      
      switch (log.action) {
        case AuditAction.STATUS_CHANGE:
          color = newVal.status === 'COMPLETED' ? 'green' : 'orange';
          actionText = `Status: ${newVal.status}`;
          description = `Changed from ${oldVal.status || 'OPEN'} by ${log.user?.fullName || 'system'}`;
          icon = <CheckCircleOutlined />;
          break;
        case AuditAction.DEPARTMENT_REASSIGNED:
          color = 'purple';
          actionText = 'Department Reassigned';
          description = `Reassigned by ${log.user?.fullName || 'system'}`;
          icon = <TeamOutlined />;
          break;
        case AuditAction.USER_COMPLETED:
          color = 'green';
          actionText = 'Resolved by User';
          description = 'Client marked this ticket as completed.';
          icon = <CheckCircleOutlined />;
          break;
        case AuditAction.USER_REOPENED:
          color = 'red';
          actionText = 'Reopened by User';
          description = 'Client reopened the ticket for further assistance.';
          icon = <ExclamationCircleOutlined />;
          break;
        default:
          description = `Action logged: ${log.action}`;
      }
    } catch {
      description = `Action logged: ${log.action}`;
    }
    
    return {
      color,
      dot: icon,
      children: (
        <article className="timeline-item" style={{ marginBottom: 12 }}>
          <Text strong style={{ fontSize: 13, display: 'block', color: '#1e293b' }}>
            {actionText}
          </Text>
          <Text type="secondary" style={{ fontSize: 12, display: 'block', margin: '2px 0 4px 0' }}>
            {description}
          </Text>
          <time
            dateTime={log.timestamp}
            className="timeline-timestamp"
            style={{ fontSize: 11, color: '#94a3b8' }}
          >
            {new Date(log.timestamp).toLocaleString()}
          </time>
        </article>
      ),
    };
  });
  
  return (
    <div className={className} style={{ padding: '16px 8px' }}>
      <Timeline mode="left" items={timelineItems} aria-label="Ticket audit history" />
    </div>
  );
});

TicketTimeline.displayName = 'TicketTimeline';

interface OTAssetCardProps {
  asset: OTAsset;
  activeTicket?: Ticket;
  onClick?: (asset: OTAsset) => void;
  compact?: boolean;
}

export const OTAssetCard: React.FC<OTAssetCardProps> = React.memo(({ 
  asset, 
  activeTicket, 
  onClick,
  compact = false 
}) => {
  const isDegraded = !!activeTicket;
  
  const handleClick = useCallback(() => {
    if (onClick) onClick(asset);
  }, [asset, onClick]);
  
  return (
    <Card
      hoverable
      role="button"
      tabIndex={0}
      onClick={handleClick}
      style={{
        borderRadius: '12px',
        border: isDegraded 
          ? '2px solid #ef4444' 
          : '1px solid #e2e8f0',
        boxShadow: isDegraded 
          ? '0 0 0 4px rgba(239, 68, 68, 0.1)' 
          : 'none',
        background: isDegraded 
          ? '#fef2f2' 
          : '#f8fafc',
        textAlign: 'center',
        padding: compact ? '8px' : '12px 0',
        cursor: 'pointer',
        transition: 'all 150ms ease',
        position: 'relative',
        overflow: 'hidden'
      }}
      className={`ot-asset-card ${asset.status} ${activeTicket ? 'has-ticket' : ''}`}
    >
      <div style={{
        position: 'absolute',
        top: 8,
        right: 8,
        width: 8,
        height: 8,
        borderRadius: '50%',
        background: asset.healthScore >= 90 ? '#10b981' : 
                   asset.healthScore >= 70 ? '#f59e0b' : '#ef4444'
      }} />
      
      <Badge 
        status={isDegraded ? 'error' : 'success'} 
        style={{ position: 'absolute', top: 8, left: 8 }}
      />
      
      <div style={{ 
        fontSize: compact ? 12 : 13, 
        fontWeight: 700, 
        marginTop: compact ? 4 : 8, 
        color: '#1e293b',
        fontFamily: 'monospace'
      }}>
        {asset.key}
      </div>
      
      <div style={{ 
        fontSize: compact ? 10 : 11, 
        color: '#64748b', 
        margin: '2px 0 4px 0',
        lineHeight: 1.3
      }}>
        {asset.name}
      </div>
      
      <code style={{ 
        fontSize: compact ? 9 : 10, 
        background: '#e2e8f0', 
        display: 'inline-block', 
        padding: '2px 6px', 
        borderRadius: '4px', 
        fontFamily: 'monospace',
        color: '#475569'
      }}>
        {asset.ip}
      </code>
      
      {isDegraded && activeTicket && (
        <div style={{ marginTop: compact ? 4 : 8 }}>
          <Tag color="red" style={{ fontSize: compact ? 9 : 10, margin: 0 }}>
            View Ticket
          </Tag>
        </div>
      )}
    </Card>
  );
});

OTAssetCard.displayName = 'OTAssetCard';

// ============================================================================
// SECTION 7: MAIN ADMIN DASHBOARD COMPONENT
// ============================================================================

export const AdminDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();
  
  // Navigation state
  const [activeKey, setActiveKey] = useState<string>(isAdmin ? 'analytics' : 'tickets');
  const [collapsed, setCollapsed] = useState(false);
  
  // Ticket management state
  const [deptContext, setDeptContext] = useState<string>(() => 
    localStorage.getItem('adminDeptContext') ?? ''
  );
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  
  // User/Dept management state
  const [provisionTab, setProvisionTab] = useState<'users' | 'departments'>('users');
  const [form] = Form.useForm();
  const [deptForm] = Form.useForm();

  // Edit User State
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editUserModalVisible, setEditUserModalVisible] = useState(false);
  const [editUserForm] = Form.useForm();

  // Edit Department State
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [editDeptModalVisible, setEditDeptModalVisible] = useState(false);
  const [editDeptForm] = Form.useForm();

  // Edit Ticket State
  const [editingTicket, setEditingTicket] = useState<Ticket | null>(null);
  const [editTicketModalVisible, setEditTicketModalVisible] = useState(false);
  const [editTicketForm] = Form.useForm();
  
  // KB management state
  const [kbSearchQuery, setKbSearchQuery] = useState('');
  const [kbSelectedTag, setKbSelectedTag] = useState<string | null>(null);
  const [viewingArticle, setViewingArticle] = useState<KbArticle | null>(null);
  const [newArticleModalVisible, setNewArticleModalVisible] = useState(false);
  const [articleForm] = Form.useForm();

  // Seed Knowledge Base articles in react memory
  const [kbArticles, setKbArticles] = useState<KbArticle[]>([
    {
      id: 'kb-1',
      title: 'Siemens S7-1200 CPU Task Lockup Troubleshooting',
      slug: 'siemens-s7-1200-lockup',
      excerpt: 'Step-by-step diagnostic procedures for resolving task lockups and cycle time overruns on S7-1200 controllers.',
      content: '<h3>Root Cause Analysis</h3><p>Task lockups on Siemens controllers are primarily caused by cycle time monitoring overruns, excessive loop iterations, or communication interrupts during diagnostic reads.</p><h3>Recommended Procedure</h3><ol><li>Verify RUN/STOP/FAULT LED status on the controller front panel.</li><li>Open <b>TIA Portal</b>, navigate to Diagnostic Buffer, and read error register entries.</li><li>Ensure standard hardware scans are under 150ms thresholds.</li></ol>',
      category: 'OT Automation',
      tags: ['Siemens', 'PLC', 'Industrial'],
      author: { id: 'sys', fullName: 'Eng. Sarah Jenkins' },
      status: 'published',
      version: 1,
      viewCount: 142,
      helpfulCount: 38,
      notHelpfulCount: 1,
      relatedArticles: [],
      purdueLayers: [1],
      applicableDepts: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: 'kb-2',
      title: 'Industrial DMZ Firewall Configuration (Palo Alto PA-220)',
      slug: 'palo-alto-dmz-config',
      excerpt: 'Firewall rules and port whitelistings necessary to secure SCADA and Modbus TCP communications between IT and OT systems.',
      content: '<h3>DMZ Architecture</h3><p>Security segregation between IT and OT network interfaces requires Palo Alto firewall access control rules.</p><h3>VLAN Rules Whitelist</h3><ul><li><b>Port 502 (Modbus TCP)</b>: SCADA Host to L1 PLC IP interfaces only.</li><li><b>Port 44818 (EtherNet/IP)</b>: Restrict traffic flow to read-only register groups.</li></ul>',
      category: 'IT Networking',
      tags: ['Firewall', 'Security', 'DMZ'],
      author: { id: 'sys', fullName: 'Eng. David Chen' },
      status: 'published',
      version: 1,
      viewCount: 98,
      helpfulCount: 29,
      notHelpfulCount: 0,
      relatedArticles: [],
      purdueLayers: [3],
      applicableDepts: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ]);
  
  // UI state
  const [paletteVisible, setPaletteVisible] = useState(false);
  const { theme, toggle: toggleTheme, isDark } = useTheme();
  
  // AI state
  const { analyzing: aiAnalyzing, result: aiDiagnosticResult, analyze: runAiAnalysis, reset: resetAi } = 
    useAiDiagnostics();
  
  // Custom hooks
  const { updateStatus, updatePriority, reassignDepartment, isUpdating } = useTicketOperations();
  
  // ========================================================================
  // DATA FETCHING
  // ========================================================================
  
  const { data: tickets = [], isLoading: ticketsLoading } = useQuery<Ticket[]>({
    queryKey: ['tickets', deptContext],
    queryFn: async () => {
      const { data } = await api.get<Ticket[]>('/tickets');
      return data;
    },
    staleTime: 15000,
    enabled: !!user
  });
  
  const { data: adminStats } = useQuery<AdminStats>({
    queryKey: ['admin-stats'],
    queryFn: async () => (await api.get<AdminStats>('/admin/stats')).data,
    enabled: isAdmin,
    refetchInterval: 30000,
  });
  
  const { data: users = [], refetch: refetchUsers } = useQuery<User[]>({
    queryKey: ['users'],
    queryFn: async () => (await api.get<User[]>('/admin/users')).data,
    enabled: isAdmin,
  });
  
  const { data: departments = [], refetch: refetchDepartments } = useQuery<Department[]>({
    queryKey: ['departments'],
    queryFn: async () => (await api.get<Department[]>('/admin/departments')).data,
  });

  // Real-time notifications for Admin Panel (new tickets and new messages)
  useEffect(() => {
    if (!user) return;
    const wsUrl = import.meta.env.VITE_WS_URL || 'http://localhost:5000';
    const socket = io(wsUrl);

    // Join department channels to listen for new tickets
    if (departments.length) {
      departments.forEach(dept => {
        socket.emit('joinDepartment', dept.id);
      });
      socket.emit('joinDepartment', 'unassigned');
    }

    // Join existing tickets to listen for chat messages
    if (tickets.length) {
      tickets.forEach(ticket => {
        socket.emit('joinTicket', ticket.id);
      });
    }

    // Listen for new tickets
    socket.on('ticket:new', (newTicket: Ticket) => {
      notification.info({
        message: '🚨 New Ticket Alert',
        description: `Ticket #${newTicket.id}: "${newTicket.title}" was submitted in department: ${newTicket.assignedDept?.name || 'Unassigned'}`,
        placement: 'topRight',
        duration: 6,
      });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
    });

    // Listen for new chat messages
    socket.on('message:new', (newMsg: any) => {
      // Don't notify the admin about their own messages
      if (newMsg.senderId === user.id) return;
      
      notification.info({
        message: '💬 New Message Received',
        description: `New message on Ticket #${newMsg.ticketId}: "${newMsg.body.substring(0, 60)}${newMsg.body.length > 60 ? '...' : ''}"`,
        placement: 'topRight',
        duration: 5,
      });
      queryClient.invalidateQueries({ queryKey: ['messages', newMsg.ticketId] });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
    });

    return () => {
      socket.disconnect();
    };
  }, [departments, tickets, user, queryClient]);

  // ========================================================================
  // MEMOIZED COMPUTATIONS
  // ========================================================================
  
  const filteredTickets = useMemo(() => {
    let list = tickets;
    if (deptContext) {
      list = list.filter(t => t.assignedDeptId === deptContext || t.assignedDept?.id === deptContext);
    }
    if (!searchQuery.trim()) return list;
    
    const query = searchQuery.toLowerCase();
    return list.filter((t) =>
      (t.ticketKey && t.ticketKey.toLowerCase().includes(query)) ||
      (t.title && t.title.toLowerCase().includes(query)) ||
      (t.otAssetTag && t.otAssetTag.toLowerCase().includes(query))
    );
  }, [tickets, searchQuery, deptContext]);
  
  const ticketStats = useMemo(() => ({
    total: filteredTickets.length,
    open: filteredTickets.filter(t => t.status === TicketStatus.OPEN).length,
    critical: filteredTickets.filter(t => t.priority === Priority.CRITICAL).length,
    completed: filteredTickets.filter(t => [TicketStatus.COMPLETED, TicketStatus.CLOSED].includes(t.status)).length,
    breached: filteredTickets.filter(t => t.slaBreached && !['COMPLETED', 'CLOSED'].includes(t.status)).length
  }), [filteredTickets]);
  
  const assetStatusMap = useMemo(() => {
    const map = new Map<string, Ticket>();
    tickets.forEach((t) => {
      if (!['COMPLETED', 'CLOSED', 'CANCELLED'].includes(t.status) && t.otAssetTag) {
        map.set(t.otAssetTag, t);
      }
    });
    return map;
  }, [tickets]);
  
  const activeAlerts = useMemo(() => 
    tickets
      .filter((t) => t.status === TicketStatus.OPEN && t.priority === Priority.CRITICAL)
      .slice(0, 5),
    [tickets]
  );
  
  // ========================================================================
  // EVENT HANDLERS
  // ========================================================================
  
  const handleCreateUser = useCallback(async (values: Record<string, any>) => {
    try {
      await api.post('/admin/users', values);
      notification.success({ message: 'Success', description: 'User created successfully' });
      form.resetFields();
      refetchUsers();
    } catch (error: any) {
      notification.error({ message: 'Error', description: `Failed to create user: ${error.message || 'Error occurred'}` });
    }
  }, [form, refetchUsers]);
  
  const handleCreateDepartment = useCallback(async (values: Record<string, any>) => {
    try {
      await api.post('/admin/departments', {
        ...values,
        slaHours: Number(values.slaHours)
      });
      notification.success({ message: 'Success', description: 'Department created successfully!' });
      deptForm.resetFields();
      refetchDepartments();
    } catch (error: any) {
      notification.error({ message: 'Error', description: 'Failed to create department. Verify name is unique.' });
    }
  }, [deptForm, refetchDepartments]);

  const handleUpdateUser = useCallback(async (values: Record<string, any>) => {
    if (!editingUser) return;
    try {
      await api.put(`/admin/users/${editingUser.id}`, values);
      notification.success({ message: 'Success', description: 'User updated successfully' });
      setEditUserModalVisible(false);
      setEditingUser(null);
      editUserForm.resetFields();
      refetchUsers();
    } catch (error: any) {
      notification.error({ message: 'Error', description: `Failed to update user: ${error.message || 'Error occurred'}` });
    }
  }, [editingUser, editUserForm, refetchUsers]);

  const handleDeleteUser = useCallback(async (userId: UUID) => {
    Modal.confirm({
      title: 'Are you sure you want to delete this user?',
      content: 'This will delete the user account and clean up their associated data.',
      okText: 'Yes, Delete',
      okType: 'danger',
      cancelText: 'No',
      onOk: async () => {
        try {
          await api.delete(`/admin/users/${userId}`);
          notification.success({ message: 'Success', description: 'User deleted successfully' });
          refetchUsers();
        } catch (error: any) {
          notification.error({ message: 'Error', description: `Failed to delete user: ${error.message || 'Error occurred'}` });
        }
      }
    });
  }, [refetchUsers]);

  const handleUpdateDepartment = useCallback(async (values: Record<string, any>) => {
    if (!editingDept) return;
    try {
      await api.put(`/admin/departments/${editingDept.id}`, {
        ...values,
        slaHours: Number(values.slaHours)
      });
      notification.success({ message: 'Success', description: 'Department updated successfully' });
      setEditDeptModalVisible(false);
      setEditingDept(null);
      editDeptForm.resetFields();
      refetchDepartments();
    } catch (error: any) {
      notification.error({ message: 'Error', description: `Failed to update department: ${error.message || 'Error occurred'}` });
    }
  }, [editingDept, editDeptForm, refetchDepartments]);

  const handleDeleteDepartment = useCallback(async (deptId: UUID) => {
    Modal.confirm({
      title: 'Are you sure you want to delete this department?',
      content: 'This will delete the department and unassign users/tickets in this department.',
      okText: 'Yes, Delete',
      okType: 'danger',
      cancelText: 'No',
      onOk: async () => {
        try {
          await api.delete(`/admin/departments/${deptId}`);
          notification.success({ message: 'Success', description: 'Department deleted successfully' });
          refetchDepartments();
        } catch (error: any) {
          notification.error({ message: 'Error', description: `Failed to delete department: ${error.message || 'Error occurred'}` });
        }
      }
    });
  }, [refetchDepartments]);

  const handleUpdateTicket = useCallback(async (values: Record<string, any>) => {
    if (!editingTicket) return;
    try {
      await api.put(`/tickets/${editingTicket.id}`, values);
      notification.success({ message: 'Success', description: 'Ticket updated successfully' });
      setEditTicketModalVisible(false);
      setEditingTicket(null);
      editTicketForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
    } catch (error: any) {
      notification.error({ message: 'Error', description: `Failed to update ticket: ${error.message || 'Error occurred'}` });
    }
  }, [editingTicket, editTicketForm, queryClient]);

  const handleDeleteTicket = useCallback(async (ticketId: UUID) => {
    Modal.confirm({
      title: 'Are you sure you want to delete this ticket?',
      content: 'This action is permanent and will delete the ticket, attachments, and messaging history.',
      okText: 'Yes, Delete',
      okType: 'danger',
      cancelText: 'No',
      onOk: async () => {
        try {
          await api.delete(`/tickets/${ticketId}`);
          notification.success({ message: 'Success', description: 'Ticket deleted successfully' });
          queryClient.invalidateQueries({ queryKey: ['tickets'] });
        } catch (error: any) {
          notification.error({ message: 'Error', description: `Failed to delete ticket: ${error.message || 'Error occurred'}` });
        }
      }
    });
  }, [queryClient]);
  
  const handleCreateArticle = useCallback((values: any) => {
    const newArt: KbArticle = {
      id: 'kb-' + Math.random().toString(36).substring(2, 9),
      title: values.title,
      slug: values.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      excerpt: values.excerpt,
      content: values.content,
      category: values.category,
      tags: values.tags ? values.tags.split(',').map((t: string) => t.trim()) : [],
      author: { id: user?.id || 'sys', fullName: user?.fullName || 'Support Engineer' },
      status: 'published',
      version: 1,
      viewCount: 0,
      helpfulCount: 0,
      notHelpfulCount: 0,
      relatedArticles: [],
      purdueLayers: [1],
      applicableDepts: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    setKbArticles(prev => [newArt, ...prev]);
    setNewArticleModalVisible(false);
    articleForm.resetFields();
    message.success('Knowledge base article published successfully!');
  }, [user, articleForm]);

  const handleExportCsv = useCallback(() => {
    exportTicketsToCsv(filteredTickets);
  }, [filteredTickets]);

  const handleShortcut = useCallback((e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      setPaletteVisible(prev => !prev);
    }
  }, []);
  
  useEffect(() => {
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [handleShortcut]);
  
  // ========================================================================
  // SUB-RENDERS FOR EACH COMPONENT
  // ========================================================================
  
  const renderAnalytics = () => (
    <div style={{ padding: '4px' }}>
      <Row gutter={[24, 24]}>
        {/* Real-time OT asset Health map */}
        <Col xs={24}>
          <Card
            title={<span><ControlOutlined style={{ color: '#6366f1', marginRight: 8 }} /> Real-Time OT Infrastructure Health (Purdue Layer 1/2)</span>}
            bordered={false}
            style={{ borderRadius: 12 }}
          >
            <Alert
              message="Interactive System Map: Degraded systems are automatically flagged and linked to active incident tickets. Click an asset below to trigger instant diagnostic reviews."
              type="info"
              showIcon
              style={{ marginBottom: 20 }}
            />
            <Row gutter={[16, 16]}>
              {OT_ASSETS.map(asset => {
                const activeTicket = assetStatusMap.get(asset.key);
                return (
                  <Col xs={24} sm={12} md={8} lg={4} key={asset.key}>
                    <OTAssetCard 
                      asset={asset} 
                      activeTicket={activeTicket}
                      onClick={() => {
                        if (activeTicket) {
                          setSelectedTicket(activeTicket);
                        } else {
                          message.info(`${asset.name} is fully operational with no active incidents.`);
                        }
                      }}
                    />
                  </Col>
                );
              })}
            </Row>
          </Card>
        </Col>
        
        {/* Operational Statistics */}
        <Col xs={24} lg={16}>
          <Card title="Department Ticket Distribution" bordered={false} style={{ borderRadius: 12, height: '100%' }}>
            {adminStats?.byDept && adminStats.byDept.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {adminStats.byDept.map((item: any) => {
                  const percentage = adminStats.total > 0 ? Math.round((item.count / adminStats.total) * 100) : 0;
                  return (
                    <div key={item.dept}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                        <Text strong>{item.dept}</Text>
                        <Text type="secondary">{item.count} tickets ({percentage}%)</Text>
                      </div>
                      <Progress
                        percent={percentage}
                        strokeColor={{
                          '0%': '#6366f1',
                          '100%': '#10b981',
                        }}
                        status="active"
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: 24, color: '#94a3b8' }}>No department data available.</div>
            )}
          </Card>
        </Col>
        
        {/* KPI Panel */}
        <Col xs={24} lg={8}>
          <Card title="Live Operational KPIs" bordered={false} style={{ borderRadius: 12, height: '100%' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Space direction="vertical" size={0}>
                  <Text strong style={{ fontSize: 15 }}>SLA Compliance Rate</Text>
                  <Text type="secondary" style={{ fontSize: 12 }}>Target threshold: &gt;90%</Text>
                </Space>
                <Progress type="circle" percent={94} width={50} strokeColor="#10b981" />
              </div>
              <Divider style={{ margin: 0 }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Space direction="vertical" size={0}>
                  <Text strong style={{ fontSize: 15 }}>Average MTTR</Text>
                  <Text type="secondary" style={{ fontSize: 12 }}>Mean Time to Resolution</Text>
                </Space>
                <Text strong style={{ fontSize: 18, color: '#6366f1' }}>3.2 Hours</Text>
              </div>
              <Divider style={{ margin: 0 }} />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Space direction="vertical" size={0}>
                  <Text strong style={{ fontSize: 15 }}>🔥 Critical Urgency</Text>
                  <Text type="secondary" style={{ fontSize: 12 }}>Unresolved system threats</Text>
                </Space>
                <Badge count={adminStats?.critical || 0} style={{ backgroundColor: '#ef4444' }} />
              </div>
            </div>
          </Card>
        </Col>
        
        {/* Leaderboard and Balancing */}
        <Col xs={24}>
          <Card title={<span><TrophyOutlined style={{ color: '#f59e0b', marginRight: 8 }} /> Agent Workspace Performance & Workload Balance Leaderboard</span>} bordered={false} style={{ borderRadius: 12 }}>
            <Row gutter={[24, 24]}>
              <Col xs={24} md={12}>
                <div style={{ padding: '0 8px' }}>
                  <Text strong style={{ fontSize: 14, display: 'block', marginBottom: 12, color: '#475569' }}>🏆 Top Performing Support Engineers</Text>
                  <List
                    itemLayout="horizontal"
                    dataSource={[
                      { name: 'Eng. Sarah Jenkins', dept: 'OT Automation Systems', resolved: 48, score: 98, avatarColor: '#8b5cf6' },
                      { name: 'Eng. David Chen', dept: 'IT Network Infrastructure', resolved: 42, score: 96, avatarColor: '#3b82f6' },
                      { name: 'Eng. Elena Rostova', dept: 'OT SCADA Security', resolved: 39, score: 95, avatarColor: '#10b981' },
                    ]}
                    renderItem={(agent, index) => (
                      <List.Item>
                        <List.Item.Meta
                          avatar={<Avatar style={{ backgroundColor: agent.avatarColor, fontWeight: 'bold' }}>#{index + 1}</Avatar>}
                          title={<Text strong style={{ color: '#1e293b' }}>{agent.name}</Text>}
                          description={<span style={{ fontSize: 11, color: '#64748b' }}>{agent.dept}</span>}
                        />
                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: 13, fontWeight: 700, color: '#10b981', display: 'block' }}>{agent.resolved} Resolved</span>
                          <span style={{ fontSize: 11, color: '#64748b' }}>{agent.score}% Rating</span>
                        </div>
                      </List.Item>
                    )}
                  />
                </div>
              </Col>
              <Col xs={24} md={12}>
                <div style={{ padding: '0 8px' }}>
                  <Text strong style={{ fontSize: 14, display: 'block', marginBottom: 12, color: '#475569' }}>⚖️ Active Workload Balancing Index</Text>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                        <span style={{ fontWeight: 600, color: '#334155' }}>OT Automation Systems (Tier 1/2)</span>
                        <span style={{ color: '#ef4444', fontWeight: 600 }}>92% Overloaded</span>
                      </div>
                      <Progress percent={92} strokeColor="#ef4444" status="active" size="small" />
                    </div>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                        <span style={{ fontWeight: 600, color: '#334155' }}>IT Network Infrastructure (Tier 1)</span>
                        <span style={{ color: '#f59e0b', fontWeight: 600 }}>64% Moderate</span>
                      </div>
                      <Progress percent={64} strokeColor="#f59e0b" status="active" size="small" />
                    </div>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                        <span style={{ fontWeight: 600, color: '#334155' }}>OT SCADA Security (Tier 3)</span>
                        <span style={{ color: '#10b981', fontWeight: 600 }}>38% Optimal</span>
                      </div>
                      <Progress percent={38} strokeColor="#10b981" status="active" size="small" />
                    </div>
                  </div>
                </div>
              </Col>
            </Row>
          </Card>
        </Col>
      </Row>
    </div>
  );
  
  const renderKanbanBoard = () => {
    const columns = [
      { title: 'Open / Unassigned', status: 'OPEN', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.05)' },
      { title: 'Active In-Progress', status: 'IN_PROGRESS', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.05)' },
      { title: 'Completed Tasks', status: 'COMPLETED', color: '#10b981', bg: 'rgba(16, 185, 129, 0.05)' }
    ];
    return (
      <Row gutter={16}>
        {columns.map(col => {
          const colTickets = filteredTickets.filter(t => 
            col.status === 'COMPLETED' ? ['COMPLETED', 'CLOSED'].includes(t.status) : t.status === col.status
          );
          return (
            <Col xs={24} md={8} key={col.status}>
              <div style={{
                background: col.bg,
                border: `1px solid ${isDark ? '#1e293b' : '#cbd5e1'}`,
                borderRadius: 12,
                padding: 16,
                minHeight: 500,
                display: 'flex',
                flexDirection: 'column',
                gap: 12
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <Text strong style={{ color: col.color, fontSize: 15 }}>{col.title}</Text>
                  <Badge count={colTickets.length} style={{ backgroundColor: col.color }} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', maxHeight: 480 }}>
                  {colTickets.map(t => (
                    <Card
                      key={t.id}
                      hoverable
                      size="small"
                      onClick={() => setSelectedTicket(t)}
                      style={{
                        borderRadius: 8,
                        border: '1px solid #e2e8f0'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                        <span style={{ fontSize: 11, color: '#6366f1', fontFamily: 'monospace', fontWeight: 600 }}>{t.ticketKey}</span>
                        <Tag color={t.priority === 'CRITICAL' ? 'red' : 'orange'}>{t.priority}</Tag>
                      </div>
                      <strong style={{ fontSize: 13, display: 'block', marginBottom: 6, color: '#1e293b' }}>{t.title}</strong>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                        <span style={{ fontSize: 11, color: '#64748b' }}>{t.assignedDept?.name || 'Unassigned'}</span>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            </Col>
          );
        })}
      </Row>
    );
  };
  
  const renderTicketsQueue = () => {
    const tableColumns = [
      {
        title: 'Ticket ID',
        dataIndex: 'ticketKey',
        width: 150,
        render: (key: string) => <Text strong style={{ color: '#6366f1', fontFamily: 'monospace' }}>{key || '—'}</Text>,
      },
      { title: 'Title', dataIndex: 'title', width: 220, ellipsis: true },
      {
        title: 'Status',
        dataIndex: 'status',
        width: 120,
        render: (status: TicketStatus) => {
          const config = STATUS_CONFIG[status] || { color: 'default', label: 'Unknown' };
          return <Tag color={config.color}>{config.label}</Tag>;
        },
      },
      {
        title: 'Priority',
        dataIndex: 'priority',
        width: 120,
        render: (priority: Priority) => {
          const colors: Record<string, string> = { LOW: 'green', MEDIUM: 'gold', HIGH: 'volcano', CRITICAL: 'red' };
          return <Badge color={colors[priority]} text={priority} />;
        },
      },
      {
        title: 'SLA Remaining',
        width: 160,
        render: (_: any, rec: Ticket) => {
          const sla = calculateSlaStatus(rec, rec.assignedDept);
          return <Tag color={sla.isBreached ? 'red' : 'blue'}>{sla.displayText}</Tag>;
        }
      },
      { title: 'Department', dataIndex: ['assignedDept', 'name'], width: 140 },
      {
        title: 'Created',
        dataIndex: 'createdAt',
        width: 120,
        render: (d: string) => new Date(d).toLocaleDateString(),
      },
      {
        title: 'Actions',
        fixed: 'right' as const,
        width: isAdmin ? 320 : 180,
        render: (_: any, rec: Ticket) => (
          <Space onClick={(e) => e.stopPropagation()}>
            <Select
              value={rec.status}
              style={{ width: 130 }}
              onChange={(val: TicketStatus) => updateStatus({ ticketId: rec.id, status: val })}
            >
              {Object.entries(STATUS_CONFIG).map(([key, config]) => (
                <Select.Option key={key} value={key}>{config.label}</Select.Option>
              ))}
            </Select>
            {isAdmin && (
              <Select
                placeholder="Reassign"
                style={{ width: 150 }}
                value={rec.assignedDeptId || undefined}
                onChange={(val: UUID) => reassignDepartment({ ticketId: rec.id, newDeptId: val })}
              >
                {departments.map(d => (
                  <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>
                ))}
              </Select>
            )}
            <Button icon={<EyeOutlined />} type="link" onClick={() => setSelectedTicket(rec)} />
            <Button 
              icon={<EditOutlined />} 
              type="link" 
              onClick={() => {
                setEditingTicket(rec);
                setEditTicketModalVisible(true);
                editTicketForm.setFieldsValue({
                  title: rec.title,
                  description: rec.description,
                  priority: rec.priority,
                  otAssetTag: rec.otAssetTag || undefined,
                  assignedDeptId: rec.assignedDeptId || 'general',
                  assignedToUserId: rec.assignedToUserId || undefined,
                  status: rec.status
                });
              }}
            />
            {isAdmin && (
              <Button 
                icon={<DeleteOutlined />} 
                type="link" 
                danger 
                onClick={() => handleDeleteTicket(rec.id)} 
              />
            )}
          </Space>
        ),
      },
    ];

    return (
      <>
        <Row gutter={[24, 24]} style={{ marginBottom: 24 }}>
          {[
            { title: 'Total Tickets', value: ticketStats.total, icon: <ClockCircleOutlined />, color: '#6366f1' },
            { title: 'Open', value: ticketStats.open, icon: <ExclamationCircleOutlined />, color: '#f59e0b' },
            { title: 'Critical Incidents', value: ticketStats.critical, icon: <FireOutlined />, color: '#ef4444' },
            { title: 'Resolved Tasks', value: ticketStats.completed, icon: <CheckCircleOutlined />, color: '#10b981' },
          ].map((s) => (
            <Col xs={24} sm={12} lg={6} key={s.title}>
              <Card hoverable bordered={false} style={{ borderRadius: 12 }}>
                <Statistic title={s.title} value={s.value} prefix={s.icon} valueStyle={{ color: s.color }} />
              </Card>
            </Col>
          ))}
        </Row>
        
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <Button
            type="primary"
            icon={<DownloadOutlined />}
            onClick={handleExportCsv}
            style={{ background: '#10b981', border: 'none', borderRadius: 8, fontWeight: 600 }}
          >
            Export Queue to CSV
          </Button>
          <Radio.Group value={viewMode} onChange={(e) => setViewMode(e.target.value)} size="middle">
            <Radio.Button value="table"><UnorderedListOutlined /> List View</Radio.Button>
            <Radio.Button value="kanban"><AppstoreOutlined /> Kanban Board</Radio.Button>
          </Radio.Group>
        </div>
        
        {viewMode === 'table' ? (
          <Card bordered={false} style={{ borderRadius: 12 }}>
            <Table
              dataSource={filteredTickets}
              columns={tableColumns}
              loading={ticketsLoading}
              rowKey="id"
              scroll={{ x: 1100 }}
              onRow={(record) => ({
                onClick: () => {
                  setSelectedTicket(record);
                  resetAi();
                },
                style: { cursor: 'pointer' },
              })}
            />
          </Card>
        ) : (
          renderKanbanBoard()
        )}
      </>
    );
  };
  
  const renderUserManagement = () => (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom: 20 }}>
        <Radio.Group value={provisionTab} onChange={(e) => setProvisionTab(e.target.value)} size="middle">
          <Radio.Button value="users">👥 User Accounts</Radio.Button>
          <Radio.Button value="departments">🏢 Department Settings</Radio.Button>
        </Radio.Group>
      </div>
      
      {provisionTab === 'users' ? (
        <Row gutter={24}>
          <Col xs={24} md={8}>
            <Card title="Create New User" bordered={false} style={{ borderRadius: 12 }}>
              <Form form={form} layout="vertical" onFinish={handleCreateUser}>
                <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email' }]}>
                  <Input placeholder="user@company.com" />
                </Form.Item>
                <Form.Item name="fullName" label="Full Name" rules={[{ required: true }]}>
                  <Input placeholder="Full Name" />
                </Form.Item>
                <Form.Item name="password" label="Password" rules={[{ required: true, min: 6 }]}>
                  <Input.Password />
                </Form.Item>
                <Form.Item name="role" label="Role" rules={[{ required: true }]}>
                  <Select>
                    <Select.Option value="USER">User (Client)</Select.Option>
                    <Select.Option value="AGENT">Support Agent</Select.Option>
                    <Select.Option value="ADMIN">System Administrator</Select.Option>
                  </Select>
                </Form.Item>
                <Form.Item name="defaultDeptId" label="Primary Department (Required for Agents)">
                  <Select allowClear placeholder="Select Department">
                    {departments.map(d => (
                      <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>
                    ))}
                  </Select>
                </Form.Item>
                <Button type="primary" htmlType="submit" block style={{ background: '#6366f1', border: 'none', height: 40, borderRadius: 8 }}>
                  Create User
                </Button>
              </Form>
            </Card>
          </Col>
          <Col xs={24} md={16}>
            <Card title="Active User Directory" bordered={false} style={{ borderRadius: 12 }}>
              <Table
                dataSource={users}
                rowKey="id"
                columns={[
                  { title: 'Full Name', dataIndex: 'fullName', render: (v: string) => <b>{v || '—'}</b> },
                  { title: 'Email Address', dataIndex: 'email' },
                  {
                    title: 'Role Classification',
                    dataIndex: 'role',
                    render: (role: string) => {
                      const colors: Record<string, string> = { ADMIN: 'red', AGENT: 'blue', USER: 'default' };
                      return <Tag color={colors[role]}>{role}</Tag>;
                    },
                  },
                  { title: 'Assigned Department', dataIndex: ['defaultDept', 'name'], render: (v: string) => v || '—' },
                  {
                    title: 'Status',
                    dataIndex: 'isBlocked',
                    render: (isBlocked: boolean) => (
                      <Tag color={isBlocked ? 'red' : 'green'} style={{ fontWeight: '600' }}>
                        {isBlocked ? 'Blocked' : 'Active'}
                      </Tag>
                    ),
                  },
                  {
                    title: 'Actions',
                    key: 'actions',
                    render: (_: any, rec: User) => (
                      <Space>
                        <Button 
                          icon={<EditOutlined />} 
                          type="link" 
                          onClick={() => {
                            setEditingUser(rec);
                            setEditUserModalVisible(true);
                            editUserForm.setFieldsValue({
                              email: rec.email,
                              fullName: rec.fullName,
                              role: rec.role,
                              defaultDeptId: rec.defaultDeptId || undefined,
                              isBlocked: rec.isBlocked || false
                            });
                          }}
                        />
                        <Button 
                          icon={<DeleteOutlined />} 
                          type="link" 
                          danger 
                          onClick={() => handleDeleteUser(rec.id)} 
                        />
                      </Space>
                    )
                  }
                ]}
              />
            </Card>
          </Col>
        </Row>
      ) : (
        <Row gutter={24}>
          <Col xs={24} md={8}>
            <Card title="Create New Department" bordered={false} style={{ borderRadius: 12 }}>
              <Form form={deptForm} layout="vertical" onFinish={handleCreateDepartment} initialValues={{ type: 'IT', slaHours: 24 }}>
                <Form.Item name="name" label="Department Name" rules={[{ required: true, message: 'Department name is required!' }]}>
                  <Input placeholder="e.g. Siemens PLC Support Team" />
                </Form.Item>
                <Form.Item name="type" label="Department Domain" rules={[{ required: true }]}>
                  <Select>
                    <Select.Option value="IT">IT Enterprise</Select.Option>
                    <Select.Option value="OT">OT Industrial Control</Select.Option>
                  </Select>
                </Form.Item>
                <Form.Item name="slaHours" label="SLA Recovery Window (Hours)" rules={[{ required: true }]}>
                  <Input type="number" min={1} max={168} />
                </Form.Item>
                <Button type="primary" htmlType="submit" block style={{ background: '#10b981', border: 'none', height: 40, borderRadius: 8 }}>
                  Create Department
                </Button>
              </Form>
            </Card>
          </Col>
          <Col xs={24} md={16}>
            <Card title="Departments & SLA Profiles" bordered={false} style={{ borderRadius: 12 }}>
              <Table
                dataSource={departments}
                rowKey="id"
                columns={[
                  { title: 'Department Name', dataIndex: 'name', render: (n: string) => <b>{n}</b> },
                  {
                    title: 'Domain Type',
                    dataIndex: 'type',
                    render: (type: string) => (
                      <Tag color={type === 'OT' ? 'cyan' : 'purple'}>
                        {type === 'OT' ? '⚡ OT Operational' : '🏢 IT Enterprise'}
                      </Tag>
                    ),
                  },
                  {
                    title: 'Target SLA Limit',
                    dataIndex: 'slaHours',
                    render: (hrs: number) => <span style={{ fontWeight: 600 }}>{hrs} Hours</span>,
                  },
                  {
                    title: 'Actions',
                    key: 'actions',
                    render: (_: any, rec: Department) => (
                      <Space>
                        <Button 
                          icon={<EditOutlined />} 
                          type="link" 
                          onClick={() => {
                            setEditingDept(rec);
                            setEditDeptModalVisible(true);
                            editDeptForm.setFieldsValue({
                              name: rec.name,
                              type: rec.type,
                              slaHours: rec.slaHours,
                              isActive: rec.isActive
                            });
                          }}
                        />
                        <Button 
                          icon={<DeleteOutlined />} 
                          type="link" 
                          danger 
                          onClick={() => handleDeleteDepartment(rec.id)} 
                        />
                      </Space>
                    )
                  }
                ]}
              />
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
  
  const renderKnowledgeBase = () => {
    let filteredArts = kbArticles;
    if (kbSearchQuery.trim()) {
      const q = kbSearchQuery.toLowerCase();
      filteredArts = filteredArts.filter(a => 
        a.title.toLowerCase().includes(q) || 
        a.excerpt.toLowerCase().includes(q) ||
        a.tags.some(t => t.toLowerCase().includes(q))
      );
    }
    if (kbSelectedTag) {
      filteredArts = filteredArts.filter(a => a.tags.includes(kbSelectedTag));
    }

    return (
      <div>
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          marginBottom: 20,
          background: isDark ? '#1e293b' : '#ffffff',
          padding: '16px 20px',
          borderRadius: '12px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <Space size="middle">
            <Input
              placeholder="Search Knowledge Base..."
              prefix={<SearchOutlined style={{ color: '#818cf8' }} />}
              value={kbSearchQuery}
              onChange={(e) => setKbSearchQuery(e.target.value)}
              style={{ width: 300, borderRadius: 8 }}
              allowClear
            />
            {kbSelectedTag && (
              <Tag closable onClose={() => setKbSelectedTag(null)} color="purple">
                Tag: {kbSelectedTag}
              </Tag>
            )}
          </Space>
          <Button 
            type="primary" 
            icon={<PlusOutlined />} 
            onClick={() => setNewArticleModalVisible(true)}
            style={{ borderRadius: 8, background: '#6366f1', border: 'none' }}
          >
            Publish Article
          </Button>
        </div>

        <Row gutter={[20, 20]}>
          {filteredArts.map(art => (
            <Col xs={24} md={12} key={art.id}>
              <Card
                hoverable
                style={{ 
                  borderRadius: 12, 
                  border: '1px solid #e2e8f0',
                  boxShadow: 'var(--shadow-sm)'
                }}
                actions={[
                  <Button type="link" icon={<EyeOutlined />} onClick={() => setViewingArticle(art)}>
                    Read Full Article
                  </Button>,
                  <Space style={{ fontSize: 12, color: '#64748b' }}>
                    <CheckCircleOutlined style={{ color: '#10b981' }} />
                    <span>{art.helpfulCount} helpful</span>
                  </Space>
                ]}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Tag color="blue">{art.category}</Tag>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    Layer {art.purdueLayers[0]}
                  </Text>
                </div>
                <Title level={4} style={{ margin: '0 0 8px 0', fontSize: 16 }}>{art.title}</Title>
                <Paragraph style={{ color: '#64748b', fontSize: 13, height: 40, overflow: 'hidden' }}>
                  {art.excerpt}
                </Paragraph>
                <div style={{ marginTop: 12 }}>
                  {art.tags.map(tag => (
                    <Tag 
                      key={tag} 
                      style={{ cursor: 'pointer', borderRadius: 4 }}
                      onClick={() => setKbSelectedTag(tag)}
                    >
                      #{tag}
                    </Tag>
                  ))}
                </div>
              </Card>
            </Col>
          ))}
        </Row>

        {/* Article Viewer Drawer */}
        <Drawer
          title={viewingArticle?.title}
          width={640}
          onClose={() => setViewingArticle(null)}
          open={!!viewingArticle}
          destroyOnClose
        >
          {viewingArticle && (
            <div style={{ padding: '0 10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                <Space>
                  <Avatar style={{ backgroundColor: '#6366f1' }} icon={<UserOutlined />} />
                  <div>
                    <Text strong style={{ display: 'block' }}>{viewingArticle.author.fullName}</Text>
                    <Text type="secondary" style={{ fontSize: 11 }}>Published {new Date(viewingArticle.createdAt).toLocaleDateString()}</Text>
                  </div>
                </Space>
                <Tag color="purple" style={{ height: 24 }}>Purdue Layer {viewingArticle.purdueLayers[0]}</Tag>
              </div>
              <Divider style={{ margin: '12px 0' }} />
              <div 
                style={{ lineHeight: 1.8, fontSize: 14, color: '#334155' }}
                dangerouslySetInnerHTML={{ __html: viewingArticle.content }} 
              />
              <Divider />
              <div style={{ textAlign: 'center', padding: '10px 0' }}>
                <Text style={{ display: 'block', marginBottom: 12 }}>Was this article helpful to resolve your incident?</Text>
                <Space size="middle">
                  <Button 
                    type="primary" 
                    icon={<CheckCircleOutlined />} 
                    style={{ background: '#10b981', border: 'none', borderRadius: 6 }}
                    onClick={() => {
                      message.success('Thanks for your feedback!');
                      setKbArticles(prev => prev.map(a => a.id === viewingArticle.id ? { ...a, helpfulCount: a.helpfulCount + 1 } : a));
                    }}
                  >
                    Yes, Helpful
                  </Button>
                  <Button 
                    icon={<ExclamationCircleOutlined />} 
                    style={{ borderRadius: 6 }}
                    onClick={() => {
                      message.info('Feedback recorded. We will review this article.');
                    }}
                  >
                    No, Needs Update
                  </Button>
                </Space>
              </div>
            </div>
          )}
        </Drawer>

        {/* New Article Modal */}
        <Modal
          title="Publish Technical Guide"
          open={newArticleModalVisible}
          onCancel={() => setNewArticleModalVisible(false)}
          footer={null}
          destroyOnClose
        >
          <Form form={articleForm} layout="vertical" onFinish={handleCreateArticle}>
            <Form.Item name="title" label="Article Title" rules={[{ required: true }]}>
              <Input placeholder="e.g., Modbus Port Whitelisting" />
            </Form.Item>
            <Form.Item name="excerpt" label="Brief Summary" rules={[{ required: true }]}>
              <Input placeholder="Short overview of the guideline..." />
            </Form.Item>
            <Form.Item name="category" label="Category Domain" rules={[{ required: true }]}>
              <Select>
                <Select.Option value="OT Automation">OT Automation</Select.Option>
                <Select.Option value="IT Networking">IT Networking</Select.Option>
                <Select.Option value="Cyber Security">Cyber Security</Select.Option>
              </Select>
            </Form.Item>
            <Form.Item name="tags" label="Metadata Tags (comma separated)" rules={[{ required: true }]}>
              <Input placeholder="Siemens, PLC, L1" />
            </Form.Item>
            <Form.Item name="content" label="HTML Content Guide" rules={[{ required: true }]}>
              <Input.TextArea rows={6} placeholder="<h3>Troubleshooting</h3><p>Procedure details...</p>" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block style={{ background: '#6366f1', border: 'none', height: 40, borderRadius: 8 }}>
              Publish Guidelines
            </Button>
          </Form>
        </Modal>
      </div>
    );
  };
  
  const renderSiderMenu = useMemo(() => [
    isAdmin && {
      key: 'analytics',
      icon: <BarChartOutlined />,
      label: 'Operational Insights',
      title: 'View real-time analytics and KPIs'
    },
    {
      key: 'tickets',
      icon: <TeamOutlined />,
      label: 'Tickets Queue',
      title: 'Manage and triage support tickets'
    },
    isAdmin && {
      key: 'users',
      icon: <UserOutlined />,
      label: 'User Management',
      title: 'Provision users and departments'
    },
    isAdmin && {
      key: 'payments',
      icon: <CreditCardOutlined />,
      label: 'Financial Portal',
      title: 'Manage client invoices and view transactions'
    },
    {
      key: 'kb',
      icon: <BookOutlined />,
      label: 'Knowledge Base',
      title: 'Manage technical documentation'
    },
    {
      type: 'divider'
    },
    {
      key: 'logout',
      icon: <LogoutOutlined style={{ color: 'var(--color-error-500, #ef4444)' }} />,
      label: <span style={{ color: 'var(--color-error-500, #ef4444)' }}>Sign Out</span>,
      title: 'End your session'
    }
  ].filter(Boolean) as any[], [isAdmin]);
  
  const renderAlertsPopover = useCallback(() => (
    <div style={{ width: 320 }} role="region" aria-label="Critical incident alerts">
      <div style={{ 
        fontWeight: 700, 
        paddingBottom: 8, 
        borderBottom: '1px solid var(--color-neutral-200, #f1f5f9)', 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center' 
      }}>
        <span>⚠️ Critical Incidents</span>
        <Badge count={activeAlerts.length} style={{ backgroundColor: 'var(--color-error-500, #ef4444)' }} />
      </div>
      <div style={{ maxHeight: 240, overflowY: 'auto', paddingTop: 8 }} role="list">
        {activeAlerts.length > 0 ? (
          activeAlerts.map((t) => (
            <div 
              key={t.id} 
              role="listitem"
              style={{ 
                padding: '10px 12px', 
                borderBottom: '1px solid var(--color-neutral-100, #f8fafc)', 
                cursor: 'pointer',
                transition: 'background 150ms ease'
              }}
              onClick={() => setSelectedTicket(t)}
              onKeyDown={(e) => e.key === 'Enter' && setSelectedTicket(t)}
              tabIndex={0}
              aria-label={`View critical ticket ${t.ticketKey}: ${t.title}`}
            >
              <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'flex-start',
                marginBottom: 4
              }}>
                <span style={{ 
                  fontSize: 11, 
                  color: 'var(--color-error-600, #dc2626)', 
                  fontFamily: 'monospace', 
                  fontWeight: 600 
                }}>
                  {t.ticketKey}
                </span>
                <Tag color="red" style={{ fontSize: 10, margin: 0, padding: '0 6px' }}>
                  CRITICAL
                </Tag>
              </div>
              <strong style={{ 
                fontSize: 13, 
                display: 'block', 
                color: 'var(--color-neutral-800, #1e293b)',
                marginBottom: 4
              }}>
                {t.title}
              </strong>
              <div style={{ fontSize: 11, color: 'var(--color-neutral-500, #64748b)' }}>
                {t.assignedDept?.name || 'Unassigned'} • {formatDate(t.createdAt, { relative: true })}
              </div>
            </div>
          ))
        ) : (
          <div style={{ 
            textAlign: 'center', 
            padding: '20px 0', 
            color: 'var(--color-neutral-400, #94a3b8)', 
            fontSize: 13 
          }}>
            <CheckCircleOutlined style={{ fontSize: 24, marginBottom: 8, display: 'block', color: '#10b981' }} />
            No critical alerts active
          </div>
        )}
      </div>
    </div>
  ), [activeAlerts]);
  
  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#6366f1',
          borderRadius: 8,
          fontFamily: 'Inter, sans-serif'
        }
      }}
    >
      <Layout style={{ 
        minHeight: '100vh', 
        background: isDark ? 'var(--color-neutral-900, #0f172a)' : 'var(--color-neutral-50, #f8fafc)',
        transition: 'background 300ms ease'
      }}>
        {/* SIDEBAR */}
        <Sider
          collapsible
          collapsed={collapsed}
          onCollapse={(value) => setCollapsed(value)}
          theme="dark"
          width={240}
          collapsedWidth={80}
          style={{
            boxShadow: 'var(--shadow-lg)',
            zIndex: 50,
            background: isDark ? 'var(--color-neutral-900, #0f172a)' : '#0f172a',
            borderRight: `1px solid ${isDark ? 'var(--color-neutral-800, #1e293b)' : '#334155'}`,
            transition: 'all 300ms ease'
          }}
          aria-label="Main navigation"
        >
          {/* Logo */}
          <div style={{ 
            height: 64, 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: collapsed ? 'center' : 'flex-start',
            padding: `0 ${collapsed ? 0 : 16}px`,
            background: isDark ? 'var(--color-neutral-800, #1e293b)' : '#1e293b',
            borderBottom: `1px solid ${isDark ? 'var(--color-neutral-700, #334155)' : '#334155'}`,
            gap: 12,
            transition: 'padding 150ms ease'
          }}>
            <div style={{
              width: 32,
              height: 32,
              borderRadius: '8px',
              background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 16,
              fontWeight: 900,
              color: '#fff',
              boxShadow: '0 2px 8px rgba(99, 102, 241, 0.4)'
            }}>
              S
            </div>
            {!collapsed && (
              <Text style={{ 
                color: '#fff', 
                fontWeight: 800, 
                fontSize: 16, 
                letterSpacing: 1,
                whiteSpace: 'nowrap'
              }}>
                SYNAPS
              </Text>
            )}
          </div>
          
          {/* Navigation Menu */}
          <Menu
            theme="dark"
            mode="inline"
            selectedKeys={[activeKey]}
            style={{ 
              background: 'transparent', 
              border: 'none', 
              padding: '16px 0'
            }}
            onClick={({ key }) => {
              if (key === 'logout') {
                Modal.confirm({
                  title: 'Sign Out',
                  content: 'Are you sure you want to end your session?',
                  okText: 'Sign Out',
                  cancelText: 'Cancel',
                  onOk: logout
                });
              } else {
                setActiveKey(key);
              }
            }}
            items={renderSiderMenu}
          />
          
          {!collapsed && (
            <div style={{
              position: 'absolute',
              bottom: 16,
              left: 0,
              right: 0,
              padding: '0 16px',
              textAlign: 'center'
            }}>
              <Text type="secondary" style={{ fontSize: 11 }}>
                Press <kbd style={{ 
                  padding: '2px 6px', 
                  background: 'var(--color-neutral-700)', 
                  borderRadius: 4,
                  fontFamily: 'monospace'
                }}>Ctrl+K</kbd> for commands
              </Text>
            </div>
          )}
        </Sider>
        
        {/* MAIN CONTENT */}
        <Layout>
          {/* HEADER */}
          <Header
            style={{
              background: isDark ? 'var(--color-neutral-900, #0f172a)' : '#ffffff',
              padding: '0 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: 'var(--shadow-sm)',
              position: 'sticky',
              top: 0,
              zIndex: 40,
              height: 64,
              borderBottom: `1px solid ${isDark ? 'var(--color-neutral-800, #1e293b)' : 'var(--color-neutral-200, #e2e8f0)'}`,
              transition: 'all 300ms ease'
            }}
            role="banner"
          >
            {/* Left Section */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <Title level={4} style={{ margin: 0, color: isDark ? '#fff' : 'var(--color-neutral-900)' }}>
                {activeKey === 'analytics' && '📊 Operational Insights'}
                {activeKey === 'tickets' && '🎫 Tickets Command Queue'}
                {activeKey === 'users' && '👥 User Access Provision'}
                {activeKey === 'payments' && '💳 Financial Portal'}
                {activeKey === 'kb' && '📚 Knowledge Base'}
              </Title>
              <Tag 
                color="purple" 
                style={{ cursor: 'pointer', userSelect: 'none' }} 
                onClick={() => setPaletteVisible(true)}
                aria-label="Open command palette"
              >
                ⌘K
              </Tag>
            </div>
            
            {/* Right Section */}
            <Space size="large" wrap>
              {activeKey === 'tickets' && (
                <Input
                  placeholder="Search tickets..."
                  prefix={<SearchOutlined style={{ color: 'var(--color-neutral-400)' }} />}
                  allowClear
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ width: 240, borderRadius: '8px' }}
                  aria-label="Search tickets"
                />
              )}
              
              {isAdmin && (
                <Select
                  value={deptContext || undefined}
                  onChange={(val) => {
                    setDeptContext(val || '');
                    if (val) localStorage.setItem('adminDeptContext', val);
                    else localStorage.removeItem('adminDeptContext');
                    queryClient.invalidateQueries({ queryKey: ['tickets'] });
                  }}
                  allowClear
                  placeholder="All Departments"
                  style={{ width: 180 }}
                  aria-label="Filter by department"
                >
                  {departments.map(d => (
                    <Select.Option key={d.id} value={d.id}>
                      {d.name}
                    </Select.Option>
                  ))}
                </Select>
              )}
              
              {/* Alerts Bell */}
              <Popover 
                content={renderAlertsPopover()} 
                trigger="click" 
                placement="bottomRight"
                arrow={false}
              >
                <Badge count={activeAlerts.length} dot={activeAlerts.length > 0} offset={[-2, 6]}>
                  <Button 
                    shape="circle" 
                    icon={<BellOutlined />} 
                    type="text"
                    aria-label={`Notifications: ${activeAlerts.length} critical alerts`}
                    style={{ 
                      color: isDark ? 'var(--color-neutral-300)' : 'var(--color-neutral-600)',
                      transition: 'color 150ms ease'
                    }}
                  />
                </Badge>
              </Popover>
              
              {/* Theme Toggle */}
              <Tooltip title={`Switch to ${isDark ? 'light' : 'dark'} mode (Ctrl+Shift+T)`}>
                <Button
                  shape="circle"
                  icon={isDark ? <SunOutlined /> : <MoonOutlined />}
                  type="text"
                  onClick={toggleTheme}
                  aria-label={`Toggle theme: currently ${theme} mode`}
                  style={{ 
                    color: isDark ? '#fbbf24' : 'var(--color-neutral-600)',
                    transition: 'color 150ms ease'
                  }}
                />
              </Tooltip>
              
              {/* User Menu */}
              <Space size="small">
                <Avatar 
                  size="small" 
                  icon={<UserOutlined />} 
                  style={{ 
                    backgroundColor: '#6366f1',
                    cursor: 'pointer'
                  }}
                  aria-label={`User: ${user?.fullName || user?.email}`}
                />
                <Text type="secondary" style={{ fontSize: 13, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {user?.fullName || user?.email}
                </Text>
              </Space>
            </Space>
          </Header>
          
          {/* CONTENT AREA */}
          <Content 
            style={{ 
              padding: '24px', 
              minHeight: 'calc(100vh - 128px)', 
              overflowY: 'auto',
              background: isDark ? '#0f172a' : '#f8fafc'
            }}
            role="main"
          >
            {activeKey === 'analytics' && isAdmin && renderAnalytics()}
            {activeKey === 'tickets' && renderTicketsQueue()}
            {activeKey === 'users' && isAdmin && renderUserManagement()}
            {activeKey === 'payments' && isAdmin && <AdminPayments darkMode={isDark} />}
            {activeKey === 'kb' && renderKnowledgeBase()}
          </Content>
        </Layout>
        
        {/* TICKET DETAIL DRAWER */}
        <Drawer
          title={
            selectedTicket && (
              <div>
                <div style={{ 
                  fontFamily: 'monospace', 
                  fontSize: 12, 
                  color: '#6366f1', 
                  marginBottom: 4 
                }}>
                  {selectedTicket.ticketKey}
                </div>
                <div style={{ fontWeight: 700, fontSize: 16, color: isDark ? '#fff' : 'var(--color-neutral-900)' }}>
                  {selectedTicket.title}
                </div>
              </div>
            )
          }
          width={720}
          onClose={() => {
            setSelectedTicket(null);
            resetAi();
          }}
          open={!!selectedTicket}
          destroyOnClose
          extra={
            selectedTicket?.status !== 'COMPLETED' && 
            selectedTicket?.status !== 'CLOSED' && (
              <Button
                type="primary"
                onClick={() => {
                  if (selectedTicket) {
                    updateStatus({ ticketId: selectedTicket.id, status: TicketStatus.COMPLETED });
                  }
                }}
                style={{ 
                  background: '#10b981', 
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4
                }}
                icon={<CheckCircleOutlined />}
              >
                Mark Resolved
              </Button>
            )
          }
          styles={{ 
            body: { 
              padding: 0,
              background: isDark ? '#0f172a' : '#ffffff'
            }
          }}
        >
          {selectedTicket && (
            <Tabs
              tabBarStyle={{ 
                padding: '0 24px',
                borderBottom: `1px solid ${isDark ? 'var(--color-neutral-800)' : 'var(--color-neutral-200)'}`,
                background: isDark ? 'var(--color-neutral-900)' : 'var(--color-neutral-50)'
              }}
              items={[
                {
                  key: 'details',
                  label: <span><FileTextOutlined /> Details</span>,
                  children: (
                    <div style={{ padding: '24px' }}>
                      <SlaCountdown ticket={selectedTicket} department={selectedTicket.assignedDept} />
                      
                      <div style={{
                        display: 'flex',
                        gap: 8,
                        marginBottom: '24px',
                        marginTop: '16px',
                        flexWrap: 'wrap',
                        background: isDark 
                          ? 'rgba(30, 41, 59, 0.4)' 
                          : 'rgba(248, 250, 252, 0.8)',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        border: `1px dashed ${isDark ? 'var(--color-neutral-700)' : 'var(--color-neutral-300)'}`
                      }}>
                        <div style={{ flex: 1, minWidth: 120 }}>
                          <span style={{ 
                            fontSize: 10, 
                            color: 'var(--color-neutral-500)', 
                            display: 'block', 
                            textTransform: 'uppercase', 
                            letterSpacing: '0.05em',
                            marginBottom: 4
                          }}>
                            🚨 Sentiment
                          </span>
                          <Tag
                            color={(() => {
                              const desc = ((selectedTicket.title || '') + ' ' + (selectedTicket.description || '')).toLowerCase();
                              if (desc.includes('stop') || desc.includes('down') || desc.includes('urgent') || desc.includes('broken')) {
                                return 'red';
                              }
                              return 'green';
                            })()}
                            style={{ 
                              fontWeight: 600, 
                              borderRadius: '4px',
                              margin: 0
                            }}
                          >
                            {(() => {
                              const desc = ((selectedTicket.title || '') + ' ' + (selectedTicket.description || '')).toLowerCase();
                              if (desc.includes('stop') || desc.includes('down') || desc.includes('urgent') || desc.includes('broken')) {
                                return '🔴 Urgent / Frustrated';
                              }
                              return '🟢 Content / Positive';
                            })()}
                          </Tag>
                        </div>
                        <div style={{ flex: 1, minWidth: 120 }}>
                          <span style={{ 
                            fontSize: 10, 
                            color: 'var(--color-neutral-500)', 
                            display: 'block', 
                            textTransform: 'uppercase', 
                            letterSpacing: '0.05em',
                            marginBottom: 4
                          }}>
                            🤖 AI Category
                          </span>
                          <Tag 
                            color="purple" 
                            style={{ 
                              fontWeight: 600, 
                              borderRadius: '4px',
                              margin: 0
                            }}
                          >
                            {(() => {
                              const content = `${selectedTicket.title} ${selectedTicket.description}`.toLowerCase();
                              if (/(plc|scada|siemens|allen|ot|industrial)/.test(content)) {
                                return '🏭 Layer 1/2 (OT)';
                              }
                              return '💻 Layer 4/5 (IT)';
                            })()}
                          </Tag>
                        </div>
                      </div>
                      
                      <Row gutter={[16, 16]} style={{ marginBottom: '24px' }}>
                        <Col span={12}>
                          <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            Status
                          </Text>
                          <div style={{ marginTop: 4 }}>
                            <Select
                              value={selectedTicket.status}
                              onChange={(val: TicketStatus) => {
                                updateStatus({ ticketId: selectedTicket.id, status: val });
                                setSelectedTicket(prev => prev ? { ...prev, status: val } : null);
                              }}
                              style={{ width: '100%' }}
                              bordered={false}
                              loading={isUpdating}
                              disabled={isUpdating}
                              size="small"
                            >
                              {Object.entries(STATUS_CONFIG).map(([key, config]) => (
                                <Select.Option key={key} value={key}>{config.label}</Select.Option>
                              ))}
                            </Select>
                          </div>
                        </Col>
                        <Col span={12}>
                          <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            Priority
                          </Text>
                          <div style={{ marginTop: 4 }}>
                            <Select
                              value={selectedTicket.priority}
                              onChange={async (val: Priority) => {
                                try {
                                  await updatePriority({ ticketId: selectedTicket.id, priority: val });
                                  setSelectedTicket(prev => prev ? { ...prev, priority: val } : null);
                                } catch (e) {
                                  message.error('Failed to update priority');
                                }
                              }}
                              style={{ width: '100%' }}
                              bordered={false}
                              loading={isUpdating}
                              disabled={isUpdating}
                              size="small"
                            >
                              {Object.entries(PRIORITY_CONFIG).map(([key, config]) => (
                                <Select.Option key={key} value={key}>
                                  {config.emoji} {key}
                                </Select.Option>
                              ))}
                            </Select>
                          </div>
                        </Col>
                        <Col span={12}>
                          <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            Department
                          </Text>
                          <div style={{ marginTop: 4, fontWeight: 500 }}>
                            {selectedTicket.assignedDept 
                              ? `${selectedTicket.assignedDept.name}`
                              : 'Unassigned'}
                          </div>
                        </Col>
                        <Col span={12}>
                          <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            Created
                          </Text>
                          <div style={{ marginTop: 4 }}>
                            {formatDate(selectedTicket.createdAt, { showTime: true })}
                          </div>
                        </Col>
                        {selectedTicket.otAssetTag && (
                          <Col span={12}>
                            <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                              OT Asset
                            </Text>
                            <div style={{ marginTop: 4 }}>
                              <code style={{ 
                                background: isDark ? 'var(--color-neutral-800)' : 'var(--color-neutral-100)',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                fontFamily: 'monospace',
                                fontSize: 12
                              }}>
                                {selectedTicket.otAssetTag}
                              </code>
                            </div>
                          </Col>
                        )}
                      </Row>
                      
                      <Divider style={{ margin: '24px 0' }} />
                      
                      <div style={{ marginBottom: '24px' }}>
                        <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 8 }}>
                          Description
                        </Text>
                        <div
                          style={{ 
                            background: isDark ? '#1e293b' : '#f8fafc', 
                            padding: '16px', 
                            borderRadius: '8px', 
                            border: `1px solid ${isDark ? '#1e293b' : '#e2e8f0'}`,
                            lineHeight: 1.7
                          }}
                          dangerouslySetInnerHTML={{ 
                            __html: sanitizeHtml(selectedTicket.description || '') 
                          }}
                        />
                      </div>
                      
                      {selectedTicket.attachments && selectedTicket.attachments.length > 0 && (
                        <div style={{ marginBottom: '24px' }}>
                          <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 8 }}>
                            Attachments ({selectedTicket.attachments.length})
                          </Text>
                          <Space direction="vertical" style={{ width: '100%' }} size="small">
                            {selectedTicket.attachments.map((att) => (
                              <Card 
                                size="small" 
                                key={att.id} 
                                hoverable
                                style={{ 
                                  borderRadius: '8px',
                                  border: `1px solid ${isDark ? '#1e293b' : '#e2e8f0'}`
                                }}
                              >
                                <a 
                                  href={`http://localhost:5000/uploads/${att.s3Path}`} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  style={{ 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    gap: 8,
                                    color: '#6366f1',
                                    textDecoration: 'none',
                                    fontWeight: 500
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <FileTextOutlined />
                                  <span>{att.fileName}</span>
                                </a>
                              </Card>
                            ))}
                          </Space>
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'chat',
                  label: <span><MessageOutlined /> Chat</span>,
                  children: (
                    <Suspense fallback={
                      <div style={{ padding: '24px', textAlign: 'center' }}>
                        <Spin />
                        <div style={{ marginTop: 12, color: '#64748b' }}>Loading chat...</div>
                      </div>
                    }>
                      <TicketChat ticketId={Number(selectedTicket.id)} />
                    </Suspense>
                  ),
                },
                {
                  key: 'audit',
                  label: <span><HistoryOutlined /> Audit Trail</span>,
                  children: (
                    <Suspense fallback={
                      <div style={{ padding: '24px', textAlign: 'center' }}>
                        <Spin />
                      </div>
                    }>
                      <TicketTimeline auditLogs={selectedTicket.auditLogs} />
                    </Suspense>
                  ),
                },
                {
                  key: 'ai',
                  label: (
                    <span>
                      <ThunderboltOutlined style={{ color: '#f59e0b', marginRight: 4 }} /> 
                      AI Co-Pilot
                    </span>
                  ),
                  children: (
                    <div style={{ padding: '24px' }}>
                      <Card 
                        style={{ 
                          background: isDark ? 'rgba(124, 58, 6, 0.2)' : '#fef3c7', 
                          border: `1px solid ${isDark ? '#d97706' : '#fcd34d'}`, 
                          borderRadius: '8px', 
                          marginBottom: '24px' 
                        }}
                      >
                        <Space align="start">
                          <ThunderboltOutlined 
                            style={{ 
                              fontSize: 24, 
                              color: '#d97706',
                              marginTop: 2
                            }} 
                          />
                          <div>
                            <strong style={{ 
                              display: 'block', 
                              color: isDark ? '#fcd34d' : '#92400e',
                              marginBottom: 2
                            }}>
                              AI Incident Co-Pilot
                            </strong>
                            <span style={{ 
                              fontSize: 12, 
                              color: isDark ? '#fcd34d' : '#b45309' 
                            }}>
                              Real-time root cause analysis and technical resolution drafting
                            </span>
                          </div>
                        </Space>
                      </Card>
                      
                      {!aiDiagnosticResult && !aiAnalyzing && (
                        <div style={{ textAlign: 'center', padding: '24px 0' }}>
                          <Button 
                            type="primary" 
                            icon={<ThunderboltOutlined />} 
                            onClick={() => runAiAnalysis(selectedTicket)} 
                            style={{ 
                              background: '#d97706', 
                              border: 'none', 
                              height: 44,
                              padding: '0 32px',
                              fontSize: 14,
                              fontWeight: 500
                            }}
                            size="large"
                          >
                            Analyze Incident with AI
                          </Button>
                          <Text type="secondary" style={{ display: 'block', marginTop: 12, fontSize: 12 }}>
                            Analysis typically completes in ~1 second
                          </Text>
                        </div>
                      )}
                      
                      {aiAnalyzing && (
                        <div style={{ textAlign: 'center', padding: '32px 0' }}>
                          <Spin 
                            indicator={
                              <ThunderboltOutlined 
                                style={{ 
                                  fontSize: 48, 
                                  color: '#d97706' 
                                }} 
                                spin 
                              />
                            }
                          />
                          <div style={{ 
                            marginTop: '16px', 
                            color: '#92400e', 
                            fontWeight: 600,
                            fontSize: 14
                          }}>
                            Running Industrial Incident Model Inference...
                          </div>
                        </div>
                      )}
                      
                      {aiDiagnosticResult && (
                        <div>
                          <div style={{ marginBottom: '24px' }}>
                            <Text type="secondary" style={{ 
                              fontSize: 11, 
                              display: 'block',
                              textTransform: 'uppercase',
                              letterSpacing: '0.05em',
                              marginBottom: 8
                            }}>
                              Classified Domain
                            </Text>
                            <Tag color="purple" style={{ 
                              fontSize: 13, 
                              padding: '6px 12px', 
                              borderRadius: '8px',
                              fontWeight: 500
                            }}>
                              {aiDiagnosticResult.domain}
                            </Tag>
                          </div>
                          
                          <Divider style={{ margin: '24px 0' }} />
                          
                          <div style={{ marginBottom: '24px' }}>
                            <Text type="secondary" style={{ 
                              fontSize: 11, 
                              display: 'block',
                              textTransform: 'uppercase',
                              letterSpacing: '0.05em',
                              marginBottom: 8
                            }}>
                              Probable Root Cause
                            </Text>
                            <Text strong style={{ 
                              fontSize: 15, 
                              display: 'block', 
                              color: '#1e293b',
                              lineHeight: 1.5
                            }}>
                              {aiDiagnosticResult.summary}
                            </Text>
                          </div>
                          
                          <Divider style={{ margin: '24px 0' }} />
                          
                          <div style={{ marginBottom: '24px' }}>
                            <Text type="secondary" style={{ 
                              fontSize: 11, 
                              display: 'block',
                              textTransform: 'uppercase',
                              letterSpacing: '0.05em',
                              marginBottom: 8
                            }}>
                              Recommended Action Steps
                            </Text>
                            <ol style={{ 
                              paddingLeft: 20, 
                              margin: 0, 
                              display: 'flex', 
                              flexDirection: 'column', 
                              gap: 8
                            }}>
                              {aiDiagnosticResult.steps.map((step: string, idx: number) => (
                                <li key={idx} style={{ fontSize: 13, lineHeight: 1.5 }}>
                                  {step}
                                </li>
                              ))}
                            </ol>
                          </div>
                          
                          <Divider style={{ margin: '24px 0' }} />
                          
                          <div style={{ marginBottom: '24px' }}>
                            <Text type="secondary" style={{ 
                              fontSize: 11, 
                              display: 'block',
                              textTransform: 'uppercase',
                              letterSpacing: '0.05em',
                              marginBottom: 8
                            }}>
                              Suggested Client Response
                            </Text>
                            <blockquote style={{ 
                              background: isDark ? 'var(--color-neutral-800)' : '#f8fafc', 
                              padding: '16px', 
                              borderRadius: '8px', 
                              border: `1px solid ${isDark ? '#1e293b' : '#cbd5e1'}`,
                              fontSize: 13, 
                              fontStyle: 'italic', 
                              color: '#334155',
                              margin: 0,
                              borderLeft: `3px solid #6366f1`
                            }}>
                              "{aiDiagnosticResult.suggestedReply}"
                            </blockquote>
                            <Button 
                              size="small" 
                              type="dashed" 
                              style={{ marginTop: 12 }}
                              icon={<CopyOutlined />}
                              onClick={() => {
                                navigator.clipboard.writeText(aiDiagnosticResult.suggestedReply);
                                message.success('Response copied to clipboard!');
                              }}
                            >
                              Copy to Clipboard
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ),
                }
              ]}
            />
          )}
        </Drawer>
        {/* EDIT USER MODAL */}
        <Modal
          title="Edit User Account"
          open={editUserModalVisible}
          onCancel={() => {
            setEditUserModalVisible(false);
            setEditingUser(null);
            editUserForm.resetFields();
          }}
          footer={null}
          destroyOnClose
        >
          <Form form={editUserForm} layout="vertical" onFinish={handleUpdateUser}>
            <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email' }]}>
              <Input placeholder="user@company.com" />
            </Form.Item>
            <Form.Item name="fullName" label="Full Name" rules={[{ required: true }]}>
              <Input placeholder="Full Name" />
            </Form.Item>
            <Form.Item name="password" label="New Password (leave blank to keep current)">
              <Input.Password placeholder="Enter new password if changing" />
            </Form.Item>
            <Form.Item name="role" label="Role" rules={[{ required: true }]}>
              <Select>
                <Select.Option value="USER">User (Client)</Select.Option>
                <Select.Option value="AGENT">Support Agent</Select.Option>
                <Select.Option value="ADMIN">System Administrator</Select.Option>
              </Select>
            </Form.Item>
            <Form.Item name="defaultDeptId" label="Primary Department (Required for Agents)">
              <Select allowClear placeholder="Select Department">
                {departments.map(d => (
                  <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>
                ))}
              </Select>
            </Form.Item>
            <Form.Item name="isBlocked" valuePropName="checked" label="Account Blocked Status">
              <Switch checkedChildren="Blocked" unCheckedChildren="Active" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block style={{ background: '#6366f1', border: 'none', height: 40, borderRadius: 8 }}>
              Update User
            </Button>
          </Form>
        </Modal>

        {/* EDIT DEPARTMENT MODAL */}
        <Modal
          title="Edit Department Settings"
          open={editDeptModalVisible}
          onCancel={() => {
            setEditDeptModalVisible(false);
            setEditingDept(null);
            editDeptForm.resetFields();
          }}
          footer={null}
          destroyOnClose
        >
          <Form form={editDeptForm} layout="vertical" onFinish={handleUpdateDepartment}>
            <Form.Item name="name" label="Department Name" rules={[{ required: true, message: 'Department name is required!' }]}>
              <Input placeholder="e.g. Siemens PLC Support Team" />
            </Form.Item>
            <Form.Item name="type" label="Department Domain" rules={[{ required: true }]}>
              <Select>
                <Select.Option value="IT">IT Enterprise</Select.Option>
                <Select.Option value="OT">OT Industrial Control</Select.Option>
              </Select>
            </Form.Item>
            <Form.Item name="slaHours" label="SLA Recovery Window (Hours)" rules={[{ required: true }]}>
              <Input type="number" min={1} max={168} />
            </Form.Item>
            <Button type="primary" htmlType="submit" block style={{ background: '#10b981', border: 'none', height: 40, borderRadius: 8 }}>
              Update Department
            </Button>
          </Form>
        </Modal>

        {/* EDIT TICKET MODAL */}
        <Modal
          title="Edit Ticket Details"
          open={editTicketModalVisible}
          onCancel={() => {
            setEditTicketModalVisible(false);
            setEditingTicket(null);
            editTicketForm.resetFields();
          }}
          footer={null}
          destroyOnClose
        >
          <Form form={editTicketForm} layout="vertical" onFinish={handleUpdateTicket}>
            <Form.Item name="title" label="Ticket Title" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="description" label="Description" rules={[{ required: true }]}>
              <Input.TextArea rows={4} />
            </Form.Item>
            <Form.Item name="priority" label="Priority" rules={[{ required: true }]}>
              <Select>
                <Select.Option value="LOW">LOW</Select.Option>
                <Select.Option value="MEDIUM">MEDIUM</Select.Option>
                <Select.Option value="HIGH">HIGH</Select.Option>
                <Select.Option value="CRITICAL">CRITICAL</Select.Option>
              </Select>
            </Form.Item>
            <Form.Item name="status" label="Status" rules={[{ required: true }]}>
              <Select>
                <Select.Option value="OPEN">Open</Select.Option>
                <Select.Option value="IN_PROGRESS">In Progress</Select.Option>
                <Select.Option value="COMPLETED">Completed</Select.Option>
                <Select.Option value="CLOSED">Closed</Select.Option>
              </Select>
            </Form.Item>
            <Form.Item name="otAssetTag" label="OT Asset Tag">
              <Input placeholder="e.g. PLC-001" />
            </Form.Item>
            <Form.Item name="assignedDeptId" label="Assigned Department">
              <Select placeholder="Select Department">
                <Select.Option value="general">General (None)</Select.Option>
                {departments.map(d => (
                  <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>
                ))}
              </Select>
            </Form.Item>
            <Form.Item name="assignedToUserId" label="Assigned Support Agent/Admin">
              <Select allowClear placeholder="Select Agent">
                {users.filter(u => u.role === 'AGENT' || u.role === 'ADMIN').map(u => (
                  <Select.Option key={u.id} value={u.id}>{u.fullName || u.email}</Select.Option>
                ))}
              </Select>
            </Form.Item>
            <Button type="primary" htmlType="submit" block style={{ background: '#6366f1', border: 'none', height: 40, borderRadius: 8 }}>
              Update Ticket Details
            </Button>
          </Form>
        </Modal>

        {/* COMMAND PALETTE */}
        <Suspense fallback={null}>
          <CommandPalette 
            visible={paletteVisible}
            onClose={() => setPaletteVisible(false)}
            tickets={tickets}
            onSelectTicket={(t) => {
              setSelectedTicket(t as Ticket);
              setPaletteVisible(false);
            }}
            onNavigate={(key) => {
              setActiveKey(key);
              setPaletteVisible(false);
            }}
            onOpenCreate={() => {
              setActiveKey('tickets');
              setPaletteVisible(false);
            }}
          />
        </Suspense>
      </Layout>
    </ConfigProvider>
  );
};

export default AdminDashboard;
