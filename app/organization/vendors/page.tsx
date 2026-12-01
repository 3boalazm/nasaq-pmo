'use client';

/**
 * Vendors — UI v2. Refs 17 (meta cards), 7 (table), 4 (dark sub-nav).
 * See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Handshake, UserRound, FileSignature, Mail, Phone, Hash, X, LayoutGrid, LayoutList, Ban, CircleCheck } from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { OrgTabs, ORG_EDIT_ROLES } from '@/components/org/OrgTabs';
import { useAuth } from '@/lib/auth/AuthContext';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import { listVendors, createVendor, type CreateVendorInput } from '@/lib/services/organizationService';
import type { Vendor, VendorStatus } from '@/lib/types';
import {
  PageHeader, Card, Button, Chip, Stagger, Rise, KpiCard, EmptyState, Skeleton, Modal, Alert, PillTabs, DataTable,
  Field, FormGrid, Input, StatusChip, IconTile,
  type Column, type Lang, type StatusMeta,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'الموردون والشركاء', en: 'Vendors & Partners' };
type State = { status: 'loading' } | { status: 'done'; vendors: Vendor[] };
type View = 'cards' | 'table';
const STATUS_META: Record<VendorStatus, StatusMeta> = {
  active:      { ar: 'نشط',     en: 'Active',      tone: 'ok' },
  inactive:    { ar: 'غير نشط', en: 'Inactive',    tone: 'neutral' },
  blacklisted: { ar: 'محظور',   en: 'Blacklisted', tone: 'bad' },
};
const BLANK: CreateVendorInput = { nameAr: '', nameEn: '', categories: [], contactName: '', email: '', phone: '', cr: '' };

/** Small vendor card with meta icons (ref 17) */
function VendorCard({ v, lang }: { v: Vendor; lang: Lang }) {
  const isAr = lang === 'ar';
  const nm = isAr ? v.name.ar : v.name.en;
  return (
    <Card className="h-full flex flex-col">
      <div className="flex items-start justify-between gap-2">
        <IconTile tone={v.status === 'blacklisted' ? 'bad' : v.status === 'active' ? 'brand' : 'neutral'} size={40}>
          <span className="font-semibold text-[15px]">{(nm || v.name.ar || '?').trim().slice(0, 1)}</span>
        </IconTile>
        <StatusChip map={STATUS_META} value={v.status} lang={lang} size="xs" />
      </div>
      <div className="mt-3 min-w-0">
        <div className="num text-[11px] text-ink-3">{v.ref}</div>
        <h3 className="font-semibold text-[15px] leading-snug truncate">{nm}</h3>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3 text-[11.5px] text-ink-3">
        {v.contactName && <span className="inline-flex items-center gap-1.5"><UserRound className="size-3.5" />{v.contactName}</span>}
        {v.email && <span className="inline-flex items-center gap-1.5 num" dir="ltr"><Mail className="size-3.5" />{v.email}</span>}
        {v.phone && <span className="inline-flex items-center gap-1.5 num" dir="ltr"><Phone className="size-3.5" />{v.phone}</span>}
        {v.cr && <span className="inline-flex items-center gap-1.5 num"><Hash className="size-3.5" />{v.cr}</span>}
      </div>
      {v.categories.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-3">
          {v.categories.map((c, i) => <Chip key={i} size="xs">{c}</Chip>)}
        </div>
      )}
      <div className="mt-auto pt-4">
        <div className="flex items-center justify-between rounded-inner bg-surface-2 px-3.5 py-2.5">
          <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-2"><FileSignature className="size-4" />{isAr ? 'العقود النشطة' : 'Active contracts'}</span>
          <span className="num text-[20px] font-light">{v.activeContractsCount}</span>
        </div>
      </div>
    </Card>
  );
}

export default function VendorsPage() {
  const { profile, locale, user } = useAuth();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<CreateVendorInput>({ ...BLANK });
  const [catInput, setCatInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [view, setView] = useState<View>('cards');

  const draft = useFormDraft<CreateVendorInput>({
    formKey: 'org:vendor:new', value: form, onRestore: setForm,
    open: showForm, onFound: () => setShowForm(true),
  });
  const lang: Lang = locale;
  const isAr = lang === 'ar';
  const canEdit = ORG_EDIT_ROLES.includes(profile?.role ?? '');

  const load = useCallback(() => {
    if (!profile?.orgId) return;
    listVendors(profile.orgId)
      .then(vendors => setState({ status: 'done', vendors }))
      .catch(() => setState({ status: 'done', vendors: [] }));
  }, [profile?.orgId]);
  useEffect(() => { load(); }, [load]);

  async function handleAdd() {
    if (!form.nameAr.trim()) { setFormError(isAr ? 'الاسم مطلوب' : 'Name is required'); return; }
    if (!profile?.orgId || !user) return;
    setSaving(true); setFormError('');
    try {
      await createVendor(profile.orgId, user.uid, form);
      void draft.clear();
      setShowForm(false); setForm({ ...BLANK }); setCatInput(''); load();
    } catch (e) { setFormError(String(e)); } finally { setSaving(false); }
  }

  const vendors = state.status === 'done' ? state.vendors : [];

  const columns: Column<Vendor>[] = [
    {
      key: 'name', header: isAr ? 'المورد' : 'Vendor', sort: v => (isAr ? v.name.ar : v.name.en) ?? '',
      cell: v => (
        <div className="min-w-[200px]">
          <div className="font-medium truncate max-w-[300px]">{isAr ? v.name.ar : v.name.en}</div>
          <div className="text-[11.5px] text-ink-3 num">{v.ref}</div>
        </div>
      ),
    },
    { key: 'contact', header: isAr ? 'جهة الاتصال' : 'Contact', hideBelow: 'md', sort: v => v.contactName ?? '', cell: v => <span className="text-ink-2">{v.contactName || '—'}</span> },
    { key: 'email', header: isAr ? 'البريد' : 'Email', hideBelow: 'lg', sort: v => v.email ?? '', cell: v => <span className="num text-ink-2 text-[12.5px]" dir="ltr">{v.email || '—'}</span> },
    {
      key: 'cats', header: isAr ? 'التصنيفات' : 'Categories', hideBelow: 'lg',
      cell: v => v.categories.length ? <div className="flex flex-wrap gap-1">{v.categories.slice(0, 3).map((c, i) => <Chip key={i} size="xs">{c}</Chip>)}{v.categories.length > 3 && <Chip size="xs">+{v.categories.length - 3}</Chip>}</div> : <span className="text-ink-3">—</span>,
    },
    { key: 'contracts', header: isAr ? 'العقود' : 'Contracts', sort: v => v.activeContractsCount ?? 0, cell: v => <span className="num font-medium">{v.activeContractsCount}</span> },
    { key: 'status', header: isAr ? 'الحالة' : 'Status', sort: v => v.status, cell: v => <StatusChip map={STATUS_META} value={v.status} lang={lang} size="xs" /> },
  ];

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        title={isAr ? 'الموردون والشركاء' : 'Vendors & partners'}
        subtitle={state.status === 'done'
          ? (isAr ? `${state.vendors.length} مورد مسجل في مساحة العمل.` : `${state.vendors.length} vendors registered in this workspace.`)
          : (isAr ? 'الموردون والشركاء والعقود النشطة.' : 'Vendors, partners and active contracts.')}
        actions={canEdit ? <Button onClick={() => setShowForm(s => !s)} icon={<Plus className="size-4" />}>{isAr ? 'إضافة مورد' : 'Add vendor'}</Button> : undefined}
      />
      <OrgTabs lang={lang} />

      {state.status === 'loading' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-36 rounded-card" />)}</div>
          <Skeleton className="h-[240px] rounded-card" />
        </div>
      )}

      {state.status === 'done' && state.vendors.length === 0 && (
        <Rise>
          <Card>
            <EmptyState lang={lang} icon={<Handshake className="size-6" />}
              title={isAr ? 'لا توجد بيانات حتى الآن' : 'No data yet'}
              body={isAr ? 'لا توجد بيانات حتى الآن. يمكنك إضافة البيانات يدويًا أو استيرادها لاحقًا.' : 'No data yet. You can add records manually or import them later.'}
              action={canEdit ? <Button onClick={() => setShowForm(true)} icon={<Plus className="size-4" />}>{isAr ? 'إضافة مورد' : 'Add vendor'}</Button> : undefined} />
          </Card>
        </Rise>
      )}

      {state.status === 'done' && state.vendors.length > 0 && (
        <>
          <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
            <KpiCard tone="feature" label={isAr ? 'كل الموردين' : 'All vendors'} value={vendors.length} icon={<Handshake className="size-4" />} />
            <KpiCard label={isAr ? 'نشطون' : 'Active'} value={vendors.filter(v => v.status === 'active').length} icon={<CircleCheck className="size-4" />} />
            <KpiCard label={isAr ? 'العقود النشطة' : 'Active contracts'} value={vendors.reduce((s, v) => s + (v.activeContractsCount || 0), 0)} icon={<FileSignature className="size-4" />} />
            <KpiCard label={isAr ? 'محظورون' : 'Blacklisted'} value={vendors.filter(v => v.status === 'blacklisted').length} icon={<Ban className="size-4" />} />
          </Stagger>

          <div className="flex justify-end mb-3">
            <PillTabs<View> value={view} onChange={setView} size="sm" items={[
              { key: 'cards', label: <LayoutGrid className="size-4" aria-label={isAr ? 'بطاقات' : 'Cards'} /> },
              { key: 'table', label: <LayoutList className="size-4" aria-label={isAr ? 'جدول' : 'Table'} /> },
            ]} />
          </div>

          {view === 'cards' ? (
            <Stagger className="grid sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
              {vendors.map(v => <Rise key={v.id}><VendorCard v={v} lang={lang} /></Rise>)}
            </Stagger>
          ) : (
            <Rise><Card>
              <DataTable lang={lang} rows={vendors} columns={columns} rowKey={v => v.id} exportName="vendors" initialSort={{ key: 'contracts', dir: 'desc' }} />
            </Card></Rise>
          )}
        </>
      )}

      <Modal
        open={showForm}
        onOpenChange={v => { if (!v) { setShowForm(false); setFormError(''); } else setShowForm(true); }}
        title={isAr ? 'مورد جديد' : 'New vendor'}
        subtitle={isAr ? 'الحقول المعلّمة بنجمة مطلوبة' : 'Fields marked with a star are required'}
        footer={<>
          <Button onClick={handleAdd} loading={saving}>{isAr ? 'حفظ' : 'Save'}</Button>
          <Button variant="ghost" onClick={() => { setShowForm(false); setFormError(''); }}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
          <div className="flex-1" />
          <SaveDraftButton draft={draft} />
        </>}
      >
        <DraftNotice draft={draft} />
        <FormGrid>
          <Field label={isAr ? 'الاسم (عربي)' : 'Name (Arabic)'} required>
            <Input dir="rtl" value={form.nameAr} onChange={e => setForm(f => ({ ...f, nameAr: e.target.value }))} invalid={!!formError && !form.nameAr.trim()} />
          </Field>
          <Field label={isAr ? 'الاسم (إنجليزي)' : 'Name (English)'}>
            <Input dir="ltr" value={form.nameEn ?? ''} onChange={e => setForm(f => ({ ...f, nameEn: e.target.value }))} />
          </Field>
          <Field label={isAr ? 'جهة الاتصال' : 'Contact name'}>
            <Input value={form.contactName ?? ''} onChange={e => setForm(f => ({ ...f, contactName: e.target.value }))} />
          </Field>
          <Field label={isAr ? 'البريد الإلكتروني' : 'Email'}>
            <Input type="email" dir="ltr" value={form.email ?? ''} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
          </Field>
          <Field label={isAr ? 'الهاتف' : 'Phone'}>
            <Input dir="ltr" value={form.phone ?? ''} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
          </Field>
          <Field label={isAr ? 'السجل التجاري' : 'CR number'}>
            <Input dir="ltr" value={form.cr ?? ''} onChange={e => setForm(f => ({ ...f, cr: e.target.value }))} />
          </Field>
          <Field className="sm:col-span-2" label={isAr ? 'التصنيفات' : 'Categories'} hint={isAr ? 'اكتب التصنيف ثم اضغط Enter' : 'Type a category and press Enter'}>
            {form.categories.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {form.categories.map((c, i) => (
                  <span key={i} className="inline-flex items-center gap-1 h-7 ps-3 pe-1 rounded-full bg-brand-soft text-brand text-[12px]">
                    {c}
                    <button type="button" aria-label={isAr ? 'حذف' : 'Remove'} onClick={() => setForm(f => ({ ...f, categories: f.categories.filter((_, j) => j !== i) }))}
                      className="grid place-items-center size-5 rounded-full hover:bg-bad/15 hover:text-bad transition-colors"><X className="size-3" /></button>
                  </span>
                ))}
              </div>
            )}
            <Input value={catInput} onChange={e => setCatInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && catInput.trim()) { setForm(f => ({ ...f, categories: [...f.categories, catInput.trim()] })); setCatInput(''); e.preventDefault(); } }}
              placeholder={isAr ? 'مثال: software' : 'e.g. software'} />
          </Field>
        </FormGrid>
        {formError && <Alert tone="bad" className="mt-4">{formError}</Alert>}
      </Modal>
    </AppShell>
  );
}
