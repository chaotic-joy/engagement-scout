export async function bearerMatches(request: Request, expected: string | undefined): Promise<boolean> {
  const token = expected?.trim();
  if (!token) return false;
  const header = request.headers.get("Authorization") ?? "";
  const prefix = "Bearer ";
  if (!header.startsWith(prefix)) return false;
  const provided = header.slice(prefix.length).trim();
  return timingSafeEqual(provided, token);
}

export function digestConfigured(expected: string | undefined): boolean {
  return Boolean(expected?.trim());
}

async function timingSafeEqual(provided: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  return crypto.subtle.timingSafeEqual(providedHash, expectedHash);
}
