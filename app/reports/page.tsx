'use client';

/**
 * Reports — UI v2. Ref 12 (toolbar), ref 18 ("monthly report review" line
 * charts), ref 16 (hatched bar chart), ref 17 (table). See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, Plus, FilePen, Clock, Send, CheckCheck, Building2 } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { getReports } from '@/lib/services/reportService';
import { getClients } from '@/lib/services/clientService';
import type { Report, ReportStatus, Client } from '@/lib/types';
import { AppShell } from '@/components/shell/Shell';
import {
  PageHeader, Button, Card, CardHead, Stagger, Rise, KpiCard, SectionTitle, LineChart, BarChart, PillTabs, FilterBar,
  SelectPill, DataTable, StatusChip, EmptyState, ErrorState, PageSkeleton, C,
  REPORT_STATUS, tx, toDate, fmtDate, fmtNum, type Column, type Lang,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'التقارير', en: 'Reports' };
const STATUSES: ReportStatus[] = ['draft', 'pending_pmo_approval', 'delivered', 'acknowledged'];

export default function ReportsPage() {
  const router = useRouter();
  const { user, profile, isLoading, locale } = useAuth();
  const lang: Lang = locale;
  const isAr = lang === 'ar';

  const [reports, setReports] = useState<Report[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<ReportStatus | 'all'>('all');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    if (!profile?.orgId) return;
    setLoading(true);
    setError('');
    try {
      const [r, c] = await Promise.all([
        getReports(profile.orgId),
        getClients(profile.orgId),
      ]);
      setReports(r);
      setClients(c);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    if (!isLoading && user && profile) load();
  }, [isLoading, user, profile, load]);

  const filtered = reports.filter(r => {
    if (clientFilter !== 'all' && r.clientId !== clientFilter) return false;
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (q && !`${tx(r.title, 'ar')} ${tx(r.title, 'en')} ${tx(r.clientName, 'ar')} ${tx(r.clientName, 'en')}`.toLowerCase().includes(q)) return false;
    return true;
  });

  // Six-month review (ref 18): created / approved / delivered per month
  const months = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - (5 - i));
    return d;
  }), []);
  const perMonth = (pick: (r: Report) => unknown) => months.map((s, i) => {
    const e = months[i + 1] ?? new Date(s.getFullYear(), s.getMonth() + 1, 1);
    return reports.filter(r => { const d = toDate(pick(r)); return d && d >= s && d < e; }).length;
  });
  const monthLabels = months.map(d => d.toLocaleDateString(isAr ? 'ar-EG-u-nu-latn' : 'en-GB', { month: 'short' }));
  const created   = perMonth(r => r.generatedAt ?? r.createdAt);
  const approved  = perMonth(r => r.approvedAt);
  const delivered = perMonth(r => r.deliveredAt);

  // Reports per client (ref 16)
  const byClient = useMemo(() => {
    const m = new Map<string, { label: string; value: number }>();
    for (const r of reports) {
      const k = r.clientId || '—';
      const cur = m.get(k) ?? { label: tx(r.clientName, lang) || '—', value: 0 };
      cur.value++; m.set(k, cur);
    }
    return Array.from(m.values()).sort((a, b) => b.value - a.value).slice(0, 6);
  }, [reports, lang]);
  const topIdx = byClient.length ? 0 : undefined;

  const count = (s: ReportStatus) => reports.filter(r => r.status === s).length;
  const active = (clientFilter !== 'all' ? 1 : 0) + (search.trim() ? 1 : 0);
  const clear = () => { setClientFilter('all'); setSearch(''); };

  const columns: Column<Report>[] = [
    {
      key: 'title', header: isAr ? 'التقرير' : 'Report', sort: r => tx(r.title, lang),
      cell: r => (
        <div className="flex items-center gap-3 min-w-[240px]">
          <span className="grid place-items-center size-9 rounded-xl bg-brand-soft text-brand shrink-0"><FileText className="size-4" /></span>
          <div className="min-w-0">
            <div className="font-medium line-clamp-1">{tx(r.title, lang) || '—'}</div>
            <div className="text-[11.5px] text-ink-3 inline-flex items-center gap-1 truncate"><Building2 className="size-3" />{tx(r.clientName, lang) || '—'}</div>
          </div>
        </div>
      ),
    },
    { key: 'generated', header: isAr ? 'تاريخ الإنشاء' : 'Generated', sort: r => toDate(r.generatedAt)?.getTime() ?? 0, cell: r => <span className="num text-[12.5px] text-ink-2">{fmtDate(r.generatedAt, lang)}</span> },
    { key: 'delivered', header: isAr ? 'تاريخ التسليم' : 'Delivered', hideBelow: 'md', sort: r => toDate(r.deliveredAt)?.getTime() ?? 0, cell: r => <span className="num text-[12.5px] text-ink-3">{fmtDate(r.deliveredAt, lang)}</span> },
    { key: 'status', header: isAr ? 'الحالة' : 'Status', sort: r => STATUSES.indexOf(r.status), cell: r => <StatusChip map={REPORT_STATUS} value={r.status} lang={lang} size="xs" /> },
  ];

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      {(isLoading || loading) && <PageSkeleton />}
      {!isLoading && !loading && error && <ErrorState lang={lang} message={error} onRetry={load} />}

      {!isLoading && !loading && !error && (
        <>
          <PageHeader
            title={isAr ? 'تقارير العملاء' : 'Client reports'}
            subtitle={isAr ? `${fmtNum(reports.length, lang)} تقرير: من المسودة إلى الاعتماد ثم التسليم للعميل.` : `${reports.length} report(s): from draft to approval and delivery to the client.`}
            actions={<Button onClick={() => router.push('/clients')} icon={<Plus className="size-4" />}>{isAr ? 'تقرير جديد' : 'New report'}</Button>}
          />

          {reports.length === 0 ? (
            <Card>
              <EmptyState lang={lang} icon={<FileText className="size-6" />}
                title={isAr ? 'لا توجد تقارير بعد' : 'No reports yet'}
                body={isAr ? 'تُنشأ التقارير من ملف العميل؛ اختر عميلًا ثم أنشئ تقرير الحالة.' : 'Reports are generated from the client profile; pick a client and generate a status report.'}
                action={<Button onClick={() => router.push('/clients')} icon={<Building2 className="size-4" />}>{isAr ? 'الانتقال إلى العملاء' : 'Go to clients'}</Button>} />
            </Card>
          ) : (
            <>
              <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                <KpiCard tone="feature" label={REPORT_STATUS.draft[lang]} value={count('draft')} icon={<FilePen className="size-4" />} />
                <KpiCard label={REPORT_STATUS.pending_pmo_approval[lang]} value={count('pending_pmo_approval')} icon={<Clock className="size-4" />} />
                <KpiCard label={REPORT_STATUS.delivered[lang]} value={count('delivered')} icon={<Send className="size-4" />} />
                <KpiCard label={REPORT_STATUS.acknowledged[lang]} value={count('acknowledged')} icon={<CheckCheck className="size-4" />} />
              </Stagger>

              {/* Monthly review (ref 18) */}
              <SectionTitle>{isAr ? 'مراجعة التقارير خلال ستة أشهر' : 'Six-month report review'}</SectionTitle>
              <Stagger className="grid md:grid-cols-3 gap-4">
                <ReviewCard title={isAr ? 'التقارير المُنشأة' : 'Reports created'} total={created.reduce((a, b) => a + b, 0)} lang={lang}>
                  <LineChart labels={monthLabels} height={140} series={[{ data: created, color: C.brand, area: true, label: isAr ? 'مُنشأة' : 'Created' }]} />
                </ReviewCard>
                <ReviewCard title={isAr ? 'التقارير المعتمدة' : 'Reports approved'} total={approved.reduce((a, b) => a + b, 0)} lang={lang}>
                  <LineChart labels={monthLabels} height={140} series={[{ data: approved, color: C.warn, area: true, label: isAr ? 'معتمدة' : 'Approved' }]} />
                </ReviewCard>
                <ReviewCard title={isAr ? 'التقارير المُسلَّمة' : 'Reports delivered'} total={delivered.reduce((a, b) => a + b, 0)} lang={lang}>
                  <LineChart labels={monthLabels} height={140} series={[{ data: delivered, color: C.info, area: true, label: isAr ? 'مُسلَّمة' : 'Delivered' }]} />
                </ReviewCard>
              </Stagger>

              {byClient.length > 1 && (
                <Rise className="mt-4">
                  <Card>
                    <CardHead title={isAr ? 'التقارير حسب العميل' : 'Reports by client'} subtitle={isAr ? 'أعلى ستة عملاء من حيث عدد التقارير' : 'Top six clients by number of reports'} />
                    <BarChart data={byClient} highlight={topIdx} height={180} format={n => fmtNum(n, lang)} />
                  </Card>
                </Rise>
              )}

              <SectionTitle>{isAr ? 'سجل التقارير' : 'Report log'}</SectionTitle>

              {/* Toolbar (ref 12) */}
              <Rise className="mb-3">
                <PillTabs<ReportStatus | 'all'> value={statusFilter} onChange={setStatusFilter} items={[
                  { key: 'all', label: isAr ? 'الكل' : 'All', count: reports.length },
                  ...STATUSES.map(s => ({ key: s as ReportStatus | 'all', label: REPORT_STATUS[s][lang], count: count(s) })),
                ]} />
              </Rise>
              <FilterBar lang={lang} search={search} onSearch={setSearch} active={active} onClear={clear}
                placeholder={isAr ? 'عنوان التقرير أو اسم العميل' : 'Report title or client'}>
                <SelectPill value={clientFilter} onChange={setClientFilter} label={isAr ? 'العميل' : 'Client'} options={[
                  { value: 'all', label: isAr ? 'جميع العملاء' : 'All clients' },
                  ...clients.map(c => ({ value: c.id, label: tx(c.name, lang) })),
                ]} />
              </FilterBar>

              <Rise>
                <Card>
                  <DataTable lang={lang} rows={filtered} columns={columns} rowKey={r => r.id} onRowClick={r => router.push(`/reports/${r.id}`)}
                    exportName="reports" initialSort={{ key: 'generated', dir: 'desc' }}
                    empty={<EmptyState lang={lang} compact title={isAr ? 'لا توجد تقارير مطابقة' : 'No matching reports'}
                      action={<Button variant="secondary" onClick={() => { clear(); setStatusFilter('all'); }}>{isAr ? 'مسح الفلاتر' : 'Clear filters'}</Button>} />} />
                </Card>
              </Rise>
            </>
          )}
        </>
      )}
    </AppShell>
  );
}

function ReviewCard({ title, total, lang, children }: { title: string; total: number; lang: Lang; children: React.ReactNode }) {
  return (
    <Rise>
      <Card className="h-full">
        <div className="flex items-baseline justify-between gap-2 mb-3">
          <h3 className="text-[14px] font-semibold">{title}</h3>
          <span className="num text-[26px] font-light leading-none">{fmtNum(total, lang)}</span>
        </div>
        {children}
      </Card>
    </Rise>
  );
}
