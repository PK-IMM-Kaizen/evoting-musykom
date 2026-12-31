import sharp from 'sharp';
import { MAX_PHOTO_BYTES } from './photoLimits';

const ALLOWED_FORMATS = ['jpeg', 'png', 'webp'];
const MAX_PIXELS = 64_000_000;

export class PhotoError extends Error {}

/**
 * Menentukan jenis file dari isinya (bukan nama atau MIME kiriman browser), lalu menulis ulang
 * gambar sebagai WebP. Penulisan ulang membuang EXIF/GPS dan data tambahan di dalam file.
 */
export async function processCandidatePhoto(input: Buffer): Promise<Buffer> {
  if (input.length > MAX_PHOTO_BYTES) throw new PhotoError('Ukuran foto maksimal 4 MB.');
  try {
    const image = sharp(input, { limitInputPixels: MAX_PIXELS });
    const { format } = await image.metadata();
    if (!format || !ALLOWED_FORMATS.includes(format)) throw new Error('format');
    return await image
      .rotate()
      .resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new PhotoError('File foto tidak valid. Gunakan JPG, PNG, atau WEBP.');
  }
}
