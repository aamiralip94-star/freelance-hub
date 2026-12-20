#!/usr/bin/env python3
"""Generate clean, secret-free ZIP deliverables for FreelanceHub AI OS."""
import os
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXPORTS = ROOT / "exports"
EXPORTS.mkdir(exist_ok=True)

EXCLUDE_DIRS = {
    "node_modules",
    ".git",
    "exports",
    "uploads",
    "private",
    "backups",
    "__pycache__",
    ".next",
    ".turbo",
}

EXCLUDE_NAMES = {
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    ".DS_Store",
}

EXCLUDE_SUFFIXES = (".zip", ".fhbackup", ".log", ".pem", ".key")

AI_MODULE_PATHS = [
    ".env.example",
    "AI_OS_DOCUMENTATION.md",
    "scripts/build-zips.py",
    "backend/src/models/ai-os.js",
    "backend/src/services/ai-audit.service.js",
    "backend/src/services/ai-providers.service.js",
    "backend/src/services/ai-local-brain.service.js",
    "backend/src/services/ai-tools.service.js",
    "backend/src/services/ai-orchestrator.service.js",
    "backend/src/services/ai-website.service.js",
    "backend/src/services/ai-bi.service.js",
    "backend/src/services/ai-guardian-realtime.service.js",
    "backend/src/services/ai.service.js",
    "backend/src/services/ai-runtime.js",
    "backend/src/services/platform-ai.service.js",
    "backend/src/services/conversation-analysis.service.js",
    "backend/src/routes/ai.routes.js",
    "backend/src/routes/ai-os.routes.js",
    "backend/src/routes/guardian.routes.js",
    "backend/src/services/guardian.service.js",
    "backend/tests/ai-runtime.test.js",
    "backend/tests/ai-os.integration.test.js",
    "frontend/src/components/SafeAIMarkdown.jsx",
    "frontend/src/components/FloatingAIWidget.jsx",
    "frontend/src/pages/AIHub.jsx",
    "frontend/src/pages/AIWebsiteStudio.jsx",
    "frontend/src/pages/admin/AdminAICommandCentre.jsx",
]


def is_excluded(rel: Path) -> bool:
    for part in rel.parts:
        if part in EXCLUDE_DIRS:
            return True
    if rel.name in EXCLUDE_NAMES or rel.name.startswith(".env.") and rel.name != ".env.example":
        return True
    if rel.name.endswith(EXCLUDE_SUFFIXES):
        return True
    return False


def build_ai_zip() -> Path:
    out = EXPORTS / "freelancehub-ai-module.zip"
    count = 0
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for rel_str in AI_MODULE_PATHS:
            full = ROOT / rel_str
            if full.is_file():
                zf.write(full, arcname=rel_str)
                count += 1
    print(f"Created {out} ({count} files, {out.stat().st_size:,} bytes)")
    return out


def build_complete_zip() -> Path:
    out = EXPORTS / "freelancehub-complete.zip"
    count = 0
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for dirpath, dirnames, filenames in os.walk(ROOT):
            dirnames[:] = [d for d in dirnames if d not in EXCLUDE_DIRS]
            for fn in filenames:
                full = Path(dirpath) / fn
                rel = full.relative_to(ROOT)
                if is_excluded(rel):
                    continue
                zf.write(full, arcname=str(rel))
                count += 1
    print(f"Created {out} ({count} files, {out.stat().st_size:,} bytes)")
    return out


if __name__ == "__main__":
    build_ai_zip()
    build_complete_zip()
