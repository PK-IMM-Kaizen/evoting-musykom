// 4 MB, bukan 5: Vercel menolak permintaan di atas 4,5 MB, termasuk isian form lainnya.
// Bila diubah, sesuaikan juga serverActions.bodySizeLimit di next.config.ts.
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
