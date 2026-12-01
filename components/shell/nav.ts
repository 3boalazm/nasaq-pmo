import {
  LayoutGrid, Target, Layers3, PieChart, Sprout, FolderKanban, Inbox, PackageCheck, Map, Users2,
  Building2, FileText, ShieldAlert, Gavel, Landmark, Lightbulb, Network, UserCog, Settings2, Database,
  type LucideIcon,
} from 'lucide-react';
import type { UserRole } from '@/lib/types';

export interface NavLeaf {
  href: string;
  ar: string;
  en: string;
  icon: LucideIcon;
  /** extra paths that should mark this item active */
  match?: string[];
  /** key into the live counters the shell fetches */
  count?: 'requests' | 'deliverables' | 'decisions';
  keywords?: string;
}

export interface NavSection {
  id: string;
  ar: string;
  en: string;
  items: NavLeaf[];
  roles?: UserRole[];
}

const STAFF: UserRole[] = ['platform_admin', 'org_admin', 'pmo_director', 'consultant', 'project_manager'];
const LEADS: UserRole[] = ['platform_admin', 'org_admin', 'pmo_director', 'consultant', 'client_executive'];
const ADMIN: UserRole[] = ['platform_admin', 'org_admin', 'pmo_director'];

export const NAV: NavSection[] = [
  {
    id: 'home', ar: '', en: '',
    items: [{ href: '/dashboard', ar: 'الرئيسية', en: 'Home', icon: LayoutGrid, keywords: 'dashboard لوحة' }],
  },
  {
    id: 'strategy', ar: 'الاستراتيجية والمحفظة', en: 'Strategy & portfolio', roles: LEADS,
    items: [
      { href: '/strategy', ar: 'الأهداف الاستراتيجية', en: 'Strategic objectives', icon: Target, keywords: 'okr goals' },
      { href: '/initiatives', ar: 'المبادرات', en: 'Initiatives', icon: Layers3 },
      { href: '/portfolio', ar: 'تحليل المحفظة', en: 'Portfolio analysis', icon: PieChart, keywords: 'bcg' },
      { href: '/benefits', ar: 'المنافع', en: 'Benefits', icon: Sprout },
    ],
  },
  {
    id: 'delivery', ar: 'المشاريع', en: 'Delivery',
    roles: [...STAFF, 'team_member', 'client_executive'],
    items: [
      { href: '/projects', ar: 'كل المشاريع', en: 'All projects', icon: FolderKanban, keywords: 'projects' },
      { href: '/requests', ar: 'طلبات المشاريع', en: 'Project requests', icon: Inbox, count: 'requests' },
      { href: '/deliverables', ar: 'التسليمات', en: 'Deliverables', icon: PackageCheck, count: 'deliverables' },
      { href: '/roadmap', ar: 'خارطة الطريق', en: 'Roadmap', icon: Map, keywords: 'timeline gantt' },
      { href: '/resources', ar: 'الموارد', en: 'Resources', icon: Users2, keywords: 'capacity' },
    ],
  },
  {
    id: 'clients', ar: 'العملاء', en: 'Clients', roles: LEADS,
    items: [
      { href: '/clients', ar: 'العملاء', en: 'Clients', icon: Building2, keywords: 'client 360' },
      { href: '/reports', ar: 'التقارير', en: 'Reports', icon: FileText },
    ],
  },
  {
    id: 'control', ar: 'الحوكمة والتحكم', en: 'Governance & control', roles: STAFF,
    items: [
      { href: '/risks', ar: 'المخاطر', en: 'Risks', icon: ShieldAlert },
      { href: '/decisions', ar: 'القرارات', en: 'Decisions', icon: Gavel, count: 'decisions' },
      { href: '/governance', ar: 'الحوكمة', en: 'Governance', icon: Landmark, keywords: 'raci evidence' },
      { href: '/lessons', ar: 'الدروس المستفادة', en: 'Lessons learned', icon: Lightbulb },
    ],
  },
  {
    id: 'org', ar: 'المنظمة', en: 'Organization', roles: STAFF,
    items: [
      { href: '/organization', ar: 'ملف المنظمة', en: 'Organization', icon: Network, keywords: 'structure committees vendors sla import الهيكل اللجان الموردون' },
    ],
  },
  {
    id: 'admin', ar: 'الإدارة', en: 'Administration', roles: ADMIN,
    items: [
      { href: '/admin/users', ar: 'المستخدمون والصلاحيات', en: 'Users & permissions', icon: UserCog, match: ['/admin'] },
      { href: '/settings', ar: 'الإعدادات', en: 'Settings', icon: Settings2 },
      { href: '/seed', ar: 'البيانات التجريبية', en: 'Demo data', icon: Database },
    ],
  },
];

export function visibleNav(role: UserRole | undefined): NavSection[] {
  return NAV.filter(s => !s.roles || (role && s.roles.includes(role)));
}

export function isActive(pathname: string, item: NavLeaf): boolean {
  const roots = [item.href, ...(item.match ?? [])];
  return roots.some(r => pathname === r || pathname.startsWith(r + '/'));
}
