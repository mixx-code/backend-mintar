import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { GoogleGenerativeAI } from '@google/generative-ai';
import path from 'path';

let supabaseInstance: SupabaseClient | null = null;
let geminiModelInstance: any = null;

/**
 * Inisialisasi Supabase Client
 */
function getSupabaseClient(): SupabaseClient {
    if (!supabaseInstance) {
        const supabaseUrl = process.env.SUPABASE_URL || '';
        const supabaseKey = process.env.SUPABASE_ANON_KEY || '';

        if (!supabaseUrl || !supabaseKey) {
            throw new Error('SUPABASE_URL dan SUPABASE_ANON_KEY harus diatur di environment variables');
        }

        supabaseInstance = createClient(supabaseUrl, supabaseKey, {
            auth: { persistSession: false }
        });
    }
    return supabaseInstance;
}

/**
 * Inisialisasi Gemini Model dengan config yang lebih besar
 */
function getGeminiModel(): any {
    if (!geminiModelInstance) {
        const geminiApiKey = process.env.GEMINI_API_KEY || '';

        if (!geminiApiKey) {
            throw new Error('GEMINI_API_KEY harus diatur di environment variables');
        }

        const genAI = new GoogleGenerativeAI(geminiApiKey);
        
        // ⭐⭐⭐ PERBAIKAN DI SINI ⭐⭐⭐
        // Gunakan model yang mendukung output lebih besar
        geminiModelInstance = genAI.getGenerativeModel({
            model: "gemini-2.5-flash-lite",
            generationConfig: {
                temperature: 0.7,
                topP: 0.8,
                maxOutputTokens: 8192, // ⭐⭐⭐ TINGKATKAN DARI 2048 KE 8192 ⭐⭐⭐
            }
        });

        console.log('🤖 Gemini model initialized (maxOutputTokens: 8192)');
    }
    return geminiModelInstance;
}

/**
 * UPLOAD PDF KE SUPABASE
 */
export async function uploadPdfToSupabase(
    fileBuffer: Buffer,
    originalFileName: string
): Promise<{
    success: boolean;
    filePath?: string;
    publicUrl?: string;
    error?: string;
    fileName?: string;
}> {
    try {
        const supabase = getSupabaseClient();
        const bucketName = 'pdf-storage';

        console.log(`📤 Uploading to Supabase...`);

        // Validasi file
        const fileExt = path.extname(originalFileName).toLowerCase();
        if (fileExt !== '.pdf') {
            return { success: false, error: 'Hanya file PDF yang diperbolehkan' };
        }

        // Generate unique filename
        const timestamp = Date.now();
        const randomString = Math.random().toString(36).substring(2, 10);
        const safeFileName = originalFileName.replace(/[^a-zA-Z0-9._-]/g, '_');
        const filePath = `pdfs/${timestamp}-${randomString}-${safeFileName}`;

        // Upload
        const { error } = await supabase.storage
            .from(bucketName)
            .upload(filePath, fileBuffer, {
                contentType: 'application/pdf',
                upsert: false,
                cacheControl: '3600'
            });

        if (error) {
            console.error('❌ Supabase upload error:', error.message);
            return {
                success: false,
                error: `Upload gagal: ${error.message}`
            };
        }

        // Get public URL
        const { data: { publicUrl } } = supabase.storage
            .from(bucketName)
            .getPublicUrl(filePath);

        console.log(`✅ Upload berhasil!`);

        return {
            success: true,
            filePath,
            publicUrl,
            fileName: `${timestamp}-${randomString}-${safeFileName}`
        };

    } catch (error) {
        console.error('❌ Upload error:', error);
        return {
            success: false,
            error: `Kesalahan upload: ${error instanceof Error ? error.message : 'Unknown error'}`
        };
    }
}

/**
 * SINGLE FUNCTION: Upload ke Supabase LALU proses dengan Gemini
 */
export async function uploadAndProcessPdf(
    fileBuffer: Buffer,
    originalFileName: string
): Promise<{
    success: boolean;
    uploadResult?: {
        filePath: string;
        publicUrl: string;
        fileName: string;
    };
    geminiResult?: {
        analysis: string;
        jsonData?: any;
        isComplete: boolean;
    };
    error?: string;
    message?: string;
}> {
    try {
        console.log('🚀 Starting PDF upload and analysis workflow...');

        // Jalankan upload dan Gemini processing secara PARALEL
        console.log('📤 Uploading to Supabase and processing with Gemini...');

        const uploadPromise = uploadPdfToSupabase(fileBuffer, originalFileName);
        const geminiPromise = processPdfFromBuffer(fileBuffer);

        const [uploadResult, geminiResult] = await Promise.all([uploadPromise, geminiPromise]);

        // Cek hasil upload
        if (!uploadResult.success || !uploadResult.filePath || !uploadResult.publicUrl) {
            if (geminiResult.success) {
                console.warn('⚠️ Upload failed but Gemini processing succeeded');
                return {
                    success: true,
                    geminiResult: {
                        analysis: geminiResult.analysis || '',
                        jsonData: geminiResult.jsonData,
                        isComplete: geminiResult.isComplete || false
                    },
                    message: 'File berhasil dianalisis, tetapi upload ke Supabase gagal'
                };
            }
            
            return {
                success: false,
                error: uploadResult.error || 'Upload ke Supabase gagal'
            };
        }

        console.log('✅ Upload completed');

        if (!geminiResult.success) {
            console.warn('⚠️ Gemini processing failed, but upload succeeded');
            return {
                success: true,
                uploadResult: {
                    filePath: uploadResult.filePath,
                    publicUrl: uploadResult.publicUrl,
                    fileName: uploadResult.fileName || originalFileName
                },
                message: 'File berhasil diupload, tetapi analisis Gemini gagal'
            };
        }

        console.log('✅ Gemini analysis completed');

        return {
            success: true,
            uploadResult: {
                filePath: uploadResult.filePath,
                publicUrl: uploadResult.publicUrl,
                fileName: uploadResult.fileName || originalFileName
            },
            geminiResult: {
                analysis: geminiResult.analysis || '',
                jsonData: geminiResult.jsonData,
                isComplete: geminiResult.isComplete || false
            },
            message: geminiResult.isComplete ? 
                'PDF berhasil diupload dan dianalisis sepenuhnya' :
                'PDF berhasil diupload dan dianalisis (respons mungkin terpotong)'
        };

    } catch (error) {
        console.error('💥 Error in workflow:', error);
        return {
            success: false,
            error: `Kesalahan sistem: ${error instanceof Error ? error.message : 'Unknown error'}`
        };
    }
}

/**
 * Proses PDF langsung dari Buffer
 */
async function processPdfFromBuffer(
    fileBuffer: Buffer,
    prompt?: string
): Promise<{
    success: boolean;
    analysis?: string;
    jsonData?: any;
    error?: string;
    isComplete?: boolean;
}> {
    try {
        const geminiModel = getGeminiModel();

        // ⭐⭐⭐ PERBAIKAN PROMPT ⭐⭐⭐
        // Prompt yang lebih ringkas dan spesifik
        const defaultPrompt = `ANALISIS DOKUMEN PDF PENDIDIKAN

TUGAS: Analisis apakah dokumen PDF ini merupakan "Modul Pembelajaran" atau "Materi Pendidikan".

KRITERIA MODUL PEMBELAJARAN:
- Berisi materi akademik, bab pelajaran, teori, atau instruksi edukasi.
- BUKAN merupakan Curriculum Vitae (CV), Resume, Portofolio pribadi, surat lamaran, invoice, silabus, atau dokumen legal/pribadi lainnya.

INSTRUKSI OUTPUT:
1. Jika dokumen BUKAN modul pembelajaran:
   Kembalikan HANYA JSON berikut: {"error": "Gagal: Dokumen ini bukan merupakan modul pembelajaran melainkan [sebutkan jenis dokumen]."}

2. Jika dokumen ADALAH modul pembelajaran, kembalikan JSON dengan struktur:

{
  "materi": [
    {
      "tema": "Nama tema/bab",
      "rangkuman": "Ringkasan maksimal 300 kata",
      "poinPenting": ["Poin 1", "Poin 2", "Poin 3", "Poin 4", "Poin 5"],
      "soalLatihan": [
        {
          "id": "T1-S01",
          "pertanyaan": "Pertanyaan singkat",
          "pilihan": ["A", "B", "C", "D"],
          "jawaban": "A atau B atau C atau D"
        }
      ]
    }
  ]
}

INSTRUKSI:
1. Identifikasi 3 sampai 5 atau lebih tema utama saja dalam dokomen yang dilampirkan
2. Buat rangkuman singkat (maksimal 300 kata per tema)
3. 5 poin penting per tema
4. 5 soal pilihan ganda per tema dengan jawaban di acak jangan cuma A aja 
5. Pastikan JSON valid dan lengkap
6. HANYA kembalikan JSON, tanpa teks lain

CATATAN: Jika dokumen panjang, prioritaskan bagian awal/most important.`;

        const finalPrompt = prompt || defaultPrompt;

        console.log(`🤖 Processing PDF from buffer (${Math.round(fileBuffer.length / 1024)} KB)`);

        // Validasi ukuran file
        if (fileBuffer.length > 15 * 1024 * 1024) {
            return {
                success: false,
                error: 'File terlalu besar (>15MB)'
            };
        }

        // Konversi ke base64
        const pdfBase64 = fileBuffer.toString('base64');

        // Kirim ke Gemini
        const result = await geminiModel.generateContent([
            { text: finalPrompt },
            {
                inlineData: {
                    mimeType: 'application/pdf',
                    data: pdfBase64
                }
            }
        ]);

        const responseText = result.response.text();
        console.log(`📊 Response length: ${responseText.length} characters`);

        // Extract dan validasi JSON
        const { jsonData, isComplete } = extractAndValidateJson(responseText);

        return {
            success: true,
            analysis: responseText,
            jsonData,
            isComplete
        };

    } catch (error) {
        console.error('❌ Gemini processing error:', error);
        
        let errorMessage = 'Gagal memproses dengan Gemini';
        
        if (error instanceof Error) {
            if (error.message.includes('429')) {
                errorMessage = 'Kuota Gemini API habis. Silakan coba lagi nanti.';
            } else if (error.message.includes('response')) {
                errorMessage = 'Response dari Gemini tidak lengkap. Coba lagi dengan file yang lebih kecil.';
            } else {
                errorMessage = `Error: ${error.message}`;
            }
        }
        
        return {
            success: false,
            error: errorMessage
        };
    }
}

/**
 * Helper: Extract dan validasi JSON dari response
 */
function extractAndValidateJson(responseText: string): { jsonData: any; isComplete: boolean } {
    try {
        // Bersihkan response
        let cleanedText = responseText
            .replace(/```json\s*/g, '')
            .replace(/```\s*/g, '')
            .replace(/^json\s*/gi, '')
            .trim();

        // Cari JSON object
        const jsonMatch = cleanedText.match(/(\{[\s\S]*\})/);
        
        if (!jsonMatch) {
            throw new Error('No JSON found in response');
        }

        let jsonString = jsonMatch[0];
        
        // Periksa apakah JSON lengkap (punya closing brace)
        const isComplete = isJsonComplete(jsonString);
        
        if (!isComplete) {
            console.warn('⚠️ JSON response mungkin terpotong, mencoba perbaiki...');
            jsonString = fixIncompleteJson(jsonString);
        }

        const jsonData = JSON.parse(jsonString);
        
        // Validasi struktur dasar
        if (!jsonData.materi || !Array.isArray(jsonData.materi)) {
            throw new Error('Invalid JSON structure: missing "materi" array');
        }

        console.log(`✅ JSON extracted: ${jsonData.materi.length} materi found`);
        return { jsonData, isComplete };

    } catch (error) {
        console.warn('⚠️ JSON extraction failed:', error);
        return { jsonData: null, isComplete: false };
    }
}

/**
 * Helper: Cek apakah JSON lengkap
 */
function isJsonComplete(jsonString: string): boolean {
    // Hitung kurung kurawal
    const openBraces = (jsonString.match(/{/g) || []).length;
    const closeBraces = (jsonString.match(/}/g) || []).length;
    
    // JSON yang lengkap harus punya jumlah kurung buka dan tutup yang sama
    // DAN harus diakhiri dengan } atau ]
    return openBraces === closeBraces && 
           (jsonString.trim().endsWith('}') || jsonString.trim().endsWith(']'));
}

/**
 * Helper: Perbaiki JSON yang tidak lengkap
 */
function fixIncompleteJson(incompleteJson: string): string {
    try {
        // Coba parse untuk melihat di mana error
        JSON.parse(incompleteJson);
        return incompleteJson;
    } catch (parseError: any) {
        const errorPos = parseError.message.match(/position (\d+)/);
        if (errorPos) {
            const pos = parseInt(errorPos[1]);
            // Potong di posisi error dan tambahkan closing braces
            const fixedJson = incompleteJson.substring(0, pos);
            
            // Tambahkan closing braces yang mungkin hilang
            const openCount = (fixedJson.match(/{/g) || []).length;
            const closeCount = (fixedJson.match(/}/g) || []).length;
            const missingBraces = openCount - closeCount;
            
            let completeJson = fixedJson;
            for (let i = 0; i < missingBraces; i++) {
                completeJson += '}';
            }
            
            // Juga tutup array jika perlu
            if (completeJson.includes('[') && !completeJson.includes(']')) {
                completeJson += ']';
            }
            
            return completeJson;
        }
        return incompleteJson;
    }
}

/**
 * ALTERNATIVE: Versi untuk file besar dengan chunking
 */
export async function processLargePdf(
    fileBuffer: Buffer,
    originalFileName: string
): Promise<{
    success: boolean;
    uploadResult?: any;
    geminiResult?: any;
    error?: string;
    message?: string;
}> {
    try {
        console.log('📦 Processing large PDF with optimized approach...');

        // 1. Upload dulu
        const uploadResult = await uploadPdfToSupabase(fileBuffer, originalFileName);
        
        if (!uploadResult.success) {
            return { success: false, error: uploadResult.error };
        }

        // 2. Untuk file besar, batasi analisis
        const geminiModel = getGeminiModel();
        
        const simplePrompt = `Analisis 2 halaman pertama dokumen PDF ini dan buatkan:
1. Judul dokumen
2. 3 poin utama
3. Target pembaca

Kembalikan dalam JSON format: { "judul": "", "poinUtama": [], "targetPembaca": "" }`;

        const pdfBase64 = fileBuffer.toString('base64').substring(0, 5000000); // Batasi size

        const result = await geminiModel.generateContent([
            { text: simplePrompt },
            {
                inlineData: {
                    mimeType: 'application/pdf',
                    data: pdfBase64
                }
            }
        ]);

        const responseText = result.response.text();
        const jsonData = extractAndValidateJson(responseText);

        return {
            success: true,
            uploadResult: {
                filePath: uploadResult.filePath,
                publicUrl: uploadResult.publicUrl,
                fileName: uploadResult.fileName
            },
            geminiResult: {
                analysis: jsonData.jsonData,
                isComplete: true,
                note: 'Analisis terbatas untuk file besar'
            },
            message: 'File besar berhasil diupload dengan analisis ringkas'
        };

    } catch (error) {
        console.error('Error processing large PDF:', error);
        return {
            success: false,
            error: 'Gagal memproses file besar'
        };
    }
}

// Helper untuk controller
export function formatResponseForController(result: any) {
    const response: any = {
        success: result.success,
        message: result.message,
        fileInfo: result.uploadResult ? {
            originalName: result.uploadResult.fileName.split('-').slice(2).join('-').replace(/_/g, ' '),
            storedName: result.uploadResult.fileName,
            filePath: result.uploadResult.filePath,
            fileUrl: result.uploadResult.publicUrl,
            size: 0, // Tambahkan size jika ada
            uploadedAt: new Date().toISOString()
        } : null
    };

    if (result.geminiResult) {
        // response.analysis = result.geminiResult.analysis;
        
        if (result.geminiResult.jsonData) {
            response.data = result.geminiResult.jsonData;
        }
        
        if (result.geminiResult.isComplete === false) {
            response.warning = 'Response mungkin tidak lengkap karena batasan token';
        }
    }

    if (result.error) {
        response.error = result.error;
    }

    return response;
}
/**
 * Cek koneksi dan status bucket (untuk debugging)
 */
export async function checkSupabaseConnection(): Promise<{
    connected: boolean;
    bucketExists: boolean;
    bucketPublic: boolean;
    message: string;
}> {
    try {
        const supabase = getSupabaseClient();

        // Cek list buckets
        const { data: buckets, error } = await supabase.storage.listBuckets();

        if (error) {
            return {
                connected: false,
                bucketExists: false,
                bucketPublic: false,
                message: `Koneksi gagal: ${error.message} `
            };
        }

        const pdfBucket = buckets?.find(b => b.name === 'pdf-storage');

        if (!pdfBucket) {
            return {
                connected: true,
                bucketExists: false,
                bucketPublic: false,
                message: '✅ Terhubung ke Supabase. ❌ Bucket "pdf-storage" belum dibuat.'
            };
        }

        return {
            connected: true,
            bucketExists: true,
            bucketPublic: pdfBucket.public || false,
            message: `✅ Terhubung ke Supabase. ✅ Bucket "pdf-storage" tersedia.Public: ${pdfBucket.public ? 'Ya' : 'Tidak'} `
        };

    } catch (error) {
        return {
            connected: false,
            bucketExists: false,
            bucketPublic: false,
            message: `Koneksi error: ${error instanceof Error ? error.message : 'Unknown error'} `
        };
    }
}