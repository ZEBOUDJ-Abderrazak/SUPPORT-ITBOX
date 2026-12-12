import crypto from 'crypto';

let runtimeFallbackSecret: string | null = null;

export function getJwtSecret(): string {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length > 0) {
    return process.env.JWT_SECRET;
  }
  if (!runtimeFallbackSecret) {
    // Stable within process lifetime when env var is omitted
    runtimeFallbackSecret =
      process.env.NODE_ENV === 'production'
        ? crypto.randomBytes(32).toString('hex')
        : 'itbox_dev_ephemeral_jwt_key_' + crypto.createHash('sha256').update(process.cwd()).digest('hex').slice(0, 16);
  }
  return runtimeFallbackSecret;
}
