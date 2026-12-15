export const DARA_SIZE = 72;
export const DARA_COLOR = '#DC2626';
export const DARA_IDLE_MS = 5000;
export const DARA_IDLE_OPACITY = 0.4;

export function daraApplicationContext(pathname: string, value: unknown): number | undefined {
  if (!['/students/application-details', '/employer/applicant-details'].includes(pathname)) return undefined;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return undefined;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : undefined;
}

export type DaraPoint = { x: number; y: number };
export type DaraBounds = { left: number; right: number; top: number; bottom: number };

export function daraBounds(width: number, height: number, insets: { top: number; bottom: number; left: number; right: number }): DaraBounds {
  const left = insets.left + 12;
  const right = Math.max(left, width - insets.right - DARA_SIZE - 12);
  const top = Math.min(Math.max(insets.top + 68, 12), Math.max(0, height - insets.bottom - DARA_SIZE - 12));
  // Both floating tab bars reserve 74px + a 22px raised center tab + bottom spacing.
  const bottom = Math.max(top, height - (74 + 22 + Math.max(insets.bottom, 12) + 8) - DARA_SIZE - 16);
  return { left, right, top, bottom };
}

export function clampDara(point: DaraPoint, bounds: DaraBounds): DaraPoint {
  return { x: Math.max(bounds.left, Math.min(bounds.right, point.x)), y: Math.max(bounds.top, Math.min(bounds.bottom, point.y)) };
}

export function snapDara(point: DaraPoint, bounds: DaraBounds): DaraPoint {
  const clamped = clampDara(point, bounds);
  return { x: clamped.x < (bounds.left + bounds.right) / 2 ? bounds.left : bounds.right, y: clamped.y };
}

export function isDaraScreen(pathname: string): boolean {
  return pathname !== '/' && pathname !== '/index' && pathname !== '/onboarding'
    && pathname !== '/online-interview-call' && pathname !== '/+not-found'
    && pathname !== '/auth' && !pathname.startsWith('/auth/');
}
