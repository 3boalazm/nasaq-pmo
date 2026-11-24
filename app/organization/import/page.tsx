'use client';
export const dynamic = 'force-dynamic';
import React from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth/AuthContext';

const PAGE_TITLE = { ar: 'استيراد البيانات', en: 'Import Data' };

const IMPORT_TYPES = [
  { icon: '🏢', ar: 'الهيكل التنظيمي', en: 'Organization Hierarchy', formats: 'Excel / CSV', note_ar: 'الاسم، النوع، الجهة الأم، الرمز', note_en: 'Name, Type, Parent, Code' },
  { icon: '📁', ar: 'المشاريع', en: 'Projects', formats: 'Excel / CSV', note_ar: 'اسم المشروع، الحالة، PM، التواريخ، الميزانية', note_en: 'Project name, Status, PM, Dates, Budget' },
  { icon: '🚀', ar: 'المبادرات الاستراتيجية', en: 'Strategic Initiatives', formats: 'Excel / CSV', note_ar: 'الاسم، الهدف المرتبط، المالك', note_en: 'Name, Linked Objective, Owner' },
  { icon: '🏛️', ar: 'اللجان وأعضاؤها', en: 'Committees & Members', formats: 'Excel / CSV', note_ar: 'اسم اللجنة، النوع، الرئيس، الأعضاء', note_en: 'Committee name, Type, Chair, Members' },
  { icon: '📋', ar: 'سياسات SLA', en: 'SLA Policies', formats: 'Excel / CSV', note_ar: 'العنوان، وقت الاستجابة، وقت الحل', note_en: 'Title, Response time, Resolution time' },
  { icon: '🤝', ar: 'الموردون والشركاء', en: 'Vendors & Partners', formats: 'Excel / CSV', note_ar: 'الاسم، السجل التجاري، التصنيفات', note_en: 'Name, CR No., Categories' },
];

export default function ImportPage() {
  const { locale } = useAuth();
  const isAr = locale === 'ar';
  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div dir={isAr ? 'rtl' : 'ltr'} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ fontSize: 12, color: 'var(--color-text-muted)', display: 'flex', gap: 6 }}>
          <Link href="/organization" style={{ color: 'inherit', textDecoration: 'none' }}>{isAr ? 'ملف المنظمة' : 'Organization'}</Link>
          <span>›</span><span style={{ color: 'var(--color-gold)', fontWeight: 600 }}>{isAr ? 'استيراد البيانات' : 'Import Data'}</span>
        </div>

        {/* Header */}
        <div style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 14, padding: '22px 26px', borderTop: '3px solid var(--gold-border)' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 800, color: 'var(--navy-mid)' }}>
            {isAr ? '📥 استيراد البيانات' : '📥 Data Import'}
          </h2>
          <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--color-text-muted)', lineHeight: 1.7 }}>
            {isAr
              ? 'يمكنك استيراد بيانات المنظمة من ملفات Excel أو CSV. هذه الميزة ستتوفر قريباً. في الوقت الحالي، يمكن إضافة البيانات يدويًا من كل صفحة.'
              : 'You can import organizational data from Excel or CSV files. This feature is coming soon. For now, data can be added manually from each section page.'}
          </p>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '7px 14px', background: '#fef3c7', border: '1px solid #fde68a', borderRadius: 8, fontSize: 12, color: '#92400e' }}>
            🚧 {isAr ? 'هذه الميزة قيد التطوير — قريباً' : 'This feature is under development — coming soon'}
          </div>
        </div>

        {/* Supported import types */}
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--navy-mid)', marginBottom: 14 }}>
            {isAr ? 'أنواع البيانات المدعومة (مستقبلاً):' : 'Supported import types (upcoming):'}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
            {IMPORT_TYPES.map((item, i) => (
              <div key={i} style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 12, padding: '16px 18px', opacity: 0.8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: 22 }}>{item.icon}</span>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--navy-mid)' }}>{isAr ? item.ar : item.en}</div>
                    <div style={{ fontSize: 10, color: 'var(--color-text-muted)', fontFamily: 'monospace' }}>{item.formats}</div>
                  </div>
                </div>
                <div style={{ fontSize: 11, color: 'var(--color-text-muted)', lineHeight: 1.6 }}>
                  {isAr
                    ? <>الحقول: <span style={{ color: 'var(--color-text-secondary)' }}>{item.note_ar}</span></>
                    : <>Fields: <span style={{ color: 'var(--color-text-secondary)' }}>{item.note_en}</span></>}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Manual add links */}
        <div className="card" style={{ padding: '18px 22px' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--navy-mid)', marginBottom: 14 }}>
            {isAr ? '✏️ إضافة يدوية (متاح الآن)' : '✏️ Manual Entry (available now)'}
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {[
              { href: '/organization/structure',  ar: '+ إضافة جهة',          en: '+ Add Entity' },
              { href: '/organization/committees', ar: '+ إضافة لجنة',         en: '+ Add Committee' },
              { href: '/organization/vendors',    ar: '+ إضافة مورد',         en: '+ Add Vendor' },
              { href: '/organization/sla',        ar: '+ إضافة اتفاقية SLA', en: '+ Add SLA Policy' },
            ].map(l => (
              <Link key={l.href} href={l.href} style={{ padding: '7px 16px', background: 'var(--color-bg)', color: 'var(--navy-mid)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 13, fontWeight: 600, textDecoration: 'none', transition: 'all .15s' }}
                onMouseEnter={e => { (e.currentTarget as HTMLAnchorElement).style.borderColor = 'var(--gold-border)'; (e.currentTarget as HTMLAnchorElement).style.background = 'var(--gold-glow)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLAnchorElement).style.borderColor = 'var(--color-border)'; (e.currentTarget as HTMLAnchorElement).style.background = 'var(--color-bg)'; }}>
                {isAr ? l.ar : l.en}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
