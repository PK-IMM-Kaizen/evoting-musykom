import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Portal E-Voting Digital',
  description:
    'Platform pemilihan digital yang aman, rahasia, dan dapat diaudit untuk organisasi modern.',
  icons: {
    icon: '/logo/logo-sm.webp',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body className="min-h-screen font-sans antialiased selection:bg-[var(--brand-accent-soft)] selection:text-[var(--brand-accent-text)]">
        {children}
      </body>
    </html>
  );
}
