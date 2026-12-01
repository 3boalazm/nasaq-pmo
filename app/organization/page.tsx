'use client';

/**
 * Organization profile — UI v2. Refs 4 (dark sub-nav), 11 (profile card + tiles),
 * 2 (mini stats). See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Network, Users2, Handshake, Timer, Upload, Plus, Rocket, CheckCircle2, ArrowUpLeft, ArrowUpRight, Building2 } from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { OrgTabs, ORG_EDIT_ROLES } from '@/components/org/OrgTabs';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  listUniversityEntities, listCommittees, listVendors, listSLAs,
} from '@/lib/services/organizationService';
import {
  createClientEngagementProject,
  findExistingEngagementProject,
} from '@/lib/services/engagementService';
import type { UniversityEntity, Committee, Vendor, ServiceLevelAgreement } from '@/lib/types';
import {
  PageHeader, Card, CardHead, Button, Chip, Stagger, Rise, KpiCard, MiniStat, ProfileCard, EmptyState, Skeleton,
  IconTile, fmtNum, cn, ROLE, type Lang,
} from '@/components/nq';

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
  const lang: Lang = locale;
  const isAr = lang === 'ar';
  const canEdit = ORG_EDIT_ROLES.includes(profile?.role ?? '');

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

  const sections = [
    { href: '/organization/structure',  Icon: Network,   ar: 'الهيكل التنظيمي',  en: 'Org structure',  bodyAr: 'الجهات والإدارات وتسلسلها',          bodyEn: 'Units, departments and their hierarchy' },
    { href: '/organization/committees', Icon: Users2,    ar: 'اللجان',            en: 'Committees',     bodyAr: 'لجان الحوكمة ودورية اجتماعاتها',     bodyEn: 'Governance committees and their meeting rhythm' },
    { href: '/organization/vendors',    Icon: Handshake, ar: 'الموردون',          en: 'Vendors',        bodyAr: 'الموردون والشركاء والعقود النشطة',  bodyEn: 'Vendors, partners and active contracts' },
    { href: '/organization/sla',        Icon: Timer,     ar: 'سياسات SLA',        en: 'SLA policies',   bodyAr: 'أوقات الاستجابة والحل والإتاحة',     bodyEn: 'Response, resolution and uptime targets' },
    { href: '/organization/import',     Icon: Upload,    ar: 'استيراد البيانات',  en: 'Import data',    bodyAr: 'رفع البيانات من ملفات Excel وCSV',    bodyEn: 'Bring data in from Excel and CSV files' },
  ];

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        title={isAr ? 'ملف المنظمة' : 'Organization profile'}
        subtitle={isAr ? 'إدارة الهيكل التنظيمي واللجان والموردين واتفاقيات مستوى الخدمة.' : 'Manage the organizational structure, committees, vendors and SLA policies.'}
        actions={canEdit ? <>
          <Button variant="secondary" href="/organization/import" icon={<Upload className="size-4" />}>{isAr ? 'استيراد' : 'Import'}</Button>
          <Button href="/organization/structure" icon={<Plus className="size-4" />}>{isAr ? 'إضافة جهة' : 'Add unit'}</Button>
        </> : undefined}
      />
      <OrgTabs lang={lang} />

      <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4 mb-4">
        {/* Profile card (ref 11) */}
        <ProfileCard
          className="xl:col-span-7"
          avatar={<IconTile tone="dark" size={56}><Building2 className="size-6" /></IconTile>}
          tags={<><Chip tone="brand" size="xs">{isAr ? 'مساحة PMO التقنية' : 'ICT PMO workspace'}</Chip>{profile?.role && <Chip tone="neutral" size="xs">{ROLE[profile.role]?.[lang] ?? profile.role}</Chip>}</>}
          idLabel={profile?.orgId}
          name={isAr ? 'بيانات المنظمة' : 'Organization master data'}
          sub={isAr ? 'المرجع الموحد للجهات واللجان والموردين وسياسات مستوى الخدمة في مساحة العمل.' : 'The single reference for units, committees, vendors and SLA policies in this workspace.'}
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-5">
            {state.status === 'loading'
              ? [0, 1, 2, 3].map(i => <Skeleton key={i} className="h-[74px] rounded-inner" />)
              : <>
                  <MiniStat className="bg-surface/70" label={isAr ? 'الكيانات' : 'Units'} value={fmtNum(state.entities.length, lang)} tone="brand" />
                  <MiniStat className="bg-surface/70" label={isAr ? 'اللجان' : 'Committees'} value={fmtNum(state.committees.length, lang)} tone="violet" />
                  <MiniStat className="bg-surface/70" label={isAr ? 'الموردون' : 'Vendors'} value={fmtNum(state.vendors.length, lang)} tone="info" />
                  <MiniStat className="bg-surface/70" label="SLA" value={fmtNum(state.slas.length, lang)} tone="warn" />
                </>}
          </div>
        </ProfileCard>

        {/* Engagement project (dark tile, ref 11 "next appointment") */}
        {canEdit ? (
          <Rise className="xl:col-span-5">
            <Card tone="night" className="h-full flex flex-col">
              <div className="flex items-center gap-2 text-[11.5px] text-white/60 mb-3">
                <Rocket className="size-4 text-accent" />{isAr ? 'مشروع التنفيذ' : 'Engagement project'}
              </div>
              <h3 className="text-[20px] font-semibold leading-snug">{isAr ? 'إنشاء مشروع تنفيذ الجهة' : 'Create the client engagement project'}</h3>
              <p className="text-[12.5px] text-white/65 mt-2 leading-relaxed">
                {isAr
                  ? 'ينشئ مشروعًا مستقلًا يمثل عملية تطبيق المنصة وتخصيصها للجهة، منفصلًا تمامًا عن مشاريع الجهة التشغيلية.'
                  : "Creates a standalone project for implementing and customizing the platform, fully separate from the client's operational portfolio."}
              </p>
              <div className="mt-auto pt-5 flex flex-wrap items-center gap-3">
                {existingEngId ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-[12px] text-white/70"><CheckCircle2 className="size-4 text-accent" />{isAr ? 'مشروع التنفيذ موجود' : 'Engagement project exists'}</span>
                    <Button variant="accent" href={`/projects/${existingEngId}`}>{isAr ? 'عرض المشروع' : 'View project'}</Button>
                  </>
                ) : existingEngId === null ? (
                  <Button variant="accent" onClick={handleCreateEngagement} loading={creating} disabled={creating} icon={<Plus className="size-4" />}>
                    {creating ? (isAr ? 'جارٍ الإنشاء…' : 'Creating…') : (isAr ? 'إنشاء مشروع التنفيذ' : 'Create engagement project')}
                  </Button>
                ) : (
                  <Skeleton className="h-10 w-44 rounded-full opacity-30" />
                )}
              </div>
            </Card>
          </Rise>
        ) : null}
      </Stagger>

      {state.status === 'loading' && (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-4">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-36 rounded-card" />)}</div>
      )}

      {state.status === 'done' && (() => {
        const { entities, committees, vendors, slas } = state;
        const hasAny = entities.length + committees.length + vendors.length + slas.length > 0;
        return (
          <>
            <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
              <KpiCard tone="feature" href="/organization/structure" label={isAr ? 'الكيانات' : 'Units'} value={entities.length} icon={<Network className="size-4" />}
                hint={isAr ? `${fmtNum(entities.filter(e => e.isActive).length, lang)} نشطة` : `${entities.filter(e => e.isActive).length} active`} />
              <KpiCard href="/organization/committees" label={isAr ? 'اللجان' : 'Committees'} value={committees.length} icon={<Users2 className="size-4" />}
                hint={isAr ? `${fmtNum(committees.filter(c => c.isActive).length, lang)} نشطة` : `${committees.filter(c => c.isActive).length} active`} />
              <KpiCard href="/organization/vendors" label={isAr ? 'الموردون' : 'Vendors'} value={vendors.length} icon={<Handshake className="size-4" />}
                hint={isAr ? `${fmtNum(vendors.reduce((s, v) => s + (v.activeContractsCount || 0), 0), lang)} عقد نشط` : `${vendors.reduce((s, v) => s + (v.activeContractsCount || 0), 0)} active contracts`} />
              <KpiCard href="/organization/sla" label="SLA" value={slas.length} icon={<Timer className="size-4" />}
                hint={isAr ? `${fmtNum(slas.filter(s => s.status === 'active').length, lang)} سارية` : `${slas.filter(s => s.status === 'active').length} active`} />
            </Stagger>

            {!hasAny && (
              <Rise className="mb-4">
                <Card>
                  <EmptyState lang={lang} icon={<Building2 className="size-6" />}
                    title={isAr ? 'لا توجد بيانات حتى الآن' : 'No data yet'}
                    body={isAr ? 'لا توجد بيانات حتى الآن. يمكنك إضافة البيانات يدويًا أو استيرادها لاحقًا.' : 'No data yet. You can add records manually or import them later.'}
                    action={<div className="flex flex-wrap justify-center gap-2">
                      <Button href="/organization/structure" icon={<Plus className="size-4" />}>{isAr ? 'إضافة جهة' : 'Add unit'}</Button>
                      <Button variant="secondary" href="/organization/import" icon={<Upload className="size-4" />}>{isAr ? 'استيراد البيانات' : 'Import data'}</Button>
                    </div>} />
                </Card>
              </Rise>
            )}

            <Rise>
              <Card>
                <CardHead title={isAr ? 'تصفح الأقسام' : 'Browse sections'} subtitle={isAr ? 'انتقل إلى أي قسم من بيانات المنظمة' : 'Jump to any part of the organization data'} />
                <Stagger className="grid sm:grid-cols-2 xl:grid-cols-5 gap-3">
                  {sections.map(s => (
                    <Rise key={s.href}>
                      <Card tone="soft" href={s.href} className="h-full">
                        <div className="flex items-start justify-between gap-2">
                          <IconTile size={36}><s.Icon className="size-4" /></IconTile>
                          <span className={cn('text-ink-3 transition-transform duration-300 group-hover:-translate-y-0.5')}>
                            <ArrowUpLeft className="size-4 rtl:block ltr:hidden" /><ArrowUpRight className="size-4 rtl:hidden ltr:block" />
                          </span>
                        </div>
                        <div className="font-semibold text-[13.5px] mt-4">{isAr ? s.ar : s.en}</div>
                        <div className="text-[11.5px] text-ink-3 mt-1 leading-snug">{isAr ? s.bodyAr : s.bodyEn}</div>
                      </Card>
                    </Rise>
                  ))}
                </Stagger>
              </Card>
            </Rise>
          </>
        );
      })()}
    </AppShell>
  );
}
