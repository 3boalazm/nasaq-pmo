'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import { getClient } from '@/lib/services/clientService';
import { createReport } from '@/lib/services/reportService';
import type { Client } from '@/lib/types';

function getName(v: any, isAr: boolean): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return isAr ? v.ar : v.en;
}

export default function NewReportPage() {
  const params   = useParams();
  const router   = useRouter();
  const { user, profile, isLoading, locale } = useAuth();
  const clientId = params.clientId as string;
  const isAr     = locale === 'ar';
  const dir      = isAr ? 'rtl' : 'ltr';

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

  if (isLoading || loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 300 }}>
      <span style={{ color: '#94a3b8' }}>{isAr ? 'جار التحميل...' : 'Loading...'}</span>
    </div>
  );

  if (!client) return (
    <div dir={dir} style={{ padding: 40, textAlign: 'center', color: '#dc2626' }}>
      {isAr ? 'العميل غير موجود' : 'Client not found'}
    </div>
  );

  return (
    <div dir={dir} style={{ maxWidth: 560, margin: '60px auto', padding: '0 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 52, marginBottom: 20 }}>📄</div>
      <h1 style={{ margin: '0 0 8px', fontSize: 20, fontWeight: 800, color: 'var(--color-navy)' }}>
        {isAr ? 'إنشاء تقرير حالة' : 'Generate Status Report'}
      </h1>
      <p style={{ margin: '0 0 8px', fontSize: 14, color: '#64748b' }}>
        🏢 {getName(client.name, isAr)}
      </p>
      <p style={{ margin: '0 0 28px', fontSize: 13, color: '#94a3b8', lineHeight: 1.6 }}>
        {isAr
          ? 'سيتم إنشاء تقرير يتضمن حالة المشاريع والتسليمات والقرارات المطلوبة وبيانات المخاطر — يمكن تعديله قبل التسليم'
          : 'A report will be generated with project status, deliverables, required decisions, and risk data — editable before delivery'}
      </p>

      {error && (
        <p style={{ color: '#dc2626', fontSize: 13, marginBottom: 16 }}>{error}</p>
      )}

      <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
        <button
          onClick={handleCreate}
          disabled={saving}
          style={{
            padding: '12px 28px', fontSize: 14, fontWeight: 600, borderRadius: 10,
            background: 'var(--color-navy, #0f1f3d)', color: '#fff',
            border: 'none', cursor: saving ? 'default' : 'pointer',
            opacity: saving ? 0.6 : 1,
          }}
        >
          {saving
            ? (isAr ? '⏳ جار الإنشاء...' : '⏳ Generating...')
            : (isAr ? '✓ إنشاء التقرير' : '✓ Generate Report')}
        </button>
        <button
          onClick={() => router.push(`/clients/${clientId}`)}
          style={{
            padding: '12px 24px', fontSize: 14, fontWeight: 500, borderRadius: 10,
            background: 'transparent', color: 'var(--color-navy)',
            border: '1px solid var(--color-border)', cursor: 'pointer',
          }}
        >
          {isAr ? 'إلغاء' : 'Cancel'}
        </button>
      </div>
    </div>
  );
}
