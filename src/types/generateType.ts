import { Request } from 'express';

export interface UploadedFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export interface SupabaseUploadResult {
  success: boolean;
  filePath?: string;
  publicUrl?: string;
  fileName?: string;
  error?: string;
}

export interface AnalysisRequest {
  prompt?: string;
  analysisType?: 'summary' | 'qa' | 'extract' | 'legal' | 'general';
  specificQuestions?: string;
  language?: string;
  format?: string;
  userId?: string;
}

export interface ProcessPDFResponse {
  success: boolean;
  data?: string;
  storageInfo?: {
    fileName: string;
    filePath: string;
    publicUrl: string;
    fileSize: number;
  };
  error?: string;
  timestamp?: string;
}

export interface PDFAnalysisLog {
  id?: string;
  file_name: string;
  file_path: string;
  file_url: string;
  analysis_prompt: string;
  analysis_result: string;
  file_size: number;
  uploaded_at: string;
  user_id?: string | null;
}

export interface UploadRequest extends Request {
  file?: UploadedFile;
  body: AnalysisRequest;
}

export interface DownloadRequest extends Request {
  params: {
    filePath: string;
  };
}