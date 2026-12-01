'use client';

/**
 * New client report — UI v2. A single confirmation step before the report is
 * generated and opened for editing.
 */

export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { FileText, Building2, FolderKanban, PackageCheck, Gavel, ShieldAlert, Sparkles } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { getClient } from '@/lib/services/clientService';
import { createReport } from '@/lib/services/reportService';
import type { Client } from '@/lib/types';
import { AppShell } from '@/components/shell/Shell';
import {
  PageHeader, Button, Card, Rise, Stagger, Alert, EmptyState, PageSkeleton, IconTile, tx, type Lang,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'تقرير جديد', en: 'New report' };

export default function NewReportPage() {
  const params   = useParams();
  const router   = useRouter();
  const { user, profile, isLoading, locale } = useAuth();
  const clientId = params.clientId as string;
  const lang: Lang = locale;
  const isAr     = lang === 'ar';

  const [client,  setClient]  = useState<Client | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState('');

  useEffect(() => {
    if (isLoading) return;
    if (!user || !profile?.orgId) return;
    getClient(profile.orgId, clientId)
      .then(c => { setClient(c); setLoading(false); })
      .catch(() => setLoading(false));
  }, [isLoading, user, profile, clientId]);

  async function handleCreate() {
    if (!client || !profile?.orgId || !user) return;
    setSaving(true);
    setError('');
    try {
      const id = await createReport(profile.orgId, user.uid, clientId, client.name);
      router.push(`/reports/${id}`);
    } catch (e) {
      setError(String(e));
      setSaving(false);
    }
  }

  const includes = [
    { icon: <FolderKanban className="size-4" />, label: isAr ? 'حالة المشاريع' : 'Project status' },
    { icon: <PackageCheck className="size-4" />, label: isAr ? 'التسليمات' : 'Deliverables' },
    { icon: <Gavel className="size-4" />, label: isAr ? 'القرارات المطلوبة' : 'Required decisions' },
    { icon: <ShieldAlert className="size-4" />, label: isAr ? 'المخاطر' : 'Risks' },
  ];

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      {(isLoading || loading) && <PageSkeleton kpis={0} panels={1} />}

      {!isLoading && !loading && !client && (
        <Card>
          <EmptyState lang={lang} icon={<Building2 className="size-6" />}
            title={isAr ? 'العميل غير موجود' : 'Client not found'}
            action={<Button variant="secondary" onClick={() => router.push('/clients')}>{isAr ? 'العودة إلى العملاء' : 'Back to clients'}</Button>} />
        </Card>
      )}

      {!isLoading && !loading && client && (
        <>
          <PageHeader
            back={`/clients/${clientId}`}
            crumbs={[
              { label: isAr ? 'العملاء' : 'Clients', href: '/clients' },
              { label: tx(client.name, lang), href: `/clients/${clientId}` },
              { label: isAr ? 'تقرير جديد' : 'New report' },
            ]}
            title={isAr ? 'إنشاء تقرير حالة' : 'Generate a status report'}
          />

          <Rise className="max-w-2xl mx-auto">
            <Card className="p-7 sm:p-8">
              <div className="flex items-start gap-4">
                <IconTile size={52} tone="brand"><FileText className="size-6" /></IconTile>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[12.5px] text-ink-3"><Building2 className="size-3.5" />{tx(client.name, lang)}</div>
                  <h2 className="text-[20px] font-semibold mt-1">{isAr ? 'تقرير حالة للعميل' : 'Client status report'}</h2>
                  <p className="text-[13px] text-ink-3 mt-1.5 leading-relaxed">
                    {isAr
                      ? 'سيُنشأ تقرير يتضمن حالة المشاريع والتسليمات والقرارات المطلوبة وبيانات المخاطر، ويمكن تعديله قبل التسليم.'
                      : 'A report will be generated with project status, deliverables, required decisions and risk data. It can be edited before delivery.'}
                  </p>
                </div>
              </div>

              <Stagger className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-6">
                {includes.map((it, i) => (
                  <Rise key={i}>
                    <div className="flex flex-col items-center gap-2 rounded-inner bg-surface-2 px-3 py-4 text-center text-[12px] text-ink-2">
                      <span className="grid place-items-center size-9 rounded-full bg-surface border border-line text-brand">{it.icon}</span>
                      {it.label}
                    </div>
                  </Rise>
                ))}
              </Stagger>

              {error && <Alert tone="bad" className="mt-5">{error}</Alert>}

              <div className="flex flex-wrap items-center justify-center gap-2 mt-7">
                <Button size="lg" loading={saving} onClick={handleCreate} icon={<Sparkles className="size-4" />}>
                  {saving ? (isAr ? 'جارٍ الإنشاء…' : 'Generating…') : (isAr ? 'إنشاء التقرير' : 'Generate report')}
                </Button>
                <Button size="lg" variant="ghost" onClick={() => router.push(`/clients/${clientId}`)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
              </div>
            </Card>
          </Rise>
        </>
      )}
    </AppShell>
  );
}
