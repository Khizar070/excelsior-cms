// The server's public outbound IP, for HolidayTaxis IP whitelisting (10-deployment.md step 6).
// Asks api.ipify.org (no data is sent besides the request itself), caches for 6 hours, and gives
// up after 3 seconds so Settings never hangs.

const TTL_MS = 6 * 60 * 60 * 1000;
let cached: { ip: string; at: number } | undefined;

export async function outboundIp(): Promise<string | null> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.ip;
  try {
    const res = await fetch("https://api.ipify.org?format=json", { signal: AbortSignal.timeout(3000), cache: "no-store" });
    if (!res.ok) return null;
    const { ip } = (await res.json()) as { ip?: unknown };
    if (typeof ip !== "string" || !/^[0-9a-f.:]{3,45}$/i.test(ip)) return null;
    cached = { ip, at: Date.now() };
    return ip;
  } catch {
    return null;
  }
}
