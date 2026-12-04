import { SignJWT, jwtVerify } from 'jose';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_LIFETIME_SECONDS = 15 * 60;

export type AccessTokenConfig = {
  /** A randomly generated 32-byte-or-longer key, encoded as base64url. */
  secret: string;
  issuer: string;
  audience: string;
  lifetimeSeconds: number;
};

export type AccessIdentity = { userId: string; authVersion: number };

/** Signing and verification only: callers must also check the current account. */
export class AccessTokens {
  private readonly key: Uint8Array;
  private readonly issuer: string;
  private readonly audience: string;
  private readonly lifetimeSeconds: number;

  constructor(config: AccessTokenConfig) {
    if (typeof config.secret !== 'string' || !/^[A-Za-z0-9_-]+$/.test(config.secret)) {
      throw new Error('Access token secret must be base64url encoded');
    }
    const decoded = Buffer.from(config.secret, 'base64url');
    if (decoded.length < 32 || decoded.toString('base64url') !== config.secret) {
      throw new Error('Access token secret must contain at least 32 bytes in canonical base64url');
    }
    if (!config.issuer?.trim() || !config.audience?.trim() ||
        !Number.isSafeInteger(config.lifetimeSeconds) || config.lifetimeSeconds < 1 ||
        config.lifetimeSeconds > MAX_LIFETIME_SECONDS) {
      throw new Error('Invalid access token configuration');
    }
    this.key = decoded;
    this.issuer = config.issuer;
    this.audience = config.audience;
    this.lifetimeSeconds = config.lifetimeSeconds;
  }

  async issue(identity: AccessIdentity): Promise<string> {
    if (!UUID.test(identity.userId) || !Number.isSafeInteger(identity.authVersion) || identity.authVersion < 0) {
      throw new Error('Invalid access identity');
    }
    return new SignJWT({ ver: identity.authVersion })
      .setProtectedHeader({ alg: 'HS256', typ: 'at+jwt' })
      .setIssuer(this.issuer)
      .setAudience(this.audience)
      .setSubject(identity.userId)
      .setIssuedAt()
      .setExpirationTime(`${this.lifetimeSeconds}s`)
      .sign(this.key);
  }

  async verify(token: string): Promise<AccessIdentity> {
    if (typeof token !== 'string' || token.length > 4096) throw new Error('Invalid access token');
    const { payload } = await jwtVerify(token, this.key, {
      algorithms: ['HS256'], issuer: this.issuer, audience: this.audience,
      typ: 'at+jwt', requiredClaims: ['sub', 'ver', 'iat', 'exp'],
      maxTokenAge: `${this.lifetimeSeconds}s`,
    });
    if (typeof payload.sub !== 'string' || !UUID.test(payload.sub) ||
        typeof payload.ver !== 'number' || !Number.isSafeInteger(payload.ver) || payload.ver < 0 ||
        typeof payload.iat !== 'number' || !Number.isSafeInteger(payload.iat) ||
        typeof payload.exp !== 'number' || !Number.isSafeInteger(payload.exp) ||
        payload.exp <= payload.iat || payload.exp - payload.iat > this.lifetimeSeconds) {
      throw new Error('Invalid access token claims');
    }
    return { userId: payload.sub, authVersion: payload.ver };
  }
}
