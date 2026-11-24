import type { Metadata, Viewport } from 'next';
import AppProviders from './providers';
import '@/styles/globals.css';
import '@/styles/nilebed.css';

// All pages in this app require authentication and live Firebase data.
// force-dynamic prevents Next.js from attempting static prerender at build time,
// which would fail because Firebase SDK cannot initialize without real env vars.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'Nile Bed | Industrial Spring Manufacturing', template: '%s | Nile Bed' },
  description: 'Spring solutions for mattress and furniture manufacturers in Egypt and international markets. Explore the Nile Bed catalog and discuss your production requirements.',
  keywords: ['mattress spring manufacturer Egypt', 'furniture springs', 'مصنع سوست مراتب', 'Nile Bed'],
  alternates: { canonical: '/' },
  openGraph: { title: 'Nile Bed | Spring Manufacturing', description: 'Industrial spring solutions for mattress and furniture manufacturers.', type: 'website' },
  manifest: '/manifest.json',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'منصة PMO' },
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
