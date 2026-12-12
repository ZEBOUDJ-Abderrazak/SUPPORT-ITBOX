import { Router } from 'express';
import { prisma } from '../utils/prisma';
import { authenticate, authorize, Role } from '../middleware/rbac';
import { Resource, Action } from '../../shared/rbac';
import { auditDenial } from '../utils/accessLog';

const router = Router();
const prismaClient = prisma as any;

router.use(authenticate);

function extractAllowedAssetFields(body: any) {
  const safe: Record<string, any> = {};
  if (body.assetTag !== undefined) safe.assetTag = String(body.assetTag).trim();
  if (body.name !== undefined) safe.name = String(body.name).trim();
  if (body.type !== undefined) safe.type = String(body.type).trim();
  if (body.status !== undefined) safe.status = String(body.status).trim();
  if (body.serialNumber !== undefined) safe.serialNumber = String(body.serialNumber).trim();
  if (body.ipAddress !== undefined) safe.ipAddress = String(body.ipAddress).trim();
  if (body.location !== undefined) safe.location = String(body.location).trim();
  if (body.organizationId !== undefined) safe.organizationId = body.organizationId ? String(body.organizationId) : null;
  if (body.departmentId !== undefined) safe.departmentId = body.departmentId ? String(body.departmentId) : null;
  if (body.healthScore !== undefined) {
    const score = Number(body.healthScore);
    if (Number.isFinite(score)) safe.healthScore = Math.max(0, Math.min(100, score));
  }
  if (body.warrantyExpiry !== undefined) safe.warrantyExpiry = body.warrantyExpiry;
  if (body.notes !== undefined) safe.notes = String(body.notes);
  return safe;
}

// Get assets (filtered by organization if client)
router.get('/', authorize(Resource.ASSET, Action.READ), async (req: any, res) => {
  try {
    const user = req.user;
    let where: any = {};
    if (user.role === 'CLIENT_ADMIN' || user.role === 'CLIENT_USER' || user.role === 'CUSTOMER_ADMIN' || user.role === 'CUSTOMER_USER' || user.role === 'USER') {
      if (user.organizationId) {
        where.organizationId = user.organizationId;
      } else {
        return res.json([]);
      }
    }
    const assets = await prismaClient.asset.findMany({ where });
    res.json(assets);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch assets: ' + err.message });
  }
});

// Create new asset (strict field allowlist & org verification)
router.post('/', authorize(Resource.ASSET, Action.CREATE), async (req: any, res) => {
  try {
    const user = req.user;
    const safeData = extractAllowedAssetFields(req.body || {});
    if (!safeData.name || !safeData.assetTag) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Asset name and assetTag are required' });
    }
    if (safeData.organizationId) {
      const orgs = await prismaClient.organization.findMany();
      if (!orgs.some((o: any) => o.id === safeData.organizationId)) {
        return res.status(400).json({ error: 'VALIDATION_ERROR: Unknown organizationId' });
      }
    }
    if ((user.role === Role.CLIENT_ADMIN || user.role === Role.CLIENT_USER) && safeData.organizationId !== user.organizationId) {
      auditDenial(user, Resource.ASSET, Action.CREATE, req, null, 'Cross-organization asset creation denied');
      return res.status(403).json({ error: 'OUT_OF_SCOPE: Cannot create asset for another organization' });
    }
    const asset = await prismaClient.asset.create({ data: safeData });
    res.status(201).json(asset);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create asset: ' + err.message });
  }
});

// Update asset (strict field allowlist & ownership verification)
router.put('/:id', authorize(Resource.ASSET, Action.UPDATE), async (req: any, res) => {
  try {
    const user = req.user;
    const { id } = req.params;
    const existingList = await prismaClient.asset.findMany({});
    const existing = existingList.find((a: any) => a.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Asset not found' });
    }
    if ((user.role === Role.CLIENT_ADMIN || user.role === Role.CLIENT_USER) && (!user.organizationId || existing.organizationId !== user.organizationId)) {
      auditDenial(user, Resource.ASSET, Action.UPDATE, req, id, 'Cross-organization asset update denied');
      return res.status(403).json({ error: 'OUT_OF_SCOPE: Cannot update asset outside your organization' });
    }

    const safeData = extractAllowedAssetFields(req.body || {});
    if (safeData.organizationId) {
      const orgs = await prismaClient.organization.findMany();
      if (!orgs.some((o: any) => o.id === safeData.organizationId)) {
        return res.status(400).json({ error: 'VALIDATION_ERROR: Unknown organizationId' });
      }
    }
    const asset = await prismaClient.asset.update({
      where: { id },
      data: safeData,
    });
    res.json(asset);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update asset: ' + err.message });
  }
});

// Delete asset
router.delete('/:id', authorize(Resource.ASSET, Action.DELETE), async (req: any, res) => {
  try {
    const user = req.user;
    const { id } = req.params;
    const existingList = await prismaClient.asset.findMany({});
    const existing = existingList.find((a: any) => a.id === id);
    if (!existing) {
      return res.status(404).json({ error: 'Asset not found' });
    }
    if ((user.role === Role.CLIENT_ADMIN || user.role === Role.CLIENT_USER) && (!user.organizationId || existing.organizationId !== user.organizationId)) {
      auditDenial(user, Resource.ASSET, Action.DELETE, req, id, 'Cross-organization asset deletion denied');
      return res.status(403).json({ error: 'OUT_OF_SCOPE: Cannot delete asset outside your organization' });
    }
    await prismaClient.asset.delete({ where: { id } });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to delete asset: ' + err.message });
  }
});

export default router;
