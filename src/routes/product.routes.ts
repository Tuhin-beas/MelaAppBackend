import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import {
  getImportTemplate,
  getProducts,
  patchProductRate,
  patchProductStatus,
  postCreateProduct,
  postImportExcel,
} from '../controllers/product.controller';
import { authenticate } from '../middleware/auth.middleware';
import { AppError } from '../utils/AppError';

const ALLOWED_EXTENSIONS = new Set(['.xlsx', '.xls', '.csv']);
const ALLOWED_MIME_PREFIXES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/csv',
  'application/octet-stream',
];

const excelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mimeOk = ALLOWED_MIME_PREFIXES.some(m =>
      (file.mimetype || '').toLowerCase().includes(m),
    );
    if (ALLOWED_EXTENSIONS.has(ext) || mimeOk) {
      cb(null, true);
      return;
    }
    cb(
      new AppError(
        400,
        'Unsupported file type. Please upload an Excel (.xlsx, .xls) or .csv file.',
        'INVALID_FILE_TYPE',
      ),
    );
  },
});

const productRouter = Router();

productRouter.use(authenticate);

productRouter.get('/', getProducts);
productRouter.post('/', postCreateProduct);
productRouter.get('/import-template', getImportTemplate);
productRouter.post('/import-excel', excelUpload.single('file'), postImportExcel);
productRouter.patch('/:productId/rate', patchProductRate);
productRouter.patch('/:productId/status', patchProductStatus);

export { productRouter };
