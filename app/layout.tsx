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
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f1f3ef' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0e0c' },
  ],
  width: 'device-width',
  initialScale: 1,
};

// Applies the saved theme and language before the first paint (no flash).
const boot = `(function(){try{var t=localStorage.getItem('nq_theme');if(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)t='dark';if(t==='dark')document.documentElement.dataset.theme='dark';var l=localStorage.getItem('pmo_locale');if(l==='en'){document.documentElement.lang='en';document.documentElement.dir='ltr';}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700&family=Readex+Pro:wght@200..600&display=swap" rel="stylesheet" />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
