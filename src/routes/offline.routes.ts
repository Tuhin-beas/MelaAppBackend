import { Router } from 'express';
import {
  getOffline,
  patchOfflineMode,
  postCreateOfflineBill,
  postSyncOfflineQueue,
} from '../controllers/offline.controller';
import { authenticate } from '../middleware/auth.middleware';

const offlineRouter = Router();

offlineRouter.use(authenticate);

offlineRouter.get('/', getOffline);
offlineRouter.patch('/mode', patchOfflineMode);
offlineRouter.post('/bills', postCreateOfflineBill);
offlineRouter.post('/sync', postSyncOfflineQueue);

export { offlineRouter };
