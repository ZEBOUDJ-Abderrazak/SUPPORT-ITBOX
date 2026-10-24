import { Router } from 'express';
import { prisma } from '../utils/prisma';
import { authMiddleware } from '../middleware/auth';

const router = Router();
const prismaClient = prisma as any;

// Helper to check if role is ADMIN
const isAdmin = (req: any) => req.user?.role === 'ADMIN';

// 1. Get Invoices list (filtered by role)
router.get('/invoices', authMiddleware, async (req: any, res) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.role;

    let invoices;
    if (userRole === 'ADMIN') {
      invoices = await prismaClient.invoice.findMany({
        include: {
          client: {
            select: {
              id: true,
              email: true,
              fullName: true
            }
          },
          payments: true
        },
        orderBy: { createdAt: 'desc' }
      });
    } else {
      invoices = await prismaClient.invoice.findMany({
        where: { clientId: userId },
        include: {
          client: {
            select: {
              id: true,
              email: true,
              fullName: true
            }
          },
          payments: true
        },
        orderBy: { createdAt: 'desc' }
      });
    }

    res.json(invoices);
  } catch (error: any) {
    console.error('Error fetching invoices:', error);
    res.status(500).json({ error: 'Failed to fetch invoices: ' + error.message });
  }
});

// 2. Create a new Invoice (ADMIN only)
router.post('/invoices', authMiddleware, async (req: any, res) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({ error: 'Access denied. Administrators only.' });
    }

    const { amount, clientId, dueDate } = req.body;

    if (!amount || !clientId || !dueDate) {
      return res.status(400).json({ error: 'Amount, Client, and Due Date are required.' });
    }

    // Generate unique invoice number: INV-YYYYMMDD-XXXX
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randPart = Math.floor(1000 + Math.random() * 9000);
    const invoiceNumber = `INV-${dateStr}-${randPart}`;

    const invoice = await prismaClient.invoice.create({
      data: {
        invoiceNumber,
        amount: parseFloat(amount),
        clientId,
        dueDate: new Date(dueDate),
        status: 'PENDING'
      },
      include: {
        client: true
      }
    });

    res.status(201).json(invoice);
  } catch (error: any) {
    console.error('Error creating invoice:', error);
    res.status(500).json({ error: 'Failed to create invoice: ' + error.message });
  }
});

// 3. Submit Payment Proof (CLIENT only, for their own invoice)
router.post('/invoices/:id/pay', authMiddleware, async (req: any, res) => {
  try {
    const invoiceId = req.params.id;
    const { amount, method, proofImage } = req.body;

    if (!amount || !method) {
      return res.status(400).json({ error: 'Amount and Payment Method are required.' });
    }

    const invoice = await prismaClient.invoice.findUnique({
      where: { id: invoiceId }
    });

    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found.' });
    }

    // Security: Clients can only pay their own invoices
    if (req.user.role !== 'ADMIN' && invoice.clientId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied. You can only pay your own invoices.' });
    }

    // Create payment entry
    const payment = await prismaClient.payment.create({
      data: {
        invoiceId,
        amount: parseFloat(amount),
        method,
        proofImage: proofImage || null,
        paidAt: new Date()
      }
    });

    // Auto-update status to PAID if the total payments equal or exceed the invoice amount
    const allPayments = await prismaClient.payment.findMany({
      where: { invoiceId }
    });

    const totalPaid = allPayments.reduce((sum: number, p: any) => sum + p.amount, 0);

    if (totalPaid >= invoice.amount) {
      await prismaClient.invoice.update({
        where: { id: invoiceId },
        data: { status: 'PAID' }
      });
    }

    res.status(201).json({ payment, success: true });
  } catch (error: any) {
    console.error('Error processing payment:', error);
    res.status(500).json({ error: 'Failed to submit payment: ' + error.message });
  }
});

// 4. Mark Invoice as PAID manually (ADMIN only)
router.patch('/invoices/:id/status', authMiddleware, async (req: any, res) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({ error: 'Access denied. Administrators only.' });
    }

    const invoiceId = req.params.id;
    const { status } = req.body; // PAID, PENDING, OVERDUE

    if (!status) {
      return res.status(400).json({ error: 'Status is required.' });
    }

    const updatedInvoice = await prismaClient.invoice.update({
      where: { id: invoiceId },
      data: { status },
      include: {
        client: true,
        payments: true
      }
    });

    res.json(updatedInvoice);
  } catch (error: any) {
    console.error('Error updating invoice status:', error);
    res.status(500).json({ error: 'Failed to update status: ' + error.message });
  }
});

// 5. Get Payment statistics (ADMIN only or CLIENT own stats)
router.get('/stats', authMiddleware, async (req: any, res) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.role;

    let invoices: any[];
    if (userRole === 'ADMIN') {
      invoices = await prismaClient.invoice.findMany();
    } else {
      invoices = await prismaClient.invoice.findMany({
        where: { clientId: userId }
      });
    }

    const totalInvoices = invoices.length;
    const totalAmount = invoices.reduce((sum: number, inv: any) => sum + inv.amount, 0);
    const paidAmount = invoices.filter((inv: any) => inv.status === 'PAID').reduce((sum: number, inv: any) => sum + inv.amount, 0);
    const pendingAmount = invoices.filter((inv: any) => inv.status === 'PENDING').reduce((sum: number, inv: any) => sum + inv.amount, 0);
    const overdueAmount = invoices.filter((inv: any) => inv.status === 'OVERDUE').reduce((sum: number, inv: any) => sum + inv.amount, 0);

    res.json({
      totalInvoices,
      totalAmount,
      paidAmount,
      pendingAmount,
      overdueAmount
    });
  } catch (error: any) {
    console.error('Error fetching statistics:', error);
    res.status(500).json({ error: 'Failed to fetch statistics: ' + error.message });
  }
});

export default router;
