import { Response } from 'express';
import { checkSupabaseConnection, uploadAndProcessPdf } from '../../services/PdfService';

export async function handlePdfUpload(req: any, res: Response): Promise<void> {
    try {
        console.log('📨 Received PDF upload request');

        // Validasi file
        if (!req.file) {
            res.status(400).json({
                success: false,
                error: 'Harap pilih file PDF terlebih dahulu'
            });
            return;
        }

        const file = req.file;
        console.log(`📄 File: ${file.originalname} (${Math.round(file.size / 1024)} KB)`);

        // Proses file
        const result = await uploadAndProcessPdf(file.buffer, file.originalname);

        // Handle response
        if (result.success) {
            console.log('🎉 Processing completed');

            const response: any = {
                success: true,
                message: result.message,
                fileInfo: {
                    originalName: file.originalname,
                    storedName: result.uploadResult?.fileName,
                    filePath: result.uploadResult?.filePath,
                    fileUrl: result.uploadResult?.publicUrl,
                    size: file.size,
                    uploadedAt: new Date().toISOString()
                }
            };

            // Tambahkan hasil analisis jika ada
            if (result.geminiResult?.analysis) {
                // response.analysis = result.geminiResult.analysis;

                // Tambahkan JSON data jika ada dan valid
                if (result.geminiResult.jsonData) {
                    response.data = result.geminiResult.jsonData;
                }

                // Beri warning jika response tidak lengkap
                if (result.geminiResult.isComplete === false) {
                    response.warning = 'Analisis mungkin tidak lengkap karena batasan AI';
                }
            }

            res.status(200).json(response);
        } else {
            console.error('❌ Processing failed:', result.error);
            res.status(500).json({
                success: false,
                error: result.error || 'Gagal memproses file'
            });
        }

    } catch (error) {
        console.error('💥 Server error:', error);

        const errorResponse: any = {
            success: false,
            error: 'Terjadi kesalahan pada server'
        };

        // Di development mode, tampilkan detail error
        if (process.env.NODE_ENV === 'development' && error instanceof Error) {
            errorResponse.details = error.message;
            errorResponse.stack = error.stack;
        }

        res.status(500).json(errorResponse);
    }
}

export async function getServiceStatus(req: any, res: Response): Promise<void> {
    try {
        const status = await checkSupabaseConnection();

        res.json({
            success: status.connected,
            status,
            instructions: !status.bucketExists ? [
                '1. Buka Supabase Dashboard',
                '2. Pilih "Storage"',
                '3. Klik "Create new bucket"',
                '4. Nama: "pdf-storage"',
                '5. Centang "Public bucket"',
                '6. Klik "Create bucket"'
            ] : undefined
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: 'Failed to check service status'
        });
    }
}