import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Personal Organizer v2 — Smart Life & AI Slip Scanner',
  description:
    'All-in-One Personal Organizer rebuilt with Bun, Next.js, Prisma, NextAuth, Vercel AI SDK (Gemini) & Stripe',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#F4F5FF',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <body className="min-h-screen overflow-x-hidden font-sans">{children}</body>
    </html>
  );
}
