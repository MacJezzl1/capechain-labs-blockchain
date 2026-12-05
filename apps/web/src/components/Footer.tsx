'use client';

import Image from 'next/image';

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#04060A] py-10">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="relative h-8 w-8 overflow-hidden rounded-lg border border-white/15 bg-[#15181E]">
            <Image src="/logo.png" alt="CapeChain" fill className="object-cover" />
          </div>
          <div>
            <div className="font-display text-sm font-bold text-white">
              CapeChain Labs (Pty) Ltd
            </div>
            <div className="text-xs text-slate-400">
              Cape Town, South Africa · Zero-Paid-Service Showcase Architecture
            </div>
          </div>
        </div>

        <div className="max-w-md text-left text-xs text-slate-400 sm:text-right">
          <span className="font-semibold text-cyan-300">
            Showcase Network Notice:
          </span>{' '}
          CapeChain runs real SHA-256 Proof-of-Work, Ed25519 signatures, and P2P
          consensus for technical demonstration. It is a showcase network, not a
          live financial product.
        </div>
      </div>
    </footer>
  );
}
