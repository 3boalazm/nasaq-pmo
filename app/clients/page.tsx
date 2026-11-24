'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import { getClients, createClient, type CreateClientInput } from '@/lib/services/clientService';
import type { Client, ClientSector, ClientType, ClientStatus, RAGStatus } from '@/lib/types';
import { AppShell } from '@/components/layout/AppShell';
import { validateClient } from '@/lib/validation/forms';
import { useFormDraft, type FormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';

// ─── Filter option definitions ───────────────────────────────────────────────

const SECTOR_OPTIONS: { value: ClientSector | 'all'; ar: string; en: string }[] = [
  { value: 'all',            ar: 'كل القطاعات',     en: 'All Sectors' },
  { value: 'government',     ar: 'حكومي',            en: 'Government' },
  { value: 'semi_government',ar: 'شبه حكومي',        en: 'Semi-Gov' },
  { value: 'healthcare',     ar: 'الرعاية الصحية',   en: 'Healthcare' },
  { value: 'education',      ar: 'التعليم',           en: 'Education' },
  { value: 'private',        ar: 'خاص',              en: 'Private' },
  { value: 'technology',     ar: 'التقنية',           en: 'Technology' },
  { value: 'energy',         ar: 'الطاقة',            en: 'Energy' },
  { value: 'finance',        ar: 'المالية',           en: 'Finance' },
  { value: 'infrastructure', ar: 'البنية التحتية',    en: 'Infrastructure' },
  { value: 'other',          ar: 'أخرى',              en: 'Other' },
];

const STATUS_OPTIONS: { value: ClientStatus | 'all'; ar: string; en: string }[] = [
  { value: 'all',      ar: 'كل الحالات', en: 'All Statuses' },
  { value: 'active',   ar: 'نشط',        en: 'Active' },
  { value: 'draft',    ar: 'مسودة',      en: 'Draft' },
  { value: 'on_hold',  ar: 'موقوف',      en: 'On Hold' },
  { value: 'archived', ar: 'مؤرشف',     en: 'Archived' },
];

const HEALTH_OPTIONS: { value: RAGStatus | 'all'; ar: string; en: string; dot: string }[] = [
  { value: 'all',   ar: 'كل الحالات',  en: 'All Health',  dot: '⚪' },
  { value: 'green', ar: 'جيد',         en: 'Good',        dot: '🟢' },
  { value: 'amber', ar: 'يحتاج انتباهاً', en: 'At Risk',  dot: '🟡' },
  { value: 'red',   ar: 'حرج',         en: 'Critical',    dot: '🔴' },
];

const CLIENT_TYPES: { value: ClientType; ar: string; en: string }[] = [
  { value: 'government',      ar: 'حكومي',           en: 'Government' },
  { value: 'semi_gov',        ar: 'شبه حكومي',       en: 'Semi-Government' },
  { value: 'semi_government', ar: 'شبه حكومي',       en: 'Semi-Government' },
  { value: 'private',         ar: 'خاص',             en: 'Private' },
  { value: 'internal',        ar: 'داخلي',           en: 'Internal' },
  { value: 'ngo',             ar: 'منظمة غير ربحية', en: 'NGO' },
  { value: 'other',           ar: 'أخرى',            en: 'Other' },
];

const TYPE_COLORS: Record<string, string> = {
  government: '#1e40af', semi_gov: '#6d28d9', semi_government: '#6d28d9',
  private: '#0f766e', internal: '#0369a1', ngo: '#b45309', other: '#475569',
};

const RAG_META: Record<RAGStatus, { bg: string; color: string; ar: string; en: string; dot: string }> = {
  green: { bg: '#dcfce7', color: '#15803d', ar: 'جيد',  en: 'Good',     dot: '🟢' },
  amber: { bg: '#fef3c7', color: '#92400e', ar: 'متوسط', en: 'At Risk',  dot: '🟡' },
  red:   { bg: '#fee2e2', color: '#dc2626', ar: 'حرج',  en: 'Critical', dot: '🔴' },
};

// ─── Page state type ──────────────────────────────────────────────────────────

type PageState =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'error'; message: string }
  | { status: 'data'; items: Client[] };

// ─── Helpers ──────────────────────────────────────────────────────────────────

function clientName(c: Client, isAr: boolean): string {
  if (typeof c.name === 'string') return c.name;
  return isAr ? c.name.ar : c.name.en;
}

function clientNameSub(c: Client, isAr: boolean): string {
  if (typeof c.name === 'string') return '';
  return isAr ? c.name.en : c.name.ar;
}

function formatDate(d: Date | undefined, isAr: boolean): string {
  if (!d) return '—';
  const date = d instanceof Date ? d : new Date(d);
  return date.toLocaleDateString(isAr ? 'ar-SA' : 'en-US', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function sectorLabel(sector: string, isAr: boolean): string {
  return SECTOR_OPTIONS.find(s => s.value === sector)?.[isAr ? 'ar' : 'en'] ?? sector;
}

function typeLabel(type: string, isAr: boolean): string {
  return CLIENT_TYPES.find(t => t.value === type)?.[isAr ? 'ar' : 'en'] ?? type;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ClientsPage() {
  const { user, profile, isLoading, locale } = useAuth();
  const router = useRouter();
  const isAr = locale === 'ar';
  const dir  = isAr ? 'rtl' : 'ltr';

  const [state,        setState]        = useState<PageState>({ status: 'loading' });
  const [search,       setSearch]       = useState('');
  const [sectorFilter, setSectorFilter] = useState<ClientSector | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ClientStatus | 'all'>('all');
  const [healthFilter, setHealthFilter] = useState<RAGStatus | 'all'>('all');
  const [showCreate,   setShowCreate]   = useState(false);
  const [saving,       setSaving]       = useState(false);
  const [form,         setForm]         = useState<CreateClientInput>({
    name: { ar: '', en: '' }, type: 'government', sector: 'other',
    status: 'draft', relationshipHealth: 'green',
    strategicPriorities: [], painPoints: [], successCriteria: [],
  });
  const [formError, setFormError] = useState('');

  const draft = useFormDraft<CreateClientInput>({
    formKey:   'client:new',
    value:     form,
    onRestore: setForm,
    open:      showCreate,
    onFound:   () => setShowCreate(true),
  });

  // ── Load ─────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (isLoading) return;
    if (!user || !profile) return;
    loadClients();
  }, [user, profile, isLoading]);

  async function loadClients() {
    // Guard: no orgId → show clear message, not crash
    if (!profile?.orgId) {
      setState({ status: 'error', message: isAr
        ? 'تعذّر تحميل البيانات — لم يُعثر على معرّف المؤسسة'
        : 'Unable to load — organisation ID is missing. Contact your admin.' });
      return;
    }
    setState({ status: 'loading' });
    try {
      const items = await getClients(profile.orgId);
      setState(items.length === 0 ? { status: 'empty' } : { status: 'data', items });
    } catch (e) {
      setState({ status: 'error', message: isAr
        ? 'حدث خطأ أثناء تحميل العملاء'
        : `Failed to load clients: ${String(e)}` });
    }
  }

  // ── Filtered list ─────────────────────────────────────────────────────────

  const filtered = state.status === 'data'
    ? state.items.filter(c => {
        const q   = search.trim().toLowerCase();
        const name = clientName(c, true) + ' ' + clientName(c, false);
        const matchSearch = !q || name.toLowerCase().includes(q);
        const matchSector = sectorFilter === 'all' || c.sector === sectorFilter;
        const matchStatus = statusFilter === 'all' || c.status === statusFilter;
        const matchHealth = healthFilter === 'all' || c.relationshipHealth === healthFilter;
        return matchSearch && matchSector && matchStatus && matchHealth;
      })
    : [];

  // ── Create client ─────────────────────────────────────────────────────────

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const nameErr = validateClient(form, isAr);
    if (nameErr) { setFormError(nameErr); return; }
    setSaving(true);
    try {
      const id = await createClient(profile!.orgId, user!.uid, form);
      void draft.clear();
      setShowCreate(false);
      setForm({ name: { ar: '', en: '' }, type: 'government', sector: 'other',
        status: 'draft', relationshipHealth: 'green',
        strategicPriorities: [], painPoints: [], successCriteria: [] });
      router.push(`/clients/${id}`);
    } catch {
      setFormError(isAr ? 'فشل في الحفظ، حاول مرة أخرى' : 'Failed to save, please retry');
    } finally {
      setSaving(false);
    }
  }

  // ── Active filter count (for visual feedback) ─────────────────────────────
  const activeFilters = [
    sectorFilter !== 'all', statusFilter !== 'all', healthFilter !== 'all', !!search.trim(),
  ].filter(Boolean).length;

  // ── Render ────────────────────────────────────────────────────────────────

  if (isLoading) return <Spinner isAr={isAr} />;

  return (
    <AppShell pageTitle={{ ar: 'العملاء', en: 'Clients' }}>
    <div dir={dir} style={{ padding: '28px 32px', maxWidth: 1200, margin: '0 auto' }}>

      {/* ─ Page header ─ */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--color-navy)' }}>
            {isAr ? 'العملاء' : 'Clients'}
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            {isAr
              ? 'ملفات العملاء — أساس كل هدف ومشروع وتقرير'
              : 'Client profiles — the foundation of every goal, project, and report'}
          </p>
        </div>
        <button
          onClick={() => { setShowCreate(v => !v); setFormError(''); }}
          style={btnPrimary}
        >
          {showCreate
            ? (isAr ? '✕ إلغاء' : '✕ Cancel')
            : (isAr ? '+ عميل جديد' : '+ New Client')}
        </button>
      </div>

      {/* ─ Create form ─ */}
      {showCreate && (
        <CreateForm
          isAr={isAr} form={form} setForm={setForm}
          error={formError} saving={saving} draft={draft}
          onSubmit={handleCreate}
          onCancel={() => { setShowCreate(false); setFormError(''); }}
        />
      )}

      {/* ─ Search + Filters ─ */}
      <div style={{
        display: 'flex', gap: 10, marginBottom: 20,
        flexWrap: 'wrap', alignItems: 'center',
      }}>
        {/* Search */}
        <div style={{ position: 'relative', flex: '1 1 220px', minWidth: 180 }}>
          <span style={{
            position: 'absolute', [isAr ? 'right' : 'left']: 10, top: '50%',
            transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 14, pointerEvents: 'none',
          }}>🔍</span>
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={isAr ? 'بحث باسم العميل...' : 'Search clients...'}
            style={{
              ...inputSt, paddingInlineStart: 32,
            }}
          />
        </div>

        {/* Sector */}
        <select
          value={sectorFilter}
          onChange={e => setSectorFilter(e.target.value as ClientSector | 'all')}
          style={{ ...inputSt, minWidth: 130, flex: '0 0 auto' }}
        >
          {SECTOR_OPTIONS.map(s => (
            <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>
          ))}
        </select>

        {/* Status */}
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value as ClientStatus | 'all')}
          style={{ ...inputSt, minWidth: 130, flex: '0 0 auto' }}
        >
          {STATUS_OPTIONS.map(s => (
            <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>
          ))}
        </select>

        {/* Relationship health */}
        <select
          value={healthFilter}
          onChange={e => setHealthFilter(e.target.value as RAGStatus | 'all')}
          style={{ ...inputSt, minWidth: 140, flex: '0 0 auto' }}
        >
          {HEALTH_OPTIONS.map(h => (
            <option key={h.value} value={h.value}>{h.dot} {isAr ? h.ar : h.en}</option>
          ))}
        </select>

        {/* Clear filters */}
        {activeFilters > 0 && (
          <button
            onClick={() => {
              setSearch(''); setSectorFilter('all');
              setStatusFilter('all'); setHealthFilter('all');
            }}
            style={{
              padding: '7px 12px', fontSize: 12, cursor: 'pointer',
              background: 'transparent', color: '#64748b',
              border: '1px solid var(--color-border)', borderRadius: 8,
            }}
          >
            {isAr ? `مسح الفلاتر (${activeFilters})` : `Clear filters (${activeFilters})`}
          </button>
        )}
      </div>

      {/* ─ Content states ─ */}

      {state.status === 'loading' && <Spinner isAr={isAr} />}

      {state.status === 'error' && (
        <div style={{ ...card, borderColor: '#fca5a5', background: '#fef2f2', textAlign: 'center', padding: 32 }}>
          <p style={{ color: '#dc2626', marginBottom: 12, fontSize: 14 }}>{state.message}</p>
          <button onClick={loadClients} style={btnSecondary}>
            {isAr ? 'إعادة المحاولة' : 'Retry'}
          </button>
        </div>
      )}

      {state.status === 'empty' && (
        <EmptyState isAr={isAr} onAdd={() => setShowCreate(true)} />
      )}

      {state.status === 'data' && filtered.length === 0 && (
        <div style={{ textAlign: 'center', padding: '48px 20px' }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>🔍</div>
          <p style={{ color: '#64748b', fontSize: 14, margin: 0 }}>
            {isAr ? 'لا توجد نتائج مطابقة للفلاتر المحددة' : 'No clients match the selected filters'}
          </p>
        </div>
      )}

      {state.status === 'data' && filtered.length > 0 && (
        <>
          {/* Summary chips */}
          <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
            <Chip label={isAr ? 'الإجمالي' : 'Total'}   value={filtered.length}                                                  color="#0f1f3d" />
            <Chip label={isAr ? 'نشط' : 'Active'}       value={filtered.filter(c => c.status === 'active').length}              color="#15803d" />
            <Chip label={isAr ? 'صحة جيدة' : 'Healthy'} value={filtered.filter(c => c.relationshipHealth === 'green').length}   color="#15803d" />
            <Chip label={isAr ? 'يحتاج انتباهاً' : 'At Risk'} value={filtered.filter(c => c.relationshipHealth === 'amber').length} color="#d97706" />
            {filtered.filter(c => c.relationshipHealth === 'red').length > 0 && (
              <Chip label={isAr ? 'حرج' : 'Critical'} value={filtered.filter(c => c.relationshipHealth === 'red').length} color="#dc2626" />
            )}
          </div>

          {/* Client cards grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 16 }}>
            {filtered.map(client => (
              <ClientCard
                key={client.id}
                client={client}
                isAr={isAr}
                onClick={() => router.push(`/clients/${client.id}`)}
              />
            ))}
          </div>
        </>
      )}
    </div>
    </AppShell>
  );
}

// ─── Client Card ─────────────────────────────────────────────────────────────

function ClientCard({ client, isAr, onClick }: {
  client: Client; isAr: boolean; onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const rag    = RAG_META[client.relationshipHealth] ?? RAG_META.green;
  const tColor = TYPE_COLORS[client.type] ?? '#475569';

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        ...card,
        cursor: 'pointer',
        transition: 'box-shadow 0.15s, transform 0.15s',
        boxShadow: hovered ? '0 6px 24px rgba(15,31,61,0.13)' : '0 1px 4px rgba(15,31,61,0.06)',
        transform: hovered ? 'translateY(-1px)' : 'none',
      }}
    >
      {/* ── Card header ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
        <div style={{ flex: 1, minWidth: 0, paddingInlineEnd: 8 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-navy)', lineHeight: 1.3 }}>
            {clientName(client, isAr)}
          </div>
          {clientNameSub(client, isAr) && (
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
              {clientNameSub(client, isAr)}
            </div>
          )}
        </div>

        {/* Type badge + RAG */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5, flexShrink: 0 }}>
          <span style={{
            fontSize: 10, fontWeight: 700, padding: '2px 8px',
            borderRadius: 20, color: '#fff', background: tColor,
            whiteSpace: 'nowrap',
          }}>
            {typeLabel(client.type, isAr)}
          </span>
          {/* RAG relationship health badge */}
          <span style={{
            fontSize: 10, fontWeight: 700, padding: '2px 8px',
            borderRadius: 20, background: rag.bg, color: rag.color,
            display: 'flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap',
          }}>
            {rag.dot} {isAr ? rag.ar : rag.en}
          </span>
        </div>
      </div>

      {/* ── Sector + Status ── */}
      <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#64748b', marginBottom: 12 }}>
        <span>🏢 {sectorLabel(client.sector, isAr)}</span>
        <StatusPill status={client.status} isAr={isAr} />
      </div>

      {/* ── Metrics ── */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
        borderTop: '1px solid var(--color-border)', paddingTop: 10, gap: 4,
      }}>
        <Metric
          label={isAr ? 'مشاريع' : 'Projects'}
          value={client.activeProjectsCount ?? 0}
        />
        <Metric
          label={isAr ? 'أهداف' : 'Goals'}
          value={client.goalsCount ?? 0}
        />
        <Metric
          label={isAr ? 'مخاطر' : 'Risks'}
          value={client.openRisksCount ?? 0}
          alert={(client.openRisksCount ?? 0) > 0}
        />
        <Metric
          label={isAr ? 'قرارات' : 'Decisions'}
          value={client.pendingDecisionsCount ?? 0}
          alert={(client.pendingDecisionsCount ?? 0) > 0}
          alertColor="#d97706"
        />
      </div>

      {/* ── updatedAt ── */}
      <div style={{ marginTop: 8, fontSize: 10, color: '#cbd5e1', textAlign: 'end' }}>
        {isAr ? 'آخر تحديث:' : 'Updated:'} {formatDate(client.updatedAt, isAr)}
      </div>
    </div>
  );
}

// ─── Create Form ──────────────────────────────────────────────────────────────

function CreateForm({ isAr, form, setForm, error, saving, draft, onSubmit, onCancel }: {
  isAr: boolean;
  form: CreateClientInput;
  setForm: (f: CreateClientInput) => void;
  error: string;
  saving: boolean;
  draft: FormDraft;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}) {
  function toLines(items: { ar: string; en: string }[] | undefined): string {
    return (items ?? []).map(i => i.ar || i.en).join('\n');
  }
  function fromLines(text: string): { ar: string; en: string }[] {
    return text.split('\n').map((l: string) => l.trim()).filter(Boolean).map((l: string) => ({ ar: l, en: l }));
  }
  const STATUS_CREATE: { value: ClientStatus; ar: string; en: string }[] = [
    { value: 'draft',   ar: 'مسودة',  en: 'Draft' },
    { value: 'active',  ar: 'نشط',    en: 'Active' },
    { value: 'on_hold', ar: 'موقوف',  en: 'On Hold' },
  ];
  const RAG_CREATE: { value: RAGStatus; ar: string; en: string; dot: string }[] = [
    { value: 'green', ar: 'جيد',             en: 'Good',     dot: '🟢' },
    { value: 'amber', ar: 'يحتاج انتباهاً', en: 'At Risk',  dot: '🟡' },
    { value: 'red',   ar: 'حرج',             en: 'Critical', dot: '🔴' },
  ];
  return (
    <div style={{ ...card, marginBottom: 24, borderColor: 'var(--color-gold)', borderWidth: 1.5 }}>
      <h3 style={{ margin: '0 0 18px', fontSize: 15, fontWeight: 700, color: 'var(--color-navy)' }}>
        {isAr ? 'إضافة عميل جديد' : 'Add New Client'}
      </h3>
      <DraftNotice draft={draft} />
      <form onSubmit={onSubmit}>
        {/* Names */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
          <FL label={isAr ? 'الاسم بالعربية' : 'Name (Arabic)'}
              hint={isAr ? 'مطلوب إذا لم يُدخل الاسم الإنجليزي' : 'Required if no English name'}>
            <input style={inputSt} value={form.name.ar} dir="rtl"
              onChange={e => setForm({ ...form, name: { ar: e.target.value, en: form.name.en } })}
              placeholder="مثال: وزارة الصحة" />
          </FL>
          <FL label={isAr ? 'الاسم بالإنجليزية' : 'Name (English)'}
              hint={isAr ? 'مطلوب إذا لم يُدخل الاسم العربي' : 'Required if no Arabic name'}>
            <input style={inputSt} value={form.name.en} dir="ltr"
              onChange={e => setForm({ ...form, name: { ar: form.name.ar, en: e.target.value } })}
              placeholder="e.g. Ministry of Health" />
          </FL>
        </div>
        {/* Classification */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 14, marginBottom: 14 }}>
          <FL label={isAr ? 'نوع العميل' : 'Client Type'} required>
            <select style={inputSt} value={form.type}
              onChange={e => setForm({ ...form, type: e.target.value as ClientType })}>
              {CLIENT_TYPES.map(t => <option key={t.value} value={t.value}>{isAr ? t.ar : t.en}</option>)}
            </select>
          </FL>
          <FL label={isAr ? 'القطاع' : 'Sector'} required>
            <select style={inputSt} value={form.sector}
              onChange={e => setForm({ ...form, sector: e.target.value as ClientSector })}>
              {SECTOR_OPTIONS.filter(s => s.value !== 'all').map(s => (
                <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>
              ))}
            </select>
          </FL>
          <FL label={isAr ? 'الحالة' : 'Status'}>
            <select style={inputSt} value={form.status ?? 'draft'}
              onChange={e => setForm({ ...form, status: e.target.value as ClientStatus })}>
              {STATUS_CREATE.map(s => <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>)}
            </select>
          </FL>
          <FL label={isAr ? 'صحة العلاقة' : 'Relationship Health'}>
            <select style={inputSt} value={form.relationshipHealth ?? 'green'}
              onChange={e => setForm({ ...form, relationshipHealth: e.target.value as RAGStatus })}>
              {RAG_CREATE.map(r => (
                <option key={r.value} value={r.value}>{r.dot} {isAr ? r.ar : r.en}</option>
              ))}
            </select>
          </FL>
        </div>
        {/* Text arrays */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14, marginBottom: 14 }}>
          <FL label={isAr ? 'الأولويات الاستراتيجية' : 'Strategic Priorities'}
              hint={isAr ? 'سطر لكل أولوية' : 'One per line'}>
            <textarea style={{ ...inputSt, height: 88, resize: 'vertical' }}
              value={toLines(form.strategicPriorities)}
              onChange={e => setForm({ ...form, strategicPriorities: fromLines(e.target.value) })}
              placeholder={isAr ? 'رقمنة الخدمات...\nتطوير الكوادر...' : 'Digitise services...\nDevelop capabilities...'} />
          </FL>
          <FL label={isAr ? 'نقاط الألم' : 'Pain Points'}
              hint={isAr ? 'سطر لكل نقطة' : 'One per line'}>
            <textarea style={{ ...inputSt, height: 88, resize: 'vertical' }}
              value={toLines(form.painPoints)}
              onChange={e => setForm({ ...form, painPoints: fromLines(e.target.value) })}
              placeholder={isAr ? 'تشتت الأنظمة...\nطول دورة الخدمة...' : 'Fragmented systems...\nSlow cycles...'} />
          </FL>
          <FL label={isAr ? 'معايير النجاح' : 'Success Criteria'}
              hint={isAr ? 'سطر لكل معيار' : 'One per line'}>
            <textarea style={{ ...inputSt, height: 88, resize: 'vertical' }}
              value={toLines(form.successCriteria)}
              onChange={e => setForm({ ...form, successCriteria: fromLines(e.target.value) })}
              placeholder={isAr ? 'رفع رضا المستفيدين...\nخفض وقت الانتظار...' : 'Improve satisfaction...\nReduce wait time...'} />
          </FL>
        </div>
        {/* Website */}
        <div style={{ marginBottom: 14 }}>
          <FL label={isAr ? 'الموقع الإلكتروني' : 'Website'}>
            <input style={inputSt} value={form.website ?? ''}
              onChange={e => setForm({ ...form, website: e.target.value })}
              placeholder="https://..." />
          </FL>
        </div>
        {error && <p style={{ color: '#dc2626', fontSize: 13, marginBottom: 12 }}>{error}</p>}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="submit" disabled={saving} style={{ ...btnPrimary, opacity: saving ? 0.6 : 1 }}>
            {saving ? (isAr ? '⏳ جار الحفظ...' : '⏳ Saving...') : (isAr ? '✓ حفظ وفتح الملف' : '✓ Save & Open Profile')}
          </button>
          <SaveDraftButton draft={draft} />
          <button type="button" onClick={onCancel} style={btnSecondary}>
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Empty State

// ─── Empty State ──────────────────────────────────────────────────────────────

function EmptyState({ isAr, onAdd }: { isAr: boolean; onAdd: () => void }) {
  return (
    <div style={{ textAlign: 'center', padding: '64px 20px' }}>
      <div style={{ fontSize: 52, marginBottom: 16 }}>🏢</div>
      <h3 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700, color: 'var(--color-navy)' }}>
        {isAr ? 'لم يتم إضافة أي عملاء بعد' : 'No clients added yet'}
      </h3>
      <p style={{ margin: '0 0 28px', color: '#64748b', maxWidth: 380, marginInline: 'auto', lineHeight: 1.6 }}>
        {isAr
          ? 'ابدأ بإضافة أول عميل لربط الأهداف والمشاريع والتقارير'
          : 'Start by adding your first client to connect goals, projects, and reports'}
      </p>
      <button onClick={onAdd} style={{ ...btnPrimary, padding: '10px 24px', fontSize: 14 }}>
        {isAr ? '+ إضافة أول عميل' : '+ Add First Client'}
      </button>
    </div>
  );
}

// ─── Small components ─────────────────────────────────────────────────────────

function Metric({ label, value, alert, alertColor }: {
  label: string; value: number; alert?: boolean; alertColor?: string;
}) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{
        fontSize: 15, fontWeight: 700, lineHeight: 1,
        color: alert ? (alertColor ?? '#dc2626') : 'var(--color-navy)',
      }}>
        {value}
      </div>
      <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>{label}</div>
    </div>
  );
}

function StatusPill({ status, isAr }: { status: ClientStatus; isAr: boolean }) {
  const META: Record<ClientStatus, { ar: string; en: string; bg: string; color: string }> = {
    active:   { ar: 'نشط',    en: 'Active',   bg: '#dcfce7', color: '#15803d' },
    draft:    { ar: 'مسودة',  en: 'Draft',    bg: '#f1f5f9', color: '#475569' },
    on_hold:  { ar: 'موقوف',  en: 'On Hold',  bg: '#fef3c7', color: '#92400e' },
    archived: { ar: 'مؤرشف', en: 'Archived', bg: '#f1f5f9', color: '#94a3b8' },
  };
  const m = META[status] ?? META.draft;
  return (
    <span style={{
      fontSize: 10, padding: '2px 7px', borderRadius: 20, fontWeight: 600,
      background: m.bg, color: m.color,
    }}>
      {isAr ? m.ar : m.en}
    </span>
  );
}

function Chip({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 7,
      padding: '5px 12px', borderRadius: 8, fontSize: 13,
      background: '#fff', border: '1px solid var(--color-border)',
    }}>
      <span style={{ fontWeight: 700, color }}>{value}</span>
      <span style={{ color: '#64748b' }}>{label}</span>
    </div>
  );
}

function FL({ label, children, required, hint, style }: {
  label: string; children: React.ReactNode; required?: boolean; hint?: string; style?: React.CSSProperties;
}) {
  return (
    <div style={style}>
      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: hint ? 2 : 5 }}>
        {label}{required && <span style={{ color: '#dc2626' }}> *</span>}
      </label>
      {hint && <p style={{ margin: '0 0 4px', fontSize: 10, color: '#94a3b8' }}>{hint}</p>}
      {children}
    </div>
  );
}

function Spinner({ isAr }: { isAr: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 240 }}>
      <span style={{ color: '#94a3b8', fontSize: 14 }}>
        {isAr ? 'جار التحميل...' : 'Loading...'}
      </span>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const card: React.CSSProperties = {
  background: 'var(--color-bg-card, #fff)',
  border: '1px solid var(--color-border, #e2e8f0)',
  borderRadius: 14,
  padding: 18,
  boxShadow: '0 1px 4px rgba(15,31,61,0.06)',
};

const inputSt: React.CSSProperties = {
  width: '100%', padding: '8px 11px', fontSize: 13,
  border: '1px solid var(--color-border, #e2e8f0)',
  borderRadius: 8, background: '#fff',
  color: 'var(--color-navy, #0f1f3d)', outline: 'none',
  boxSizing: 'border-box',
};

const btnPrimary: React.CSSProperties = {
  padding: '8px 18px', fontSize: 13, fontWeight: 600,
  background: 'var(--color-navy, #0f1f3d)', color: '#fff',
  border: 'none', borderRadius: 8, cursor: 'pointer',
};

const btnSecondary: React.CSSProperties = {
  padding: '8px 18px', fontSize: 13, fontWeight: 500,
  background: 'transparent', color: 'var(--color-navy, #0f1f3d)',
  border: '1px solid var(--color-border, #e2e8f0)', borderRadius: 8, cursor: 'pointer',
};
