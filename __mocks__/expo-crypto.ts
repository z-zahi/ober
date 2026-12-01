/// <reference types="node" />
/**
 * Jest stand-in for expo-crypto, backed by Node's own crypto so hashes and salts are real.
 */
import { createHash, randomBytes, randomUUID as nodeRandomUUID } from 'node:crypto';

export enum CryptoDigestAlgorithm {
  SHA256 = 'SHA-256',
}

export async function digestStringAsync(_algorithm: CryptoDigestAlgorithm, data: string): Promise<string> {
  return createHash('sha256').update(data).digest('hex');
}

export function getRandomBytes(byteCount: number): Uint8Array {
  return new Uint8Array(randomBytes(byteCount));
}

export function randomUUID(): string {
  return nodeRandomUUID();
}
