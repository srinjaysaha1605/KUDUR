export const ALGORITHM_VERSION = 'KUDUR-1.0';

export interface DeterministicIdentity {
  readonly algorithmVersion: string;
  readonly hashHex: string;
  readonly hashBytes: Uint8Array;
  readonly alpha: number; // Deterministic initial rotation [0, 2*PI)
  readonly sigilCode: string;
}

/**
 * Computes a deterministic SHA-256 digest of the normalized name and algorithm version.
 * Never uses Math.random(). Works identically in browser and Node 22+ via Web Crypto.
 */
export async function deriveDeterministicIdentity(
  normalizedName: string,
): Promise<DeterministicIdentity> {
  const payload = `${ALGORITHM_VERSION}:${normalizedName}`;
  const encoded = new TextEncoder().encode(payload);
  const digestBuffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  const hashBytes = new Uint8Array(digestBuffer);

  let hashHex = '';
  for (let i = 0; i < hashBytes.length; i++) {
    hashHex += hashBytes[i].toString(16).padStart(2, '0');
  }

  // Initial rotation alpha in [0, 2*PI) derived from first 4 hash bytes
  const seed32 =
    ((hashBytes[0] << 24) | (hashBytes[1] << 16) | (hashBytes[2] << 8) | hashBytes[3]) >>> 0;
  const alpha = (seed32 / 0x100000000) * Math.PI * 2;

  const sigilCode = `KDR-1.0-${hashHex.slice(0, 8).toUpperCase()}`;

  return {
    algorithmVersion: ALGORITHM_VERSION,
    hashHex,
    hashBytes,
    alpha,
    sigilCode,
  };
}

/**
 * Returns deterministic sign (+1 or -1) for a given segment or feature index.
 */
export function hashSign(bytes: Uint8Array, index: number): 1 | -1 {
  const byte = bytes[(4 + index) % bytes.length];
  const bit = (byte >> (index % 8)) & 1;
  return bit === 0 ? 1 : -1;
}

/**
 * Returns a deterministic normalized float in [0, 1) from hash bytes at a given slot.
 */
export function hashUnitFloat(bytes: Uint8Array, slot: number): number {
  const a = bytes[slot % bytes.length];
  const b = bytes[(slot + 7) % bytes.length];
  return ((a << 8) | b) / 65536;
}
