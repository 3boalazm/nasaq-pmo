import type { Metadata, Viewport } from 'next';
import AppProviders from './providers';
import '@/styles/globals.css';

// All pages in this app require authentication and live Firebase data.
// force-dynamic prevents Next.js from attempting static prerender at build time,
// which would fail because Firebase SDK cannot initialize without real env vars.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'نسق PMO | إدارة المحافظ وتنفيذ الاستراتيجية', template: '%s | نسق PMO' },
  description: 'نسق PMO: الأهداف الاستراتيجية والمحافظ والمشاريع والمخاطر والحوكمة، مربوطة بتنفيذ وكلاء نسق.',
  manifest: '/manifest.json',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'نسق PMO' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#0f1f3d',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,400;0,700;1,400&family=Cairo:wght@400;500;600;700;800&family=Cormorant+Garamond:ital,wght@0,600;0,700;1,600&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
