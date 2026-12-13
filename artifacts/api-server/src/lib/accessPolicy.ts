import { isIP } from "node:net";

export function trustedProxies(value: string | undefined) {
  const setting = value?.trim();
  if (!setting || setting === "0") return false;

  // Express treats a numeric string in an address list as an IP, not a hop count.
  if (/^[1-9]\d*$/.test(setting) && Number.isSafeInteger(Number(setting))) return Number(setting);

  const addresses = setting.split(",").map(address => address.trim()).filter(Boolean);
  for (const address of addresses) {
    if (!isIP(address.split("/")[0]) && !["loopback", "linklocal", "uniquelocal"].includes(address)) {
      throw new Error("HINT_TRUSTED_PROXIES needs a hop count or a list of proxy addresses.");
    }
  }
  return addresses.length ? addresses : false;
}

export function allowedOrigin(origin: string | undefined) {
  // Origin-free requests still need credentials on every private route.
  if (origin === undefined || origin === "capacitor://localhost" || origin === "https://localhost") return true;
  let url: URL;
  try { url = new URL(origin); }
  catch { return false; }
  if (!["http:", "https:"].includes(url.protocol) || origin !== url.origin) return false;
  const configured = (process.env.HINT_ALLOWED_ORIGINS ?? "").split(",").map(value => value.trim());
  if (configured.includes(origin)) return true;
  return process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}
