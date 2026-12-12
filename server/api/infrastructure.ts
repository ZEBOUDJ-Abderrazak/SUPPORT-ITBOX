import { Router, Response } from 'express';
import {
  enterpriseServers,
  enterpriseApplications,
  enterpriseLocations,
} from '../utils/enterpriseData';
import { authenticate, authorize, AuthenticatedRequest, Role } from '../middleware/rbac';
import { Resource, Action } from '../../shared/rbac';
import { auditDenial, auditSuccess } from '../utils/accessLog';

const router = Router();
let servers = [...enterpriseServers];
let applications = [...enterpriseApplications];
let locations = [...enterpriseLocations];

const INTERNAL_INFRA_DENIED_ROLES = new Set<string>([
  Role.CLIENT_USER,
  Role.CLIENT_ADMIN,
  Role.TELEPHONY_OPERATOR,
  Role.FINANCE,
]);

router.use(authenticate);

function rejectExternalInfraRead(req: AuthenticatedRequest, res: Response): boolean {
  const role = req.user?.role;
  if (INTERNAL_INFRA_DENIED_ROLES.has(role)) {
    auditDenial(req.user, Resource.ASSET, Action.READ, req, null, `Role ${role} denied access to internal infrastructure CMDB`);
    res.status(403).json({ error: 'FORBIDDEN: Internal server/application CMDB is restricted to IT Operations' });
    return true;
  }
  return false;
}

// --- SERVERS ---
router.get('/servers', authorize(Resource.ASSET, Action.READ), (req: AuthenticatedRequest, res: Response) => {
  if (rejectExternalInfraRead(req, res)) return;
  res.json(servers);
});

router.post('/servers', authorize(Resource.ASSET, Action.CREATE), (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.body?.hostname) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Hostname is required' });
    }
    const srv = {
      id: `srv-${Date.now()}`,
      hostname: String(req.body.hostname).trim(),
      assetTag: req.body.assetTag || `ITB-SRV-${Math.floor(100 + Math.random() * 900)}`,
      environment: req.body.environment || 'PRODUCTION',
      operatingSystem: req.body.operatingSystem || 'Ubuntu Linux 24.04',
      ipAddress: req.body.ipAddress || '192.168.1.100',
      owner: req.body.owner || req.user.fullName || 'Operations',
      locationId: req.body.locationId || 'loc-01',
      locationName: req.body.locationName || 'Algiers Datacenter & HQ',
      serviceDependencies: Array.isArray(req.body.serviceDependencies) ? req.body.serviceDependencies : [],
      status: req.body.status || 'ONLINE',
      cpuCores: Number(req.body.cpuCores) || 8,
      ramGb: Number(req.body.ramGb) || 32,
      diskTb: Number(req.body.diskTb) || 2.0,
      maintenanceWindow: req.body.maintenanceWindow || 'Sunday 02:00 - 04:00',
      relatedIncidentCount: 0,
    };
    servers.unshift(srv as any);
    auditSuccess(req.user, Resource.ASSET, Action.CREATE, req, srv.id);
    res.status(201).json(srv);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create server: ' + err.message });
  }
});

router.put('/servers/:id', authorize(Resource.ASSET, Action.UPDATE), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const idx = servers.findIndex(s => s.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Server not found' });
    const { hostname, environment, operatingSystem, ipAddress, owner, locationId, locationName, serviceDependencies, status, cpuCores, ramGb, diskTb, maintenanceWindow } = req.body || {};
    const patch: Record<string, any> = {};
    if (hostname !== undefined) patch.hostname = String(hostname).trim();
    if (environment !== undefined) patch.environment = environment;
    if (operatingSystem !== undefined) patch.operatingSystem = operatingSystem;
    if (ipAddress !== undefined) patch.ipAddress = ipAddress;
    if (owner !== undefined) patch.owner = owner;
    if (locationId !== undefined) patch.locationId = locationId;
    if (locationName !== undefined) patch.locationName = locationName;
    if (Array.isArray(serviceDependencies)) patch.serviceDependencies = serviceDependencies;
    if (status !== undefined) patch.status = status;
    if (cpuCores !== undefined) patch.cpuCores = Number(cpuCores);
    if (ramGb !== undefined) patch.ramGb = Number(ramGb);
    if (diskTb !== undefined) patch.diskTb = Number(diskTb);
    if (maintenanceWindow !== undefined) patch.maintenanceWindow = maintenanceWindow;

    servers[idx] = { ...servers[idx], ...patch };
    auditSuccess(req.user, Resource.ASSET, Action.UPDATE, req, id);
    res.json(servers[idx]);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update server: ' + err.message });
  }
});

router.delete('/servers/:id', authorize(Resource.ASSET, Action.DELETE), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    servers = servers.filter(s => s.id !== id);
    auditSuccess(req.user, Resource.ASSET, Action.DELETE, req, id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to delete server: ' + err.message });
  }
});

// --- APPLICATIONS ---
router.get('/applications', authorize(Resource.ASSET, Action.READ), (req: AuthenticatedRequest, res: Response) => {
  if (rejectExternalInfraRead(req, res)) return;
  res.json(applications);
});

router.post('/applications', authorize(Resource.ASSET, Action.CREATE), (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.body?.name) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Application name is required' });
    }
    const app = {
      id: `app-${Date.now()}`,
      name: String(req.body.name).trim(),
      description: req.body.description || '',
      businessOwner: req.body.businessOwner || 'Operations',
      technicalOwner: req.body.technicalOwner || 'Technical Lead',
      environment: req.body.environment || 'PRODUCTION',
      criticality: req.body.criticality || 'TIER_2_HIGH',
      supportGroupId: req.body.supportGroupId || 'grp-6',
      supportGroupName: req.body.supportGroupName || 'Applications & Enterprise ERP',
      availabilityTarget: Number(req.body.availabilityTarget) || 99.9,
      currentUptime: Number(req.body.currentUptime) || 99.95,
      status: req.body.status || 'OPERATIONAL',
      dependencies: Array.isArray(req.body.dependencies) ? req.body.dependencies : [],
      relatedIncidentCount: 0,
    };
    applications.unshift(app as any);
    auditSuccess(req.user, Resource.ASSET, Action.CREATE, req, app.id);
    res.status(201).json(app);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create application: ' + err.message });
  }
});

router.put('/applications/:id', authorize(Resource.ASSET, Action.UPDATE), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const idx = applications.findIndex(a => a.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Application not found' });
    const { name, description, businessOwner, technicalOwner, environment, criticality, supportGroupId, supportGroupName, availabilityTarget, currentUptime, status, dependencies } = req.body || {};
    const patch: Record<string, any> = {};
    if (name !== undefined) patch.name = String(name).trim();
    if (description !== undefined) patch.description = description;
    if (businessOwner !== undefined) patch.businessOwner = businessOwner;
    if (technicalOwner !== undefined) patch.technicalOwner = technicalOwner;
    if (environment !== undefined) patch.environment = environment;
    if (criticality !== undefined) patch.criticality = criticality;
    if (supportGroupId !== undefined) patch.supportGroupId = supportGroupId;
    if (supportGroupName !== undefined) patch.supportGroupName = supportGroupName;
    if (availabilityTarget !== undefined) patch.availabilityTarget = Number(availabilityTarget);
    if (currentUptime !== undefined) patch.currentUptime = Number(currentUptime);
    if (status !== undefined) patch.status = status;
    if (Array.isArray(dependencies)) patch.dependencies = dependencies;

    applications[idx] = { ...applications[idx], ...patch };
    auditSuccess(req.user, Resource.ASSET, Action.UPDATE, req, id);
    res.json(applications[idx]);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update application: ' + err.message });
  }
});

router.delete('/applications/:id', authorize(Resource.ASSET, Action.DELETE), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    applications = applications.filter(a => a.id !== id);
    auditSuccess(req.user, Resource.ASSET, Action.DELETE, req, id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to delete application: ' + err.message });
  }
});

// --- LOCATIONS ---
router.get('/locations', authorize(Resource.ASSET, Action.READ), (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  if (user.role === Role.CLIENT_ADMIN || user.role === Role.CLIENT_USER) {
    if (!user.organizationId) return res.json([]);
    return res.json(locations.filter(l => l.organizationId === user.organizationId));
  }
  res.json(locations);
});

router.post('/locations', authorize(Resource.ASSET, Action.CREATE), (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.body?.name) {
      return res.status(400).json({ error: 'VALIDATION_ERROR: Location name is required' });
    }
    const loc = {
      id: `loc-${Date.now()}`,
      name: String(req.body.name).trim(),
      type: req.body.type || 'BRANCH_OFFICE',
      organizationId: req.body.organizationId || 'org-1',
      organizationName: req.body.organizationName || 'Client Site',
      address: req.body.address || '',
      city: req.body.city || 'Algiers',
      country: req.body.country || 'Algeria',
      siteContact: req.body.siteContact || '',
      sitePhone: req.body.sitePhone || '',
      assignedTechnicians: Array.isArray(req.body.assignedTechnicians) ? req.body.assignedTechnicians : ['Farid Mansouri'],
      serverCount: Number(req.body.serverCount) || 1,
      workstationCount: Number(req.body.workstationCount) || 10,
    };
    locations.unshift(loc as any);
    auditSuccess(req.user, Resource.ASSET, Action.CREATE, req, loc.id);
    res.status(201).json(loc);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create location: ' + err.message });
  }
});

router.put('/locations/:id', authorize(Resource.ASSET, Action.UPDATE), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const idx = locations.findIndex(l => l.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Location not found' });
    const { name, type, organizationId, organizationName, address, city, country, siteContact, sitePhone, assignedTechnicians, serverCount, workstationCount } = req.body || {};
    const patch: Record<string, any> = {};
    if (name !== undefined) patch.name = String(name).trim();
    if (type !== undefined) patch.type = type;
    if (organizationId !== undefined) patch.organizationId = organizationId;
    if (organizationName !== undefined) patch.organizationName = organizationName;
    if (address !== undefined) patch.address = address;
    if (city !== undefined) patch.city = city;
    if (country !== undefined) patch.country = country;
    if (siteContact !== undefined) patch.siteContact = siteContact;
    if (sitePhone !== undefined) patch.sitePhone = sitePhone;
    if (Array.isArray(assignedTechnicians)) patch.assignedTechnicians = assignedTechnicians;
    if (serverCount !== undefined) patch.serverCount = Number(serverCount);
    if (workstationCount !== undefined) patch.workstationCount = Number(workstationCount);

    locations[idx] = { ...locations[idx], ...patch };
    auditSuccess(req.user, Resource.ASSET, Action.UPDATE, req, id);
    res.json(locations[idx]);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update location: ' + err.message });
  }
});

export default router;
