#!/usr/bin/env python3
"""
Sprint 3A-7 — Portfolio Import Navigation Integration Patch
===========================================================
Patches all 4 portfolio import pages to:
  1. Remove the inline `const STEPS` + `function StepIndicator` block
  2. Remove any section comment immediately above STEPS if present
  3. Add import of PortfolioImportStepNav
  4. Replace <StepIndicator current="..." /> with <PortfolioImportStepNav currentStep="..." />
  5. Replace the wrapper <div> + StepIndicator usage with the single component call

Run from: D:\\Project Management Tool\\pmo-platform
Usage:    python patch_import_navigation.py

Idempotent: safe to run multiple times.
Creates .bak backups before modifying.
"""

import re
import shutil
from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).parent

# ── Files to patch ────────────────────────────────────────────────

PAGES = {
    "source":  PROJECT_ROOT / "app" / "projects" / "import" / "page.tsx",
    "mapping": PROJECT_ROOT / "app" / "projects" / "import" / "mapping" / "page.tsx",
    "preview": PROJECT_ROOT / "app" / "projects" / "import" / "preview" / "page.tsx",
    "confirm": PROJECT_ROOT / "app" / "projects" / "import" / "confirm" / "page.tsx",
}

# ── JSX replacement targets ───────────────────────────────────────

# Maps the old <StepIndicator current="..."> to new currentStep prop value
STEP_KEY_MAP = {
    "Source Selection":  "source",
    "Field Mapping":     "mapping",
    "Preview":           "preview",
    "User Confirmation": "confirm",
}

IMPORT_LINE = (
    'import PortfolioImportStepNav from '
    '"@/components/projects/import/PortfolioImportStepNav";'
)

# ── Helpers ───────────────────────────────────────────────────────

def backup(path: Path) -> None:
    bak = path.with_suffix(".tsx.bak")
    shutil.copy2(path, bak)
    print(f"    backup → {bak.name}")


def already_patched(content: str) -> bool:
    return "PortfolioImportStepNav" in content


def add_import(content: str) -> str:
    """Insert PortfolioImportStepNav import after the last 'import' line."""
    if IMPORT_LINE in content:
        return content

    lines = content.split("\n")
    last_import_idx = -1
    for i, line in enumerate(lines):
        if line.strip().startswith("import "):
            last_import_idx = i

    if last_import_idx == -1:
        # Prepend after "use client" if no imports found
        for i, line in enumerate(lines):
            if '"use client"' in line or "'use client'" in line:
                lines.insert(i + 1, IMPORT_LINE)
                return "\n".join(lines)
        lines.insert(0, IMPORT_LINE)
    else:
        lines.insert(last_import_idx + 1, IMPORT_LINE)

    return "\n".join(lines)


def remove_steps_constant(content: str) -> str:
    """
    Remove `const STEPS = [...] as const;` block (single or multi-line).
    Also removes the blank line that follows.
    """
    # Multi-line form: const STEPS = [\n...\n] as const;
    pattern_ml = re.compile(
        r'\n?[ \t]*const STEPS = \[[\s\S]*?\] as const;\n?',
        re.MULTILINE,
    )
    content, n = pattern_ml.subn("", content)
    if n:
        return content

    # Single-line form (unlikely but safe): const STEPS = [...] as const;
    pattern_sl = re.compile(r'[ \t]*const STEPS = \[.*?\] as const;\n?')
    content = pattern_sl.sub("", content)
    return content


def remove_step_indicator_function(content: str) -> str:
    """
    Remove the entire `function StepIndicator(...) { ... }` definition.
    Uses brace-depth counting to find the closing brace.
    Also removes an immediately preceding section comment block if present.
    """
    lines = content.split("\n")
    result: list[str] = []
    i = 0

    while i < len(lines):
        line = lines[i]

        # Detect StepIndicator function start
        if re.match(r'\s*function StepIndicator\s*\(', line):
            # Optionally rewind to remove preceding separator comment
            j = len(result) - 1
            while j >= 0:
                prev = result[j].strip()
                if prev == "" or re.match(r'^//\s*[─\-=]{5,}', prev) or prev.startswith("//"):
                    j -= 1
                else:
                    break
            # Only remove if the preceding lines are purely comment/blank
            candidate = result[j + 1:]
            if all(
                l.strip() == "" or l.strip().startswith("//")
                for l in candidate
            ):
                result = result[: j + 1]

            # Skip the function body using brace depth
            depth = 0
            while i < len(lines):
                depth += lines[i].count("{") - lines[i].count("}")
                i += 1
                if depth == 0:
                    # Skip one trailing blank line
                    if i < len(lines) and lines[i].strip() == "":
                        i += 1
                    break
            continue

        result.append(line)
        i += 1

    return "\n".join(result)


def replace_jsx_usage(content: str, step_key: str) -> str:
    """
    Replace:
        <div style={{ ... }}>
          <div style={{ ... }}>Import Flow...</div>
          <StepIndicator current="..." />
        </div>
    with:
        <PortfolioImportStepNav currentStep="..." />

    Falls back to a simpler replacement if the wrapper pattern isn't matched.
    """
    current_label = next(
        (label for label, key in STEP_KEY_MAP.items() if key == step_key),
        None,
    )
    if current_label is None:
        return content

    new_jsx = f'<PortfolioImportStepNav currentStep="{step_key}" />'

    # ── Pattern 1: full wrapper div containing StepIndicator ──────
    # Matches the <div style={{...}}> wrapper block that contains
    # the "Import Flow" label and StepIndicator call.
    wrapper_pattern = re.compile(
        r'\{/\*\s*[─\-]* Step indicator[^\n]*\*/\}\s*\n\s*'  # optional JSX comment
        r'<div\s+style=\{[^}]*\}[^>]*>[\s\S]*?'              # opening div
        r'<StepIndicator\s+current="' + re.escape(current_label) + r'"\s*/>'
        r'[\s\S]*?</div>',                                    # closing div
        re.MULTILINE,
    )
    content, n1 = wrapper_pattern.subn(new_jsx, content)
    if n1:
        print(f"    ✓ Replaced wrapper+StepIndicator with PortfolioImportStepNav")
        return content

    # ── Pattern 2: bare <StepIndicator ... /> call only ───────────
    bare_pattern = re.compile(
        r'<StepIndicator\s+current="' + re.escape(current_label) + r'"\s*/>'
    )
    content, n2 = bare_pattern.subn(new_jsx, content)
    if n2:
        print(f"    ✓ Replaced bare StepIndicator with PortfolioImportStepNav")
    else:
        print(f"    ⚠ StepIndicator for '{current_label}' not found — manual review needed")

    return content


def fix_jsx_comment_braces(content: str) -> str:
    """Sprint safety rule: JSX comments must end with */} not */}}"""
    return content.replace("*/}}", "*/}")


def patch_file(path: Path, step_key: str) -> bool:
    if not path.exists():
        print(f"  ⚠ Not found: {path}")
        return False

    print(f"\n  Patching: {path.relative_to(PROJECT_ROOT)}")
    content = path.read_text(encoding="utf-8")

    if already_patched(content):
        print(f"    ✓ Already patched — skipping")
        return True

    backup(path)

    content = fix_jsx_comment_braces(content)
    content = add_import(content)
    content = remove_steps_constant(content)
    content = remove_step_indicator_function(content)
    content = replace_jsx_usage(content, step_key)

    path.write_text(content, encoding="utf-8")
    print(f"    ✓ Patch complete")
    return True


# ── Main ──────────────────────────────────────────────────────────

def main() -> None:
    print("=" * 60)
    print("Sprint 3A-7 — Portfolio Import Navigation Patch")
    print("=" * 60)

    success = 0
    for step_key, page_path in PAGES.items():
        ok = patch_file(page_path, step_key)
        if ok:
            success += 1

    print(f"\n{'=' * 60}")
    print(f"Patched {success}/{len(PAGES)} files.")

    if success < len(PAGES):
        print("\n⚠  Some files were not found.")
        print("   Ensure Sprint 3A-3 through 3A-6 tar.gz files were extracted first.")
        sys.exit(1)

    print("\nNext: run 'npm run build' to verify 0 TypeScript errors.")
    print("The component is at:")
    print("  components/projects/import/PortfolioImportStepNav.tsx")


if __name__ == "__main__":
    main()
