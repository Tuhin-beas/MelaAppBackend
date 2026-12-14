import { Router } from 'express';
import {
  getDashboard,
  patchConnectivity,
  postSyncOfflineBills,
} from '../controllers/dashboard.controller';
import { authenticate } from '../middleware/auth.middleware';

const dashboardRouter = Router();

dashboardRouter.use(authenticate);

dashboardRouter.get('/', getDashboard);
dashboardRouter.post('/sync-offline', postSyncOfflineBills);
dashboardRouter.patch('/connectivity', patchConnectivity);

export { dashboardRouter };
