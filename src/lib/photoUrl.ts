/**
 * Foto diambil lewat server aplikasi (rewrite /foto di next.config.ts), bukan langsung dari Supabase.
 * Perangkat di LAN jadi tidak membutuhkan internet dan tidak mengetahui alamat project Supabase.
 */
export function candidatePhotoUrl(photoPath: string): string {
  return `/foto/${photoPath}`;
}
