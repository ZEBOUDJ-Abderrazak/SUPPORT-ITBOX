import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { authenticate, authorize, AuthenticatedRequest, Role } from '../middleware/rbac';
import { Resource, Action } from '../../shared/rbac';

const router = Router();
const prismaClient = prisma as any;

router.use(authenticate);

// Get customer organizations (org-scoped for client roles)
router.get('/', authorize(Resource.CUSTOMER, Action.READ), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user;
    let orgs = await prismaClient.organization.findMany();
    if (user.role === Role.CLIENT_ADMIN || user.role === Role.CLIENT_USER) {
      orgs = user.organizationId ? orgs.filter((o: any) => o.id === user.organizationId) : [];
    }
    res.json(orgs);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch organizations: ' + err.message });
  }
});

// Create new customer organization
router.post('/', authorize(Resource.CUSTOMER, Action.CREATE), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { name, industry, address, city, country, primaryContact, email, phone, whatsapp, billingCurrency, slaTier, notes } = req.body || {};
    if (!name || !primaryContact || !email) {
      return res.status(400).json({ error: 'Company Name, Contact Person, and Email are required.' });
    }
    const org = await prismaClient.organization.create({
      data: {
        name,
        industry,
        address,
        city,
        country: country || 'Algeria',
        primaryContact,
        email,
        phone,
        whatsapp,
        billingCurrency: billingCurrency || 'DZD',
        slaTier: slaTier || 'GOLD',
        notes,
      },
    });
    res.status(201).json(org);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create organization: ' + err.message });
  }
});

// Update customer organization
router.put('/:id', authorize(Resource.CUSTOMER, Action.UPDATE), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { name, industry, address, city, country, primaryContact, email, phone, whatsapp, billingCurrency, status, slaTier, notes } = req.body || {};
    const safeData: Record<string, any> = {};
    if (name !== undefined) safeData.name = name;
    if (industry !== undefined) safeData.industry = industry;
    if (address !== undefined) safeData.address = address;
    if (city !== undefined) safeData.city = city;
    if (country !== undefined) safeData.country = country;
    if (primaryContact !== undefined) safeData.primaryContact = primaryContact;
    if (email !== undefined) safeData.email = email;
    if (phone !== undefined) safeData.phone = phone;
    if (whatsapp !== undefined) safeData.whatsapp = whatsapp;
    if (billingCurrency !== undefined) safeData.billingCurrency = billingCurrency;
    if (status !== undefined) safeData.status = status;
    if (slaTier !== undefined) safeData.slaTier = slaTier;
    if (notes !== undefined) safeData.notes = notes;

    const org = await prismaClient.organization.update({
      where: { id },
      data: safeData,
    });
    res.json(org);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update organization: ' + err.message });
  }
});

// Delete customer organization
router.delete('/:id', authorize(Resource.CUSTOMER, Action.DELETE), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    await prismaClient.organization.delete({ where: { id } });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to delete organization: ' + err.message });
  }
});

export default router;
