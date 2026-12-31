import { Router } from 'express';
import { v2 as cloudinary } from 'cloudinary';
import multer from 'multer';
import { UserRole } from '@prisma/client';
import { requireAuth, requireRole } from '../middleware/auth';
import { asyncRoute } from '../utils';

export const uploadRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, callback) => {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) return callback(new Error('Use a JPG, PNG, or WebP image.'));
  callback(null, true);
} });

uploadRouter.post('/', requireAuth, requireRole(UserRole.ADMIN), upload.single('file'), asyncRoute(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose an image to upload.' });
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) return res.status(503).json({ error: 'Image uploads are not configured.' });
  cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET });
  const result = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({ folder: 'freshdrop/products', resource_type: 'image' }, (error, uploaded) => {
      if (error || !uploaded) return reject(error || new Error('Image upload did not complete.'));
      resolve({ secure_url: uploaded.secure_url, public_id: uploaded.public_id });
    });
    stream.end(req.file!.buffer);
  });
  return res.status(201).json({ image: result });
}));
