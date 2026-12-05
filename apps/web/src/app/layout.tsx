import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CapeChain Blockchain | CapeChain Labs',
  description:
    'Live Proof-of-Work showcase blockchain, 3D block explorer, Ed25519 wallet, and CAPE-20 Token Studio engineered by CapeChain Labs in South Africa.',
  icons: {
    icon: '/logo.png',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body
        className="font-sans antialiased selection:bg-cyan-500/30 selection:text-cyan-100"
        style={
          {
            '--font-inter': "'Inter', ui-sans-serif, system-ui, -apple-system, sans-serif",
            '--font-space-grotesk':
              "'Space Grotesk', 'Inter', ui-sans-serif, system-ui, sans-serif",
          } as React.CSSProperties
        }
      >
        {children}
      </body>
    </html>
  );
}
