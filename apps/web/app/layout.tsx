import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: {
    default: 'Matchly - Multi-Sport Live Queueing',
    template: '%s | Matchly',
  },
  description:
    'Live multi-court queueing command center for badminton and pickleball clubs with real-time TV displays.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-canvas text-ink antialiased`}>
        {children}
      </body>
    </html>
  );
}
