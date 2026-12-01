"use client";
/**
 * components/projects/import/PortfolioImportStepNav.tsx
 *
 * Shared navigation for the portfolio import flow — UI v2.
 * Ref 11 (JourneyStepper) for the 6-step progress, ref 4/7 (PillTabs) for
 * the quick jump between the 4 available import pages.
 *
 * Props:
 *   currentStep: "source" | "mapping" | "preview" | "confirm"
 *
 * Rules:
 *   - No Firebase imports
 *   - Used in import pages only
 */

import { ArrowLeftRight, Info } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { Card, JourneyStepper, PillTabs, type Lang } from "@/components/nq";

// ─────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────

export type ImportStep = "source" | "mapping" | "preview" | "confirm";

// ─────────────────────────────────────────────────────────────────
// Flow configuration
// ─────────────────────────────────────────────────────────────────

interface FlowStepConfig {
  readonly key:       string;
  readonly ar:        string;
  readonly en:        string;
  readonly href:      string | null;
  readonly available: boolean;
  readonly navKey:    ImportStep | null;
}

const FLOW_STEPS: FlowStepConfig[] = [
  { key: "source",     ar: "اختيار المصدر",  en: "Source selection",  href: "/projects/import",         available: true,  navKey: "source"  },
  { key: "mapping",    ar: "مطابقة الحقول",  en: "Field mapping",     href: "/projects/import/mapping", available: true,  navKey: "mapping" },
  { key: "validation", ar: "التحقق",         en: "Validation",        href: null,                       available: false, navKey: null      },
  { key: "preview",    ar: "المعاينة",       en: "Preview",           href: "/projects/import/preview", available: true,  navKey: "preview" },
  { key: "confirm",    ar: "تأكيد المستخدم", en: "User confirmation", href: "/projects/import/confirm", available: true,  navKey: "confirm" },
  { key: "commit",     ar: "التنفيذ",        en: "Commit",            href: null,                       available: false, navKey: null      },
];

// Maps ImportStep key → visual index in the 6-step flow
const STEP_INDEX: Record<ImportStep, number> = {
  source:  0,
  mapping: 1,
  preview: 3,
  confirm: 4,
};

// ─────────────────────────────────────────────────────────────────
// Props
// ─────────────────────────────────────────────────────────────────

interface PortfolioImportStepNavProps {
  currentStep: ImportStep;
}

// ─────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────

export default function PortfolioImportStepNav({ currentStep }: PortfolioImportStepNavProps) {
  const { locale } = useAuth();
  const lang: Lang = locale === "en" ? "en" : "ar";
  const isAr = lang === "ar";
  const currentIdx = STEP_INDEX[currentStep];

  const steps = FLOW_STEPS.map(s => ({
    label: s[lang],
    sub: s.available ? undefined : (isAr ? "قريبًا" : "Coming soon"),
  }));

  const navTabs = FLOW_STEPS
    .filter(s => s.available && s.navKey !== null)
    .map(s => ({ key: s.navKey as ImportStep, label: s[lang], href: s.href as string }));

  return (
    <Card className="mb-5">
      <JourneyStepper
        steps={steps}
        current={currentIdx}
        lang={lang}
        caption={
          <span className="text-[13px] font-semibold text-ink">
            {isAr ? "مسار الاستيراد" : "Import flow"}
          </span>
        }
      />

      <div className="flex flex-wrap items-center gap-3 mt-5 pt-4 border-t border-line">
        <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-3">
          <ArrowLeftRight className="size-3.5" />
          {isAr ? "الانتقال إلى:" : "Jump to:"}
        </span>
        <PillTabs<ImportStep> items={navTabs} value={currentStep} size="sm" layoutKey="import-step-nav" />
        <span className="ms-auto inline-flex items-center gap-1.5 text-[11.5px] text-ink-3">
          <Info className="size-3.5" />
          {isAr ? "خطوتا التحقق والتنفيذ متاحتان في إصدارات لاحقة" : "Validation & Commit available in future sprints"}
        </span>
      </div>
    </Card>
  );
}
