import { Router } from 'express';


import { upload } from '../middlewares/upload';
import { getServiceStatus, handlePdfUpload } from '../controllers/generateFromGemini/upload';
import { authRateLimit } from '../middlewares/rate-limiter';

const router = Router();

// POST /api/pdf/upload/process - Upload & proses dengan Gemini
// router.post('/upload/process', upload.single('pdf'), uploadAndProcessPdf);

// router.post('/upload', upload.single('pdf'), uploadPdfNoAuth);

// // POST /api/pdf/upload/simple - Upload sederhana
// router.post('/upload/simple', upload.single('pdf'), simpleUploadPdf);

// // POST /api/pdf/upload/only - Upload saja tanpa processing
// router.post('/upload/only', upload.single('pdf'), uploadOnlyPdf);


router.get('/status', getServiceStatus);
router.post('/upload', authRateLimit,upload.single('pdf'), handlePdfUpload);

export default router;