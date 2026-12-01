'use client';

/**
 * Sub-navigation shared by every /organization page (ref 4: dark pill nav).
 */

import { usePathname } from 'next/navigation';
import { Building2, Network, Users2, Handshake, Timer, Upload, FlaskConical } from 'lucide-react';
import { PillTabs, Rise, cn, type Lang } from '@/components/nq';

export type OrgTabKey = 'profile' | 'structure' | 'committees' | 'vendors' | 'sla' | 'import' | 'seed';

const TABS: { key: OrgTabKey; href: string; ar: string; en: string; Icon: typeof Building2 }[] = [
  { key: 'profile',    href: '/organization',            ar: 'الملف',           en: 'Profile',    Icon: Building2 },
  { key: 'structure',  href: '/organization/structure',  ar: 'الهيكل',          en: 'Structure',  Icon: Network },
  { key: 'committees', href: '/organization/committees', ar: 'اللجان',          en: 'Committees', Icon: Users2 },
  { key: 'vendors',    href: '/organization/vendors',    ar: 'الموردون',        en: 'Vendors',    Icon: Handshake },
  { key: 'sla',        href: '/organization/sla',        ar: 'مستوى الخدمة',    en: 'SLA',        Icon: Timer },
  { key: 'import',     href: '/organization/import',     ar: 'الاستيراد',       en: 'Import',     Icon: Upload },
  { key: 'seed',       href: '/organization/seed',       ar: 'بيانات تجريبية',  en: 'Seed',       Icon: FlaskConical },
];

function activeKey(pathname: string): OrgTabKey {
  const hit = TABS.filter(t => t.key !== 'profile').find(t => pathname.startsWith(t.href));
  return hit?.key ?? 'profile';
}

export function OrgTabs({ lang, className }: { lang: Lang; className?: string }) {
  const pathname = usePathname() ?? '/organization';
  return (
    <Rise className={cn('mb-6 -mt-2', className)}>
      <PillTabs<OrgTabKey>
        tone="dark"
        layoutKey="org-tabs"
        value={activeKey(pathname)}
        items={TABS.map(t => ({ key: t.key, href: t.href, label: lang === 'ar' ? t.ar : t.en, icon: <t.Icon className="size-3.5" /> }))}
      />
    </Rise>
  );
}

/** Roles allowed to edit organization master data (unchanged from the old pages) */
export const ORG_EDIT_ROLES = ['org_admin', 'platform_admin', 'pmo_director'];
