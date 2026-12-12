import { Router } from 'express';
import { prisma } from '../utils/prisma';
import { authMiddleware } from '../middleware/auth';
import { auditDenial, auditSuccess } from '../utils/accessLog';
import { PERMISSIONS, Resource, Action, Role } from '../../shared/rbac';

const router = Router();
const prismaClient = prisma as any;

const ALLOWED_CURRENCIES = new Set(['DZD', 'USD', 'EUR', 'GBP']);
const paymentIdempotencyCache = new Map<string, any>();

function toCents(amount: number): number {
  return Math.round(Number(amount) * 100);
}

function fromCents(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

const hasInvoiceReadAccess = (role: string) => {
  if (role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'COMPANY_ADMIN') return true;
  const perms = PERMISSIONS[role as Role]?.[Resource.INVOICE] || [];
  return perms.includes(Action.READ);
};

// Helper to check if role has global financial view privileges
const hasGlobalFinanceAccess = (role: string) =>
  ['SUPER_ADMIN', 'ADMIN', 'FINANCE', 'AUDITOR', 'COMPANY_ADMIN'].includes(role);

// Helper to check if role can manage (create/update) invoices
const canManageFinance = (role: string) =>
  ['SUPER_ADMIN', 'ADMIN', 'FINANCE', 'COMPANY_ADMIN'].includes(role);

// 1. Get Invoices list (filtered by role)
router.get('/invoices', authMiddleware, async (req: any, res) => {
  try {
    const user = req.user;
    const userRole = user.role;

    if (!hasInvoiceReadAccess(userRole)) {
      auditDenial(user, 'INVOICE', 'read', req, null, `Role ${userRole} has no invoice access`);
      return res.status(403).json({ error: 'FORBIDDEN: Your role has no permission on financial invoices' });
    }

    // Cross-organization query denial for Client roles
    if (req.query.orgId && ['CLIENT_USER', 'CLIENT_ADMIN', 'CUSTOMER_USER', 'CUSTOMER_ADMIN'].includes(userRole)) {
      if (user.organizationId && req.query.orgId !== user.organizationId) {
        auditDenial(user, 'INVOICE', 'read', req, null, 'Cross-organization invoice query forbidden');
        return res.status(403).json({ error: 'FORBIDDEN: Cannot query invoices of other organizations' });
      }
    }

    let invoices;
    if (hasGlobalFinanceAccess(userRole)) {
      invoices = await prismaClient.invoice.findMany({
        include: {
          client: {
            select: {
              id: true,
              email: true,
              fullName: true,
            },
          },
          payments: true,
        },
        orderBy: { createdAt: 'desc' },
      });
    } else if (['CLIENT_ADMIN', 'CUSTOMER_ADMIN'].includes(userRole) && user.organizationId) {
      const orgUsers = await prisma.user.findMany();
      const orgUserIds = orgUsers.filter((u: any) => u.organizationId === user.organizationId).map((u: any) => u.id);

      invoices = await prismaClient.invoice.findMany({
        orderBy: { createdAt: 'desc' },
      });
      invoices = invoices.filter((inv: any) => orgUserIds.includes(inv.clientId) || inv.clientId === user.id);
    } else {
      invoices = await prismaClient.invoice.findMany({
        where: { clientId: user.id },
        include: {
          client: {
            select: {
              id: true,
              email: true,
              fullName: true,
            },
          },
          payments: true,
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    res.json(invoices);
  } catch (error: any) {
    console.error('Error fetching invoices:', error);
    res.status(500).json({ error: 'Failed to fetch invoices: ' + error.message });
  }
});

// 2. Create a new Invoice (ADMIN or FINANCE only)
router.post('/invoices', authMiddleware, async (req: any, res) => {
  try {
    const user = req.user;
    if (!canManageFinance(user.role)) {
      auditDenial(user, 'INVOICE', 'create', req, null, 'Only Administrators or Finance can create invoices');
      return res.status(403).json({ error: 'Access denied. Administrators and Finance officers only.' });
    }

    const { amount, clientId, dueDate, currency, description } = req.body;

    if (!amount || !clientId || !dueDate) {
      return res.status(400).json({ error: 'Amount, Client, and Due Date are required.' });
    }

    const parsedAmount = Number(amount);
    const amountCents = toCents(parsedAmount);
    if (!Number.isFinite(parsedAmount) || amountCents <= 0) {
      return res.status(400).json({ error: 'Amount must be a positive number.' });
    }

    const safeCurrency = String(currency || 'DZD').toUpperCase();
    if (!ALLOWED_CURRENCIES.has(safeCurrency)) {
      return res.status(400).json({ error: `VALIDATION_ERROR: Unsupported currency '${safeCurrency}'` });
    }

    const targetClient = await prisma.user.findUnique({ where: { id: clientId } });
    if (!targetClient) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Referenced client account not found' });
    }

    const parsedDue = new Date(dueDate);
    if (Number.isNaN(parsedDue.getTime())) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Invalid dueDate' });
    }

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randPart = Math.floor(1000 + Math.random() * 9000);
    const invoiceNumber = `INV-${dateStr}-${randPart}`;

    const invoice = await prismaClient.invoice.create({
      data: {
        invoiceNumber,
        amount: fromCents(amountCents),
        currency: safeCurrency,
        clientId,
        dueDate: parsedDue,
        status: 'PENDING',
        description: description ? String(description).trim() : '',
      },
      include: {
        client: true,
      },
    });

    auditSuccess(user, 'INVOICE', 'create', req, invoice.id);
    res.status(201).json(invoice);
  } catch (error: any) {
    console.error('Error creating invoice:', error);
    res.status(500).json({ error: 'Failed to create invoice: ' + error.message });
  }
});

// 3. Submit Payment Proof (CLIENT for their own invoice, or FINANCE/ADMIN)
router.post('/invoices/:id/pay', authMiddleware, async (req: any, res) => {
  try {
    const invoiceId = req.params.id;
    const { amount, method, proofImage } = req.body;
    const user = req.user;

    const idempotencyKeyHeader = req.headers['idempotency-key'];
    const idempotencyKey = typeof idempotencyKeyHeader === 'string' && idempotencyKeyHeader.trim()
      ? `${user.id}:${invoiceId}:${idempotencyKeyHeader.trim()}`
      : null;
    if (idempotencyKey && paymentIdempotencyCache.has(idempotencyKey)) {
      return res.status(200).json(paymentIdempotencyCache.get(idempotencyKey));
    }

    if (!amount || !method) {
      return res.status(400).json({ error: 'Amount and Payment Method are required.' });
    }

    const parsedAmount = Number(amount);
    const paymentCents = toCents(parsedAmount);
    if (!Number.isFinite(parsedAmount) || paymentCents <= 0) {
      return res.status(400).json({ error: 'Payment amount must be positive.' });
    }

    const invoice = await prismaClient.invoice.findUnique({
      where: { id: invoiceId },
    });

    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found.' });
    }

    const isGlobal = canManageFinance(user.role);
    const isOwner = invoice.clientId === user.id;
    let isOrgAdminOwner = false;
    if (['CLIENT_ADMIN', 'CUSTOMER_ADMIN'].includes(user.role) && user.organizationId) {
      const invClient = await prisma.user.findUnique({ where: { id: invoice.clientId } });
      if (invClient?.organizationId === user.organizationId) {
        isOrgAdminOwner = true;
      }
    }
    if (!isGlobal && !isOwner && !isOrgAdminOwner) {
      auditDenial(user, 'PAYMENT', 'create', req, invoiceId, 'Unauthorized payment attempt for another invoice');
      return res.status(403).json({ error: 'Access denied. You can only pay invoices belonging to your account or organization.' });
    }

    if (invoice.status === 'PAID') {
      return res.status(409).json({ error: 'INVOICE_ALREADY_PAID: This invoice has already been settled in full.' });
    }

    const existingPayments = await prismaClient.payment.findMany({ where: { invoiceId } });
    const alreadyPaidCents = existingPayments.reduce((sum: number, p: any) => sum + toCents(p.amount), 0);
    const invoiceCents = toCents(invoice.amount);
    const remainingCents = Math.max(0, invoiceCents - alreadyPaidCents);
    if (paymentCents > remainingCents) {
      return res.status(400).json({
        error: `OVERPAYMENT_NOT_ALLOWED: Payment (${fromCents(paymentCents)}) exceeds remaining balance (${fromCents(remainingCents)}).`,
      });
    }

    const payment = await prismaClient.payment.create({
      data: {
        invoiceId,
        amount: fromCents(paymentCents),
        method,
        proofImage: proofImage || null,
        paidAt: new Date(),
      },
    });

    const totalPaidCents = alreadyPaidCents + paymentCents;
    const totalPaid = fromCents(totalPaidCents);

    if (totalPaidCents >= invoiceCents) {
      await prismaClient.invoice.update({
        where: { id: invoiceId },
        data: { status: 'PAID' },
      });
    }

    const io = req.app.get('io');
    if (io) {
      io.to('finance:payments').emit('payment:received', { invoiceId, payment, totalPaid });
    }

    auditSuccess(user, 'PAYMENT', 'create', req, payment.id);
    const responsePayload = { payment, totalPaid, remainingBalance: fromCents(Math.max(0, invoiceCents - totalPaidCents)), success: true };
    if (idempotencyKey) {
      paymentIdempotencyCache.set(idempotencyKey, responsePayload);
    }
    res.status(201).json(responsePayload);
  } catch (error: any) {
    console.error('Error processing payment:', error);
    res.status(500).json({ error: 'Failed to submit payment: ' + error.message });
  }
});

// 4. Mark Invoice as PAID manually or approve (ADMIN or FINANCE only)
router.patch('/invoices/:id/status', authMiddleware, async (req: any, res) => {
  try {
    const user = req.user;
    if (!canManageFinance(user.role)) {
      auditDenial(user, 'INVOICE', 'approve', req, req.params.id, 'Only Administrators or Finance can approve/update invoice status');
      return res.status(403).json({ error: 'Access denied. Administrators and Finance officers only.' });
    }

    const invoiceId = req.params.id;
    const { status } = req.body; // PAID, PENDING, OVERDUE

    if (!status || !['PAID', 'PENDING', 'OVERDUE'].includes(status)) {
      return res.status(400).json({ error: 'Valid status (PAID, PENDING, OVERDUE) is required.' });
    }

    const updatedInvoice = await prismaClient.invoice.update({
      where: { id: invoiceId },
      data: { status },
      include: {
        client: true,
        payments: true,
      },
    });

    auditSuccess(user, 'INVOICE', 'update', req, invoiceId);
    res.json(updatedInvoice);
  } catch (error: any) {
    console.error('Error updating invoice status:', error);
    res.status(500).json({ error: 'Failed to update status: ' + error.message });
  }
});

// 5. Get Payment statistics (FINANCE, ADMIN, AUDITOR global stats or CLIENT own/org stats)
router.get('/stats', authMiddleware, async (req: any, res) => {
  try {
    const user = req.user;
    const userId = user.id;
    const userRole = user.role;

    if (!hasInvoiceReadAccess(userRole)) {
      auditDenial(user, 'INVOICE', 'read', req, null, `Role ${userRole} cannot access financial statistics`);
      return res.status(403).json({ error: 'FORBIDDEN: Your role has no access to financial statistics' });
    }

    let invoices: any[];
    if (hasGlobalFinanceAccess(userRole)) {
      invoices = await prismaClient.invoice.findMany();
    } else if (['CLIENT_ADMIN', 'CUSTOMER_ADMIN'].includes(userRole) && user.organizationId) {
      const orgUsers = await prisma.user.findMany();
      const orgUserIds = orgUsers.filter((u: any) => u.organizationId === user.organizationId).map((u: any) => u.id);
      const all = await prismaClient.invoice.findMany();
      invoices = all.filter((inv: any) => orgUserIds.includes(inv.clientId) || inv.clientId === userId);
    } else {
      invoices = await prismaClient.invoice.findMany({
        where: { clientId: userId },
      });
    }

    const totalInvoices = invoices.length;
    const byCurrencyCents: Record<string, { totalInvoices: number; totalCents: number; paidCents: number; pendingCents: number; overdueCents: number }> = {};

    let totalCentsAll = 0;
    let paidCentsAll = 0;
    let pendingCentsAll = 0;
    let overdueCentsAll = 0;

    for (const inv of invoices) {
      const cur = (inv.currency || 'DZD').toUpperCase();
      if (!byCurrencyCents[cur]) {
        byCurrencyCents[cur] = { totalInvoices: 0, totalCents: 0, paidCents: 0, pendingCents: 0, overdueCents: 0 };
      }
      const cents = toCents(inv.amount || 0);
      byCurrencyCents[cur].totalInvoices += 1;
      byCurrencyCents[cur].totalCents += cents;
      totalCentsAll += cents;

      if (inv.status === 'PAID') {
        byCurrencyCents[cur].paidCents += cents;
        paidCentsAll += cents;
      } else if (inv.status === 'PENDING') {
        byCurrencyCents[cur].pendingCents += cents;
        pendingCentsAll += cents;
      } else if (inv.status === 'OVERDUE') {
        byCurrencyCents[cur].overdueCents += cents;
        overdueCentsAll += cents;
      }
    }

    const byCurrency = Object.fromEntries(
      Object.entries(byCurrencyCents).map(([cur, bucket]) => [
        cur,
        {
          totalInvoices: bucket.totalInvoices,
          totalAmount: fromCents(bucket.totalCents),
          paidAmount: fromCents(bucket.paidCents),
          pendingAmount: fromCents(bucket.pendingCents),
          overdueAmount: fromCents(bucket.overdueCents),
        },
      ])
    );

    const currencies = Object.keys(byCurrency);
    const primaryCurrency = currencies.length === 1 ? currencies[0] : 'MIXED';

    res.json({
      totalInvoices,
      totalAmount: fromCents(totalCentsAll),
      paidAmount: fromCents(paidCentsAll),
      pendingAmount: fromCents(pendingCentsAll),
      overdueAmount: fromCents(overdueCentsAll),
      primaryCurrency,
      byCurrency,
    });
  } catch (error: any) {
    console.error('Error fetching statistics:', error);
    res.status(500).json({ error: 'Failed to fetch statistics: ' + error.message });
  }
});

export default router;
