'use client';

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  listUniversityEntities, listCommittees, listVendors, listSLAs,
} from '@/lib/services/organizationService';
import {
  createClientEngagementProject,
  findExistingEngagementProject,
} from '@/lib/services/engagementService';
import type { UniversityEntity, Committee, Vendor, ServiceLevelAgreement } from '@/lib/types';

const PAGE_TITLE = { ar: 'ملف المنظمة', en: 'Organization Profile' };

type State =
  | { status: 'loading' }
  | { status: 'done'; entities: UniversityEntity[]; committees: Committee[]; vendors: Vendor[]; slas: ServiceLevelAgreement[] };

export default function OrganizationPage() {
  const { profile, locale, user } = useAuth();
  const router = useRouter();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [existingEngId, setExistingEngId] = useState<string | null | undefined>(undefined); // undefined=loading, null=none
  const [creating, setCreating] = useState(false);
  const isAr = locale === 'ar';
  const canEdit = ['org_admin','platform_admin','pmo_director'].includes(profile?.role ?? '');

  const load = useCallback(() => {
    if (!profile?.orgId) return;
    Promise.all([
      listUniversityEntities(profile.orgId),
      listCommittees(profile.orgId),
      listVendors(profile.orgId),
      listSLAs(profile.orgId),
      findExistingEngagementProject(profile.orgId),
    ]).then(([entities, committees, vendors, slas, engId]) => {
      setState({ status: 'done', entities, committees, vendors, slas });
      setExistingEngId(engId);
    }).catch(() => {
      setState({ status: 'done', entities: [], committees: [], vendors: [], slas: [] });
      setExistingEngId(null);
    });
  }, [profile?.orgId]);

  useEffect(() => { load(); }, [load]);

  async function handleCreateEngagement() {
    if (!profile?.orgId || !user) return;
    setCreating(true);
    try {
      const id = await createClientEngagementProject(profile.orgId, user.uid);
      router.push(`/projects/${id}`);
    } catch (e) {
      alert(String(e));
      setCreating(false);
    }
  }

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div dir={isAr ? 'rtl' : 'ltr'} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* Hero */}
        <div style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 14, padding: '22px 26px', borderTop: '3px solid var(--color-gold)' }}>
          <h1 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 800, color: 'var(--navy-mid)', fontFamily: 'var(--font-display-ar)' }}>
            {isAr ? 'بيانات المنظمة — مساحة PMO التقنية' : 'Organization Master Data — ICT PMO Workspace'}
          </h1>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-muted)' }}>
            {isAr ? 'إدارة الهيكل التنظيمي، اللجان، الموردين، واتفاقيات مستوى الخدمة' : 'Manage organizational structure, committees, vendors, and SLA policies'}
          </p>
        </div>

        {/* Client Engagement Project — action card */}
        {canEdit && (
          <div style={{ background: 'linear-gradient(135deg, var(--navy-mid), var(--navy-light))', border: '1px solid var(--gold-border)', borderRadius: 14, padding: '20px 24px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 240 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--gold)', letterSpacing: '.08em', marginBottom: 6 }}>
                  {isAr ? 'مشروع التنفيذ' : 'ENGAGEMENT PROJECT'}
                </div>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', marginBottom: 4, lineHeight: 1.4 }}>
                  {isAr ? 'إنشاء مشروع تنفيذ الجهة' : 'Create Client Engagement Project'}
                </div>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,.55)', lineHeight: 1.6 }}>
                  {isAr
                    ? 'ينشئ مشروعاً مستقلاً يمثل عملية تطبيق وتخصيص المنصة للجهة — منفصل تماماً عن مشاريع الجهة التشغيلية.'
                    : 'Creates a standalone project representing platform implementation/customization — fully separate from the client\'s operational portfolio projects.'}
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flexShrink: 0 }}>
                {existingEngId ? (
                  <>
                    <div style={{ fontSize: 11, color: 'rgba(255,255,255,.5)', textAlign: 'center' }}>
                      {isAr ? '✅ مشروع التنفيذ موجود' : '✅ Engagement project exists'}
                    </div>
                    <Link href={`/projects/${existingEngId}`} style={{ padding: '9px 20px', background: 'var(--gold)', color: 'var(--navy)', borderRadius: 9, fontSize: 13, fontWeight: 700, textDecoration: 'none', textAlign: 'center', display: 'block' }}>
                      {isAr ? '→ عرض المشروع' : '→ View Project'}
                    </Link>
                  </>
                ) : existingEngId === null ? (
                  <button
                    onClick={handleCreateEngagement}
                    disabled={creating}
                    style={{ padding: '10px 22px', background: creating ? '#94a3b8' : 'linear-gradient(135deg, var(--gold), var(--gold-light))', color: 'var(--navy)', border: 'none', borderRadius: 9, fontSize: 13, fontWeight: 800, cursor: creating ? 'not-allowed' : 'pointer', boxShadow: creating ? 'none' : '0 4px 16px rgba(201,152,58,.4)', whiteSpace: 'nowrap' }}
                  >
                    {creating ? (isAr ? '⏳ جارٍ الإنشاء...' : '⏳ Creating...') : (isAr ? '+ إنشاء مشروع التنفيذ' : '+ Create Engagement Project')}
                  </button>
                ) : (
                  <div className="skeleton" style={{ width: 160, height: 38, borderRadius: 9 }} />
                )}
              </div>
            </div>
          </div>
        )}

        {/* Loading stats */}
        {state.status === 'loading' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12 }}>
            {[1,2,3,4].map(i => <div key={i} className="skeleton" style={{ height: 90, borderRadius: 12 }} />)}
          </div>
        )}

        {state.status === 'done' && (() => {
          const { entities, committees, vendors, slas } = state;
          const hasAny = entities.length + committees.length + vendors.length + slas.length > 0;
          const stats = [
            { label: isAr ? 'الكيانات' : 'Entities',  value: entities.length,  href: '/organization/structure',  icon: '🏢' },
            { label: isAr ? 'اللجان'  : 'Committees', value: committees.length, href: '/organization/committees', icon: '🏛️' },
            { label: isAr ? 'الموردون': 'Vendors',    value: vendors.length,    href: '/organization/vendors',    icon: '🤝' },
            { label: 'SLA',                            value: slas.length,       href: '/organization/sla',        icon: '📋' },
          ];
          return (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12 }}>
                {stats.map(s => (
                  <Link key={s.href} href={s.href} style={{ textDecoration: 'none' }}>
                    <div className="card" style={{ padding: '16px 18px', cursor: 'pointer', borderTop: '2px solid var(--gold-border)' }}>
                      <div style={{ fontSize: 22, marginBottom: 6 }}>{s.icon}</div>
                      <div style={{ fontSize: 26, fontWeight: 800, color: s.value === 0 ? 'var(--color-text-muted)' : 'var(--navy-mid)', fontFamily: 'var(--font-display-ar)' }}>{s.value}</div>
                      <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 3 }}>{s.label}</div>
                    </div>
                  </Link>
                ))}
              </div>
              {!hasAny && (
                <div style={{ background: 'var(--color-bg-card)', border: '1px dashed var(--color-border)', borderRadius: 14, padding: '40px 24px', textAlign: 'center' }}>
                  <div style={{ fontSize: 36, marginBottom: 12 }}>🏛️</div>
                  <p style={{ margin: '0 0 6px', fontWeight: 600, color: 'var(--navy-mid)' }}>{isAr ? 'لا توجد بيانات حتى الآن' : 'No data yet'}</p>
                  <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--color-text-muted)', maxWidth: 440, marginInline: 'auto', lineHeight: 1.7 }}>
                    {isAr ? 'لا توجد بيانات حتى الآن. يمكنك إضافة البيانات يدويًا أو استيرادها لاحقًا.' : 'No data yet. You can add records manually or import them later.'}
                  </p>
                  <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                    <Link href="/organization/structure" style={{ padding: '8px 18px', background: 'var(--gold)', color: 'var(--navy)', borderRadius: 8, fontSize: 13, fontWeight: 700, textDecoration: 'none' }}>{isAr ? '+ إضافة جهة' : '+ Add Entity'}</Link>
                    <Link href="/organization/import" style={{ padding: '8px 18px', background: 'transparent', color: 'var(--navy-mid)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>{isAr ? '📥 استيراد البيانات' : '📥 Import Data'}</Link>
                  </div>
                </div>
              )}
              <div className="card" style={{ padding: '18px 22px' }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--navy-mid)', marginBottom: 14 }}>{isAr ? '🗂️ تصفح الأقسام' : '🗂️ Browse Sections'}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10 }}>
                  {[
                    { href: '/organization/structure',  icon: '🏗️', ar: 'الهيكل التنظيمي',  en: 'Org Structure' },
                    { href: '/organization/committees', icon: '🏛️', ar: 'اللجان',            en: 'Committees' },
                    { href: '/organization/vendors',    icon: '🤝', ar: 'الموردون',          en: 'Vendors' },
                    { href: '/organization/sla',        icon: '📋', ar: 'سياسات SLA',        en: 'SLA Policies' },
                    { href: '/organization/import',     icon: '📥', ar: 'استيراد البيانات',  en: 'Import Data' },
                  ].map(nav => (
                    <Link key={nav.href} href={nav.href} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', borderRadius: 10, border: '1px solid var(--color-border)', background: 'var(--color-bg)', color: 'var(--navy-mid)', textDecoration: 'none', fontSize: 13, fontWeight: 600 }}>
                      <span style={{ fontSize: 18 }}>{nav.icon}</span>
                      <span>{isAr ? nav.ar : nav.en}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </>
          );
        })()}
      </div>
    </AppShell>
  );
}
