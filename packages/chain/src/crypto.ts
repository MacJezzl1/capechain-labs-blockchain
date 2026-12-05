import * as ed25519 from '@noble/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import { sha512 } from '@noble/hashes/sha512';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import type {
  BlockHeader,
  Keypair,
  Transaction,
  UnsignedTransaction,
} from './types.js';

// Enable synchronous Ed25519 operations in Node & browser
ed25519.etc.sha512Sync = (...m: Uint8Array[]) =>
  sha512(ed25519.etc.concatBytes(...m));

export function sha256Hex(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? utf8ToBytes(input) : input;
  return bytesToHex(sha256(bytes));
}

/**
 * Deterministic canonical JSON stringification with sorted keys.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalJson).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return (
    '{' +
    keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',') +
    '}'
  );
}

/**
 * Derive a CapeChain address from a 32-byte hex Ed25519 public key.
 * Format: `cape1` + first 40 hex chars of SHA-256(publicKey).
 */
export function deriveAddress(publicKeyHex: string): string {
  const normalized = publicKeyHex.toLowerCase();
  const digest = sha256Hex(normalized);
  return `cape1${digest.slice(0, 40)}`;
}

export function isValidAddress(address: string): boolean {
  return /^cape1[0-9a-f]{40}$/.test(address);
}

export function generateKeypair(): Keypair {
  const privBytes = ed25519.utils.randomPrivateKey();
  const pubBytes = ed25519.getPublicKey(privBytes);
  const privateKey = bytesToHex(privBytes);
  const publicKey = bytesToHex(pubBytes);
  const address = deriveAddress(publicKey);
  return { privateKey, publicKey, address };
}

export function keypairFromPrivateKey(privateKeyHex: string): Keypair {
  const clean = privateKeyHex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(clean)) {
    throw new Error('Invalid Ed25519 private key: expected 64 hex characters');
  }
  const privBytes = hexToBytes(clean);
  const pubBytes = ed25519.getPublicKey(privBytes);
  const publicKey = bytesToHex(pubBytes);
  const address = deriveAddress(publicKey);
  return { privateKey: clean, publicKey, address };
}

export function serializeUnsignedTx(tx: UnsignedTransaction): string {
  return canonicalJson({
    type: tx.type,
    from: tx.from,
    to: tx.to,
    amount: tx.amount,
    fee: tx.fee,
    nonce: tx.nonce,
    timestamp: tx.timestamp,
    payload: tx.payload ?? null,
    publicKey: tx.publicKey,
  });
}

export function computeTransactionId(tx: UnsignedTransaction): string {
  return sha256Hex(serializeUnsignedTx(tx));
}

export function signTransaction(
  unsigned: UnsignedTransaction,
  privateKeyHex: string
): Transaction {
  const id = computeTransactionId(unsigned);
  const sigBytes = ed25519.sign(utf8ToBytes(id), hexToBytes(privateKeyHex));
  return {
    ...unsigned,
    id,
    signature: bytesToHex(sigBytes),
  };
}

export function verifyTransactionSignature(tx: Transaction): boolean {
  if (tx.type === 'COINBASE') {
    return true;
  }
  try {
    if (!/^[0-9a-f]{64}$/.test(tx.publicKey)) return false;
    if (!/^[0-9a-f]{128}$/.test(tx.signature)) return false;
    if (deriveAddress(tx.publicKey) !== tx.from) return false;
    const expectedId = computeTransactionId(tx);
    if (tx.id !== expectedId) return false;
    return ed25519.verify(
      hexToBytes(tx.signature),
      utf8ToBytes(tx.id),
      hexToBytes(tx.publicKey)
    );
  } catch {
    return false;
  }
}

export function computeMerkleRoot(txIds: string[]): string {
  if (txIds.length === 0) {
    return sha256Hex('CAPECHAIN_EMPTY_MERKLE');
  }
  let level = [...txIds];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? left; // Duplicate last if odd
      next.push(sha256Hex(`${left}:${right}`));
    }
    level = next;
  }
  return level[0];
}

export function computeBlockHash(header: BlockHeader): string {
  return sha256Hex(
    `${header.index}|${header.timestamp}|${header.prevHash}|${header.merkleRoot}|${header.nonce}|${header.difficulty}`
  );
}

export function computeTokenId(
  creator: string,
  nonce: number,
  symbol: string
): string {
  return `cpt_${sha256Hex(`${creator}:${nonce}:${symbol.toUpperCase()}`).slice(0, 16)}`;
}
