import { SignJWT, importPKCS8 } from "jose";

let cached: { token: string; exp: number } | null = null;

export async function developerToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - 600 > now) return cached.token;
  const { APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY } = process.env;
  if (!APPLE_TEAM_ID || !APPLE_KEY_ID || !APPLE_PRIVATE_KEY) throw new Error("Apple Music keys are missing in .env.local");
  const key = await importPKCS8(APPLE_PRIVATE_KEY.replace(/\\n/g, "\n"), "ES256");
  const exp = now + 60 * 60 * 12;
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: APPLE_KEY_ID })
    .setIssuer(APPLE_TEAM_ID).setIssuedAt(now).setExpirationTime(exp).sign(key);
  cached = { token, exp };
  return token;
}
