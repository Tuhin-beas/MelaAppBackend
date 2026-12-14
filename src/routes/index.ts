import { Router } from 'express';
import { authRouter } from './auth.routes';
import { billingRouter } from './billing.routes';
import { bulkOrderRouter } from './bulkOrder.routes';
import { dashboardRouter } from './dashboard.routes';
import { healthRouter } from './health.routes';
import { offlineRouter } from './offline.routes';
import { productRouter } from './product.routes';

const v1Router = Router();

v1Router.use('/health', healthRouter);
v1Router.use('/auth', authRouter);
v1Router.use('/dashboard', dashboardRouter);
v1Router.use('/billing', billingRouter);
v1Router.use('/bulk-orders', bulkOrderRouter);
v1Router.use('/products', productRouter);
v1Router.use('/offline', offlineRouter);

export { v1Router };
