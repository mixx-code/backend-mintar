import { Request } from 'express';

export interface UploadedFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export interface UploadRequestBody {
  prompt?: string;
  userId?: string;
}

export interface UploadRequest extends Request {
  file?: UploadedFile;
  body: UploadRequestBody;
}

export interface UploadResponse {
  success: boolean;
  data?: string;
  error?: string;
  fileInfo?: {
    name: string;
    size: number;
    path?: string;
    url?: string;
  };
}