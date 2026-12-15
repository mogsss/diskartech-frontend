/** Prefer a complete coordinate pair; otherwise use the actual workplace address. */
export function getJobDirectionsUrl(job: any, address: string): string | null {
  let destination = '';
  for (const source of [job, job?.household, job?.employer]) {
    if (source?.latitude == null || source?.longitude == null
      || String(source.latitude).trim() === '' || String(source.longitude).trim() === '') continue;
    const lat = Number(source.latitude);
    const lng = Number(source.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0)) {
      destination = `${lat},${lng}`;
      break;
    }
  }
  if (!destination) {
    const normalized = address.trim();
    if (!normalized || ['location upon request', 'not specified', 'location provided upon hiring'].includes(normalized.toLowerCase())) return null;
    destination = normalized;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}
