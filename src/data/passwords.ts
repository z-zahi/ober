import * as Crypto from 'expo-crypto';

/** What is stored instead of a password: a random salt and the SHA-256 hash of salt + password. */
export type Credentials = { passwordSalt: string; passwordHash: string };

export function hashPassword(password: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${password}`);
}

export async function createCredentials(password: string): Promise<Credentials> {
  const passwordSalt = Array.from(Crypto.getRandomBytes(16), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return { passwordSalt, passwordHash: await hashPassword(password, passwordSalt) };
}

export async function passwordMatches(password: string, credentials: Credentials): Promise<boolean> {
  return (await hashPassword(password, credentials.passwordSalt)) === credentials.passwordHash;
}
