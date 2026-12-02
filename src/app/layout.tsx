import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Portal E-Voting Digital',
  description:
    'Platform pemilihan digital yang aman, rahasia, dan dapat diaudit untuk organisasi modern.',
};

const themeInitScript = `
  (function() {
    try {
      var saved = localStorage.getItem('evoting-theme');
      var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      if (saved === 'dark' || (!saved && prefersDark)) {
        document.documentElement.classList.add('dark');
      }
    } catch (e) {}
  })();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen font-sans antialiased selection:bg-[var(--brand-accent-soft)] selection:text-[var(--brand-accent-text)]">
        {children}
      </body>
    </html>
  );
}
