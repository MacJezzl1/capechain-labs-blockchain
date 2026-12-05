'use client';

import * as ed25519 from '@noble/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import { sha512 } from '@noble/hashes/sha512';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import type { Transaction, TransactionType, WalletKeypair } from './types';

ed25519.etc.sha512Sync = (...m: Uint8Array[]) =>
  sha512(ed25519.etc.concatBytes(...m));

const MAX_HASH_TARGET = (1n << 256n) - 1n;

export function sha256Hex(input: string): string {
  return bytesToHex(sha256(utf8ToBytes(input)));
}

function canonicalJson(value: unknown): string {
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

export function deriveAddress(publicKeyHex: string): string {
  return `cape1${sha256Hex(publicKeyHex.toLowerCase()).slice(0, 40)}`;
}

export function generateBrowserKeypair(): WalletKeypair {
  const priv = ed25519.utils.randomPrivateKey();
  const pub = ed25519.getPublicKey(priv);
  const privateKey = bytesToHex(priv);
  const publicKey = bytesToHex(pub);
  return {
    privateKey,
    publicKey,
    address: deriveAddress(publicKey),
  };
}

export function importBrowserKeypair(privateKeyHex: string): WalletKeypair {
  const clean = privateKeyHex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(clean)) {
    throw new Error('Private key must be 64 hex characters');
  }
  const pub = ed25519.getPublicKey(hexToBytes(clean));
  const publicKey = bytesToHex(pub);
  return {
    privateKey: clean,
    publicKey,
    address: deriveAddress(publicKey),
  };
}

export function signBrowserTransaction(params: {
  wallet: WalletKeypair;
  type: Exclude<TransactionType, 'COINBASE'>;
  to: string;
  amount: number;
  fee: number;
  nonce: number;
  payload?: Record<string, unknown>;
}): Transaction {
  const unsigned = {
    type: params.type,
    from: params.wallet.address,
    to: params.to,
    amount: params.amount,
    fee: params.fee,
    nonce: params.nonce,
    timestamp: Date.now(),
    payload: params.payload,
    publicKey: params.wallet.publicKey,
  };

  const serialized = canonicalJson({
    type: unsigned.type,
    from: unsigned.from,
    to: unsigned.to,
    amount: unsigned.amount,
    fee: unsigned.fee,
    nonce: unsigned.nonce,
    timestamp: unsigned.timestamp,
    payload: unsigned.payload ?? null,
    publicKey: unsigned.publicKey,
  });

  const id = sha256Hex(serialized);
  const sig = ed25519.sign(utf8ToBytes(id), hexToBytes(params.wallet.privateKey));

  return {
    ...unsigned,
    id,
    signature: bytesToHex(sig),
  };
}

export function computeBlockHeaderHash(header: {
  index: number;
  timestamp: number;
  prevHash: string;
  merkleRoot: string;
  nonce: number;
  difficulty: number;
}): string {
  return sha256Hex(
    `${header.index}|${header.timestamp}|${header.prevHash}|${header.merkleRoot}|${header.nonce}|${header.difficulty}`
  );
}

export function hashMeetsDifficulty(hashHex: string, difficulty: number): boolean {
  const target = MAX_HASH_TARGET / BigInt(Math.max(1, Math.floor(difficulty)));
  return BigInt('0x' + hashHex) <= target;
}
