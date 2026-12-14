import { Router } from 'express';
import {
  getBillsHistory,
  getProductsCatalogue,
  postCreateBill,
  postRating,
  postReprintBill,
  postShareBill,
} from '../controllers/billing.controller';
import { authenticate } from '../middleware/auth.middleware';

const billingRouter = Router();

billingRouter.use(authenticate);

billingRouter.get('/products', getProductsCatalogue);
billingRouter.get('/bills', getBillsHistory);
billingRouter.post('/bills', postCreateBill);
billingRouter.post('/bills/:billNo/reprint', postReprintBill);
billingRouter.post('/bills/:billNo/share', postShareBill);
billingRouter.post('/ratings', postRating);

export { billingRouter };
