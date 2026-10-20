---
description: Clean up generated files from planning, testing, and temporary artifacts
argument-hint: [ticket-id or --all] [--dry-run] [--keep-tests] [--keep-planning] [--force] [--model <cheap|mid|top>] [--help]
disable-model-invocation: true
---

# 🧹 Clean Command

This command must be invoked explicitly with `/clean` — it will not be auto-run by Claude.

Clean up generated files that are not needed for the final project after development is complete.

## Usage

```bash
/clean <TICKET-ID>          # Clean files for specific ticket
/clean --all              # Clean all generated files
/clean --dry-run          # Preview what would be deleted
/clean --keep-tests       # Clean but keep unit tests
/clean --help             # Show help documentation
```

## 🛡️ Safety Guard Active

> **⚠️ MANDATORY: This command follows the [Safety Guard Protocol](../SAFETY-GUARD.md)**

**Confirm per the [Safety Guard confirmation channels](../SAFETY-GUARD.md#confirmation-channel--cheapest-first):** routine edits go through Claude Code's own permission prompt (no extra confirmation block); batch or partial approvals use one `AskUserQuestion` tick-list; anything destructive or irreversible is spelled out in plain language first.

**⚠️ CRITICAL: This command DELETES files!**

**All deletions require confirmation:**
- Temporary/log files
- Planning documents
- E2E test scripts
- Generated artifacts

**Allowed without confirmation:**
- Scanning and listing files to clean
- `--dry-run` mode (preview only)
- Showing file sizes and categories

## Generated Files Tracking

The plugin tracks generated files in `.claude/generated-files.json`:

```json
{
  "version": "0.1.0",
  "tickets": {
    "<TICKET-ID>": {
      "created": "2025-12-29T10:00:00Z",
      "files": {
        "planning": [
          "planning/<TICKET-ID>/analysis.md",
          "planning/<TICKET-ID>/technical-design.md",
          "planning/<TICKET-ID>/README.md"
        ],
        "e2e": [
          "e2e/<TICKET-ID>/test-api.sh"
        ],
        "temp": [
          "build-errors.log",
          "test-errors.log"
        ]
      },
      "modified": [
        "src/Services/DealService.cs",
        "src/Controllers/DealController.cs"
      ],
      "tests": [
        "tests/Unit/Services/DealServiceTests.cs"
      ]
    }
  }
}
```

## File Categories

### 🗑️ Always Clean (Temporary)
Files that should always be removed after development:

| Pattern | Description |
|---------|-------------|
| `*.log` | Log files from build/test |
| `e2e/<ticket-id>/` | E2E curl scripts (after testing) |
| `*.tmp`, `*.temp` | Temporary files |
| `coverage/` | Test coverage reports |
| `TestResults/` | .NET test results |

### ⚠️ Optional Clean (Planning)
Files that can be cleaned after PR is merged:

| Pattern | Description |
|---------|-------------|
| `planning/<ticket-id>/` | Planning documents |

### ✅ Keep (Production Code)
Files that should NOT be cleaned:

| Pattern | Description |
|---------|-------------|
| `src/**/*.cs` | Source code |
| `tests/**/*.cs` | Unit tests (kept by default) |
| `*.csproj`, `*.sln` | Project files |
| `.claude/escalations.jsonl` | Durable escalation evidence; retain even with `--all` or when listed in generated-file tracking |

## Workflow

### Phase 1: Scan Generated Files

```bash
# Find all generated files for ticket
find . -path "*/planning/<TICKET-ID>/*" -o \
       -path "*/e2e/<TICKET-ID>/*" -o \
       -name "*.log" -o \
       -path "*/coverage/*" -o \
       -path "*/TestResults/*"
```

### Phase 2: Preview (Dry Run)

```markdown
## Clean Preview: <TICKET-ID>

### Will Delete (12 files)
| Category | Files | Size |
|----------|-------|------|
| Planning | 3 | 15 KB |
| E2E Scripts | 1 | 4 KB |
| Logs | 5 | 120 KB |
| Coverage | 3 | 2 MB |

### Will Keep
| Category | Files | Reason |
|----------|-------|--------|
| Unit Tests | 2 | Production tests |
| Source Code | 5 | Application code |

### Commands to Execute
```bash
rm -rf planning/<TICKET-ID>/
rm -rf e2e/<TICKET-ID>/
rm -f build-errors.log test-errors.log
rm -rf coverage/ TestResults/
```

Proceed with cleanup? (y/n)
```

### Phase 3: Execute Cleanup

```bash
#!/bin/bash
# Clean script for <TICKET-ID>

echo "🧹 Cleaning generated files for <TICKET-ID>..."

# Planning docs (optional - confirm first)
if [ "$CLEAN_PLANNING" = "true" ]; then
    rm -rf planning/<TICKET-ID>/
    echo "✓ Removed planning/<TICKET-ID>/"
fi

# E2E scripts (always clean after testing)
rm -rf e2e/<TICKET-ID>/
echo "✓ Removed e2e/<TICKET-ID>/"

# Log files
rm -f build-errors.log test-errors.log lint-errors.log
echo "✓ Removed log files"

# Coverage reports
rm -rf coverage/ TestResults/ .coverage/
echo "✓ Removed coverage reports"

# .NET artifacts
rm -rf bin/ obj/
echo "✓ Removed build artifacts"

# Node.js artifacts
rm -rf node_modules/.cache/ dist/ .next/
echo "✓ Removed Node.js artifacts"

echo "🎉 Cleanup complete!"
```

### Phase 4: Update Tracking

Remove ticket from `.claude/generated-files.json` after cleanup.

## Clean Options

### `--dry-run`
Preview what would be deleted without actually deleting:
```bash
/clean <TICKET-ID> --dry-run
```

### `--keep-tests`
Clean everything except unit tests:
```bash
/clean <TICKET-ID> --keep-tests
```

### `--keep-planning`
Keep planning docs (useful if PR not merged yet):
```bash
/clean <TICKET-ID> --keep-planning
```

### `--force`
Skip confirmation prompts:
```bash
/clean <TICKET-ID> --force
```

### `--all`
Clean all tracked tickets:
```bash
/clean --all
```

## Output Summary

```markdown
## Clean Complete: <TICKET-ID>

### Deleted
| Category | Count | Size Freed |
|----------|-------|------------|
| Planning docs | 3 | 15 KB |
| E2E scripts | 1 | 4 KB |
| Log files | 5 | 120 KB |
| Coverage | 3 | 2.1 MB |
| Build artifacts | 45 | 50 MB |
| **Total** | **57** | **52.2 MB** |

### Kept
| Category | Count | Reason |
|----------|-------|--------|
| Unit tests | 2 | `--keep-tests` |
| Source code | 5 | Production code |

### Tracking Updated
- Removed <TICKET-ID> from generated-files.json
- Remaining tracked tickets: 3
```

## When to Clean

### After PR Merged
```bash
# Full cleanup - PR is merged, all files can go
/clean <TICKET-ID>
```

### After Local Testing
```bash
# Keep planning docs (still need for PR review)
/clean <TICKET-ID> --keep-planning
```

### Before Switching Tasks
```bash
# Quick cleanup of temp files only
/clean <TICKET-ID> --keep-planning --keep-tests
```

### Workspace-wide Cleanup
```bash
# Clean all completed tickets
/clean --all
```

## Flags

| Flag | Description |
|------|-------------|
| `--dry-run` | Preview what would be deleted |
| `--keep-tests` | Clean everything except unit tests |
| `--keep-planning` | Keep planning docs during cleanup |
| `--force` | Skip confirmation prompts |
| `--all` | Clean all tracked tickets |
| `--model <tier>` | Override default model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) |

## Model Routing
| Phase | Default Model | Purpose |
|-------|--------------|---------|
| All phases | haiku | File listing and cleanup |

## Integration with Workflow

The recommended workflow includes cleanup:

```
plan → implement → test → fix → optimize → verify → clean
                                                                    ↑
                                                            After PR merged
```

## Gitignore Recommendations

Add to `.gitignore` to prevent generated files from being committed:

```gitignore
# VLoop generated files
e2e/*/test-api.sh
*.log
coverage/
TestResults/
.coverage/

# Keep planning docs (they should be committed)
# !planning/
```

## Safety Features

1. **Dry run by default for --all**: Always previews before bulk delete
2. **Excludes source code**: Never deletes `src/` or production code
3. **Excludes tests by default**: Use `--include-tests` to also delete tests
4. **Confirmation prompt**: Asks before deleting planning docs
5. **Tracking file**: Keeps record of what was generated
