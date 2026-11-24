'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import type { Locale, UserRole } from '@/lib/types';

// ─── Props ──────────────────────────────────────────────────────────────────

interface SidebarProps {
  locale?: Locale;
  collapsed?: boolean;
  onCollapse?: () => void;
}

// ─── Nav Item / Group Types ──────────────────────────────────────────────────

interface NavItem {
  href: string;
  labelAr: string;
  labelEn: string;
  icon: React.ReactNode;
  comingSoon?: boolean;
}

interface NavGroup {
  id: string;
  labelAr: string;
  labelEn: string;
  items: NavItem[];
  /**
   * Roles that can see this group.
   * Empty / undefined = visible to ALL authenticated users.
   */
  visibleTo?: UserRole[];
}

// ─── Icons (inline SVG — zero dependencies) ─────────────────────────────────

const I = ({ d, size = 16 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

const Icons = {
  home:      <I d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z M9 22V12h6v10" />,
  myWork:    <I d="M9 11l3 3L22 4 M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />,
  bell:      <I d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9 M13.73 21a2 2 0 01-3.46 0" />,
  building:  <I d="M3 21h18 M5 21V7l8-4 9 4v14 M9 21v-4h6v4" />,
  target:    <I d="M12 22c5.52 0 10-4.48 10-10S17.52 2 12 2 2 6.48 2 12s4.48 10 10 10zm0-6a4 4 0 100-8 4 4 0 000 8z" />,
  users:     <I d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2 M23 21v-2a4 4 0 00-3-3.87 M16 3.13a4 4 0 010 7.75 M9 7a4 4 0 100 8 4 4 0 000-8z" />,
  folder:    <I d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z" />,
  workspace: <I d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z" />,
  box:       <I d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z" />,
  report:    <I d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8" />,
  chart:     <I d="M18 20V10 M12 20V4 M6 20v-6" />,
  alert:     <I d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z M12 9v4 M12 17h.01" />,
  issue:     <I d="M12 22c5.52 0 10-4.48 10-10S17.52 2 12 2 2 6.48 2 12s4.48 10 10 10zm0-6v-4 M12 8h.01" />,
  bolt:      <I d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />,
  userPlus:  <I d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2 M9 7a4 4 0 100 8 4 4 0 000-8z M20 8v6 M23 11h-6" />,
  lock:      <I d="M19 11H5a2 2 0 00-2 2v7a2 2 0 002 2h14a2 2 0 002-2v-7a2 2 0 00-2-2z M17 11V7a5 5 0 00-10 0v4" />,
  settings:  <I d="M12 15a3 3 0 100-6 3 3 0 000 6z M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" />,
  log:       <I d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z M14 2v6h6 M12 18v-6 M9 15h6" />,
};

// ─── Navigation Definition ────────────────────────────────────────────────────
//
// visibleTo controls which roles see each group.
// Items inside a group can be further flagged comingSoon to disable/mute them.
// Routes that don't exist yet MUST be comingSoon: true to avoid dead links.
//
// Implemented routes (safe to link):
//   /dashboard  /clients  /clients/[id]  /clients/[id]/goals
//   /projects   /projects/new  /projects/[id]
//   /requests   /risks  /decisions  /governance  /settings
// ─────────────────────────────────────────────────────────────────────────────

const NAV_GROUPS: NavGroup[] = [

  // ── WORKSPACE ─────────────────────────────────────────────────────────────
  {
    id: 'workspace',
    labelAr: 'مساحة العمل',
    labelEn: 'Workspace',
    items: [
      {
        href: '/dashboard',
        icon: Icons.home,
        labelAr: 'الرئيسية',
        labelEn: 'Home',
      },
    ],
  },

  // ── CLIENTS ───────────────────────────────────────────────────────────────
  {
    id: 'clients',
    labelAr: 'العملاء',
    labelEn: 'Clients',
    visibleTo: [
      'platform_admin', 'org_admin', 'pmo_director',
      'consultant', 'client_executive',
    ],
    items: [
      {
        href: '/clients',
        icon: Icons.building,
        labelAr: 'ملف العميل 360',
        labelEn: 'Client 360',
      },
      {
        href: '/clients',
        icon: Icons.target,
        labelAr: 'أهداف العملاء',
        labelEn: 'Client Goals',
      },
    ],
  },

  // ── PROJECTS ──────────────────────────────────────────────────────────────
  {
    id: 'projects',
    labelAr: 'المشاريع',
    labelEn: 'Projects',
    visibleTo: [
      'platform_admin', 'org_admin', 'pmo_director',
      'consultant', 'project_manager', 'team_member', 'client_executive',
    ],
    items: [
      {
        href: '/projects',
        icon: Icons.folder,
        labelAr: 'كل المشاريع',
        labelEn: 'All Projects',
      },
      {
        href: '/deliverables',
        icon: Icons.box,
        labelAr: 'التسليمات',
        labelEn: 'Deliverables',
      },
      {
        href: '/requests',
        icon: Icons.log,
        labelAr: 'طلبات المشاريع',
        labelEn: 'Project Requests',
      },
      {
        href: '/roadmap',
        icon: Icons.chart,
        labelAr: 'خارطة الطريق',
        labelEn: 'Roadmap',
      },
    ],
  },

  // ── REPORTING ─────────────────────────────────────────────────────────────
  {
    id: 'reporting',
    labelAr: 'التقارير',
    labelEn: 'Reporting',
    visibleTo: [
      'platform_admin', 'org_admin', 'pmo_director',
      'consultant', 'client_executive',
    ],
    items: [
      {
        href: '/reports',
        icon: Icons.report,
        labelAr: 'تقارير العملاء',
        labelEn: 'Client Reports',
      },
      {
        href: '/strategy',
        icon: Icons.target,
        labelAr: 'الأهداف الاستراتيجية',
        labelEn: 'Strategy',
      },
    ],
  },

  // ── CONTROL ───────────────────────────────────────────────────────────────
  {
    id: 'control',
    labelAr: 'التحكم',
    labelEn: 'Control',
    visibleTo: [
      'platform_admin', 'org_admin', 'pmo_director',
      'consultant', 'project_manager',
    ],
    items: [
      {
        href: '/risks',
        icon: Icons.alert,
        labelAr: 'المخاطر',
        labelEn: 'Risks',
      },
      {
        href: '/decisions',
        icon: Icons.bolt,
        labelAr: 'القرارات',
        labelEn: 'Decisions',
      },
    ],
  },

  // ── ICT PMO WORKSPACE ─────────────────────────────────────────────────────
  {
    id: 'ict_pmo',
    labelAr: 'مساحة PMO التقنية',
    labelEn: 'ICT PMO Workspace',
    visibleTo: [
      'platform_admin', 'org_admin', 'pmo_director',
      'consultant', 'project_manager',
    ],
    items: [
      {
        href: '/organization',
        icon: Icons.building,
        labelAr: 'ملف المنظمة',
        labelEn: 'Organization Profile',
      },
      {
        href: '/organization/structure',
        icon: Icons.workspace,
        labelAr: 'الهيكل التنظيمي',
        labelEn: 'Structure',
      },
      {
        href: '/organization/committees',
        icon: Icons.users,
        labelAr: 'اللجان',
        labelEn: 'Committees',
      },
      {
        href: '/organization/vendors',
        icon: Icons.myWork,
        labelAr: 'الموردون',
        labelEn: 'Vendors',
      },
      {
        href: '/organization/sla',
        icon: Icons.log,
        labelAr: 'سياسات SLA',
        labelEn: 'SLA Policies',
      },
      {
        href: '/organization/import',
        icon: Icons.box,
        labelAr: 'استيراد البيانات',
        labelEn: 'Import Data',
      },
    ],
  },
];


// ─── Administration items (role-gated separately) ─────────────────────────────

const ADMIN_ITEMS: NavItem[] = [
  {
    href: '/admin/users',
    icon: Icons.userPlus,
    labelAr: 'المستخدمون والصلاحيات',
    labelEn: 'Users & Permissions',
  },
  {
    href: '/settings',
    icon: Icons.settings,
    labelAr: 'الإعدادات',
    labelEn: 'Settings',
  },
  {
    href: '/seed',
    icon: Icons.box,
    labelAr: 'البيانات التجريبية',
    labelEn: 'Seed Data',
    comingSoon: false,
  },
];

// ─── Role → visible group ids ─────────────────────────────────────────────────

function isGroupVisible(group: NavGroup, role: UserRole | undefined): boolean {
  if (!group.visibleTo || group.visibleTo.length === 0) return true;
  if (!role) return false;
  return group.visibleTo.includes(role);
}

function canSeeAdmin(role: UserRole | undefined): boolean {
  return role === 'org_admin' || role === 'platform_admin' || role === 'pmo_director';
}

// ─── Sidebar Component ────────────────────────────────────────────────────────

export default function Sidebar({ locale: localeProp, collapsed = false, onCollapse }: SidebarProps) {
  const pathname = usePathname();
  const { profile, locale: authLocale } = useAuth();

  const isAr = (localeProp ?? authLocale) === 'ar';
  const role  = profile?.role as UserRole | undefined;

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + '/');

  const visibleGroups = NAV_GROUPS.filter(g => isGroupVisible(g, role));

  return (
    <aside
      className="sidebar"
      style={{
        width: collapsed ? 60 : 244,
        minHeight: '100vh',
        background: 'var(--navy)',
        display: 'flex',
        flexDirection: 'column',
        paddingBottom: 24,
        overflowY: 'auto',
        overflowX: 'hidden',
        transition: 'width 0.25s ease',
        flexShrink: 0,
        borderInlineEnd: '1px solid rgba(201,152,58,.1)',
      }}
    >
      {/* ── Logo ─────────────────────────────────────── */}
      <div style={{
        padding: collapsed ? '18px 0' : '18px 16px',
        borderBottom: '1px solid rgba(201,152,58,.12)',
        marginBottom: 12,
        display: 'flex',
        alignItems: 'center',
        justifyContent: collapsed ? 'center' : 'space-between',
        background: 'rgba(201,152,58,.04)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, overflow: 'hidden' }}>
          {/* Gold hexagon logo */}
          <div style={{ flexShrink: 0, width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg viewBox="0 0 40 40" width={34} height={34}>
              <polygon points="20,2 36,11 36,29 20,38 4,29 4,11" fill="none" stroke="#c9983a" strokeWidth="1.5" />
              <polygon points="20,8 31,14.5 31,25.5 20,32 9,25.5 9,14.5" fill="#c9983a" opacity=".12" />
              <path d="M16 20l3 3 6-7" stroke="#c9983a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </svg>
          </div>
          {!collapsed && (
            <div style={{ overflow: 'hidden' }}>
              <div style={{
                fontSize: 13, fontWeight: 700, color: '#fff', lineHeight: 1.2,
                fontFamily: 'var(--font-display-ar)',
                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              }}>
                {isAr ? 'منصة تنفيذ PMO' : 'PMO Platform'}
              </div>
              <div style={{ fontSize: 10, color: 'var(--gold)', marginTop: 2, letterSpacing: '.05em', fontWeight: 600 }}>
                {isAr ? 'من الهدف إلى الأثر' : 'STRATEGY TO IMPACT'}
              </div>
            </div>
          )}
        </div>

        {!collapsed && onCollapse && (
          <button onClick={onCollapse} style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'rgba(255,255,255,0.3)', padding: 4, flexShrink: 0,
            borderRadius: 6, transition: 'color .15s',
          }}
          onMouseEnter={e => (e.currentTarget.style.color = 'var(--gold)')}
          onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.3)')}>
            <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M11 19l-7-7 7-7M18 19l-7-7 7-7" />
            </svg>
          </button>
        )}
        {collapsed && onCollapse && (
          <button onClick={onCollapse} style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'rgba(255,255,255,0.3)', padding: 4,
            borderRadius: 6, transition: 'color .15s',
          }}
          onMouseEnter={e => (e.currentTarget.style.color = 'var(--gold)')}
          onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.3)')}>
            <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M13 5l7 7-7 7M6 5l7 7-7 7" />
            </svg>
          </button>
        )}
      </div>

      {/* Nav Groups */}
      <nav style={{ flex: 1, padding: '0 8px' }}>
        {visibleGroups.map(group => (
          <div key={group.id} style={{ marginBottom: 4 }}>
            {!collapsed && (
              <div style={{
                padding: '12px 12px 4px',
                fontSize: 9.5, fontWeight: 700,
                letterSpacing: '0.1em',
                color: 'rgba(201,152,58,.45)',
                textTransform: 'uppercase',
              }}>
                {isAr ? group.labelAr : group.labelEn}
              </div>
            )}
            {collapsed && <div style={{ height: 8 }} />}

            {group.items.map(item => (
              <NavLink
                key={item.labelEn + item.href}
                item={item}
                active={!item.comingSoon && isActive(item.href)}
                isAr={isAr}
                collapsed={collapsed}
              />
            ))}
          </div>
        ))}

        {/* Administration — org_admin / platform_admin only */}
        {canSeeAdmin(role) && (
          <div style={{ marginTop: 8 }}>
            {!collapsed && (
              <div style={{
                padding: '10px 8px 4px', fontSize: 10, fontWeight: 600,
                letterSpacing: '0.08em', color: 'rgba(255,255,255,0.35)',
                textTransform: 'uppercase',
              }}>
                {isAr ? 'الإدارة' : 'Administration'}
              </div>
            )}
            {ADMIN_ITEMS.map(item => (
              <NavLink
                key={item.labelEn}
                item={item}
                active={!item.comingSoon && isActive(item.href)}
                isAr={isAr}
                collapsed={collapsed}
              />
            ))}
          </div>
        )}
      </nav>

      {/* ── User footer ───────────────────────────── */}
      {profile && !collapsed && (
        <div style={{
          margin: '12px 10px 0',
          padding: '12px 14px',
          borderRadius: 10,
          background: 'rgba(201,152,58,.08)',
          border: '1px solid rgba(201,152,58,.15)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              width: 30, height: 30, borderRadius: '50%',
              background: 'linear-gradient(135deg, var(--gold), var(--gold-light))',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 12, fontWeight: 800, color: 'var(--navy)',
              flexShrink: 0,
            }}>
              {profile.displayName?.[0]?.toUpperCase() || 'U'}
            </div>
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {profile.displayName}
              </div>
              <div style={{ fontSize: 10, color: 'var(--gold)', marginTop: 1, fontWeight: 600 }}>
                {RoleLabel[role ?? '']?.[isAr ? 'ar' : 'en'] ?? role ?? ''}
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

// ─── NavLink ──────────────────────────────────────────────────────────────────

function NavLink({ item, active, isAr, collapsed }: {
  item: NavItem;
  active: boolean;
  isAr: boolean;
  collapsed?: boolean;
}) {
  const label = isAr ? item.labelAr : item.labelEn;

  const base: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: collapsed ? 'center' : 'flex-start',
    gap: collapsed ? 0 : 9,
    padding: collapsed ? '9px 0' : '8px 12px',
    borderRadius: 8,
    marginBottom: 2,
    fontSize: 13,
    fontWeight: active ? 700 : 400,
    color: active ? '#fff' : 'rgba(255,255,255,.52)',
    background: active
      ? 'linear-gradient(90deg, rgba(201,152,58,.22), rgba(201,152,58,.10))'
      : 'transparent',
    borderInlineStart: active ? '2px solid var(--gold)' : '2px solid transparent',
    textDecoration: 'none',
    transition: 'all 0.18s',
    cursor: item.comingSoon ? 'default' : 'pointer',
    opacity: item.comingSoon ? 0.38 : 1,
    position: 'relative',
  };

  const content = (
    <>
      <span style={{ color: active ? 'var(--color-gold)' : 'inherit', flexShrink: 0 }}>
        {item.icon}
      </span>
      {!collapsed && (
        <>
          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {label}
          </span>
          {active && (
            <span style={{
              width: 4, height: 4, borderRadius: '50%',
              background: 'var(--color-gold)', flexShrink: 0,
            }} />
          )}
          {item.comingSoon && (
            <span style={{
              fontSize: 9, padding: '1px 5px',
              background: 'rgba(255,255,255,0.08)',
              borderRadius: 4, color: 'rgba(255,255,255,0.35)',
              flexShrink: 0,
            }}>
              {isAr ? 'قريباً' : 'Soon'}
            </span>
          )}
        </>
      )}
    </>
  );

  if (item.comingSoon) {
    return <div style={base} title={label}>{content}</div>;
  }

  return (
    <Link href={item.href} style={base} title={collapsed ? label : undefined}>
      {content}
    </Link>
  );
}

// ─── Role Labels ──────────────────────────────────────────────────────────────

const RoleLabel: Record<string, { ar: string; en: string }> = {
  platform_admin:     { ar: 'مدير المنصة',    en: 'Platform Admin' },
  org_admin:          { ar: 'مدير النظام',     en: 'Org Admin' },
  pmo_director:       { ar: 'مدير PMO',        en: 'PMO Director' },
  consultant:         { ar: 'مستشار',          en: 'Consultant' },
  project_manager:    { ar: 'مدير مشروع',      en: 'Project Manager' },
  team_member:        { ar: 'عضو فريق',         en: 'Team Member' },
  project_sponsor:    { ar: 'راعي المشروع',    en: 'Project Sponsor' },
  client_executive:   { ar: 'مسؤول عميل',      en: 'Client Executive' },
  client_stakeholder: { ar: 'مصلحة عميل',      en: 'Client Stakeholder' },
};
