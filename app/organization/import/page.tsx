'use client';

/**
 * Organization import — UI v2. Form sections + alert, ref 4 (dark sub-nav).
 * The import itself is not built yet; this page lists what it will accept.
 */

export const dynamic = 'force-dynamic';

import React from 'react';
import { Network, FolderKanban, Rocket, Users2, Timer, Handshake, Construction, Plus, FileSpreadsheet } from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { OrgTabs } from '@/components/org/OrgTabs';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  PageHeader, FormSection, Alert, Button, Chip, IconTile, Stagger, Rise, type Lang,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'استيراد البيانات', en: 'Import Data' };

const IMPORT_TYPES = [
  { Icon: Network,      ar: 'الهيكل التنظيمي',         en: 'Organization hierarchy', formats: 'Excel / CSV', note_ar: 'الاسم، النوع، الجهة الأم، الرمز',                 note_en: 'Name, type, parent, code' },
  { Icon: FolderKanban, ar: 'المشاريع',                 en: 'Projects',               formats: 'Excel / CSV', note_ar: 'اسم المشروع، الحالة، مدير المشروع، التواريخ، الميزانية', note_en: 'Project name, status, PM, dates, budget' },
  { Icon: Rocket,       ar: 'المبادرات الاستراتيجية',   en: 'Strategic initiatives',  formats: 'Excel / CSV', note_ar: 'الاسم، الهدف المرتبط، المالك',                    note_en: 'Name, linked objective, owner' },
  { Icon: Users2,       ar: 'اللجان وأعضاؤها',          en: 'Committees & members',   formats: 'Excel / CSV', note_ar: 'اسم اللجنة، النوع، الرئيس، الأعضاء',              note_en: 'Committee name, type, chair, members' },
  { Icon: Timer,        ar: 'سياسات SLA',               en: 'SLA policies',           formats: 'Excel / CSV', note_ar: 'العنوان، وقت الاستجابة، وقت الحل',                note_en: 'Title, response time, resolution time' },
  { Icon: Handshake,    ar: 'الموردون والشركاء',        en: 'Vendors & partners',     formats: 'Excel / CSV', note_ar: 'الاسم، السجل التجاري، التصنيفات',                 note_en: 'Name, CR number, categories' },
];

const MANUAL = [
  { href: '/organization/structure',  ar: 'إضافة جهة',          en: 'Add unit' },
  { href: '/organization/committees', ar: 'إضافة لجنة',         en: 'Add committee' },
  { href: '/organization/vendors',    ar: 'إضافة مورد',         en: 'Add vendor' },
  { href: '/organization/sla',        ar: 'إضافة اتفاقية SLA', en: 'Add SLA policy' },
];

export default function ImportPage() {
  const { locale } = useAuth();
  const lang: Lang = locale;
  const isAr = lang === 'ar';
  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        title={isAr ? 'استيراد البيانات' : 'Data import'}
        subtitle={isAr
          ? 'يمكنك استيراد بيانات المنظمة من ملفات Excel أو CSV. ستتوفر هذه الميزة قريبًا، ويمكن حاليًا إضافة البيانات يدويًا من كل صفحة.'
          : 'You can import organizational data from Excel or CSV files. This feature is coming soon; for now, data can be added manually from each section.'}
      />
      <OrgTabs lang={lang} />

      <Stagger className="space-y-4">
        <Rise>
          <Alert tone="warn" icon={<Construction className="size-4" />}>
            <strong>{isAr ? 'هذه الميزة قيد التطوير' : 'This feature is under development'}</strong>
            {' · '}{isAr ? 'ستتاح قريبًا.' : 'Coming soon.'}
          </Alert>
        </Rise>

        <Rise>
          <FormSection step={1} title={isAr ? 'أنواع البيانات المدعومة مستقبلًا' : 'Supported import types (upcoming)'}
            subtitle={isAr ? 'الحقول المتوقعة في كل ملف' : 'The fields each file is expected to contain'}>
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {IMPORT_TYPES.map((item, i) => (
                <div key={i} className="rounded-inner border border-dashed border-line-strong bg-surface-2/60 p-4">
                  <div className="flex items-center gap-3">
                    <IconTile size={38} tone="neutral"><item.Icon className="size-4" /></IconTile>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[13.5px] truncate">{isAr ? item.ar : item.en}</div>
                      <Chip size="xs" className="mt-1" icon={<FileSpreadsheet className="size-3" />}>{item.formats}</Chip>
                    </div>
                  </div>
                  <div className="text-[11.5px] text-ink-3 mt-3 leading-relaxed">
                    {isAr ? 'الحقول: ' : 'Fields: '}<span className="text-ink-2">{isAr ? item.note_ar : item.note_en}</span>
                  </div>
                  <div className="mt-3 h-1.5 rounded-full hatch border border-line" aria-hidden />
                </div>
              ))}
            </div>
          </FormSection>
        </Rise>

        <Rise>
          <FormSection step={2} title={isAr ? 'الإضافة اليدوية (متاحة الآن)' : 'Manual entry (available now)'}
            subtitle={isAr ? 'أضف السجلات مباشرة من صفحة كل قسم' : 'Add records directly from each section page'}>
            <div className="flex flex-wrap gap-2">
              {MANUAL.map(l => (
                <Button key={l.href} variant="secondary" href={l.href} icon={<Plus className="size-4" />}>{isAr ? l.ar : l.en}</Button>
              ))}
            </div>
          </FormSection>
        </Rise>
      </Stagger>
    </AppShell>
  );
}
