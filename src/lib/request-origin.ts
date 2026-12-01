/** Compare the browser origin with the actual Host header (Next may normalize its internal URL). */
export function allowedOrigin(origin: string | null, host: string | null, appUrl: string | undefined): boolean {
  if (!origin) return true; // Non-browser clients still require the session cookie.
  try {
    const parsed = new URL(origin);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin) return false;
    return parsed.origin === appUrl || parsed.host.toLowerCase() === host?.toLowerCase();
  } catch { return false; }
}
