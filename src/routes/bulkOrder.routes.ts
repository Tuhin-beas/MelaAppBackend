import { Router } from 'express';
import {
  getBulkOrders,
  patchBulkOrderStatus,
  postCreateBulkOrder,
} from '../controllers/bulkOrder.controller';
import { authenticate } from '../middleware/auth.middleware';

const bulkOrderRouter = Router();

bulkOrderRouter.use(authenticate);

bulkOrderRouter.get('/', getBulkOrders);
bulkOrderRouter.post('/', postCreateBulkOrder);
bulkOrderRouter.patch('/:orderId/status', patchBulkOrderStatus);

export { bulkOrderRouter };
