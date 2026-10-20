---
description: Show workflow status, generated files, and remaining tasks for a ticket
argument-hint: [ticket-id] [--verbose] [--json] [--model <cheap|mid|top>] [--help]
allowed-tools: Bash(git:*), Bash(ls:*), Bash(cat:*)
---

# Workflow Status

Display the current status of ticket implementation workflow, generated files, and remaining tasks.

## Usage

```bash
/status                    # Status of current work
/status <TICKET-ID>          # Status of specific ticket
/status --verbose          # Detailed status
/status --json             # Output as JSON
/status --help             # Show help documentation
/status <TICKET-ID> --sync-state # Refresh manifest, then show status
```

`--sync-state` forces the command to recalculate workflow data, rewrite `.github/copilot/workflow-state/<ticket>.json`, and mirror the latest generated files so Copilot and Claude immediately see the refreshed status.

## Workflow

### Phase 1: Identify Context

1. **Get Current Ticket**
   - From argument: `$ARGUMENTS`
   - From branch name: `feat/<TICKET-ID>/*` or `fix/<TICKET-ID>/*`
   - From recent planning folder

2. **Detect Project Type**
   - `.sln` → .NET
   - `package.json` → Node.js

### Phase 2: Gather Status Information

#### 2.1 Git Status
```bash
# Current branch
git branch --show-current

# Uncommitted changes
git status --porcelain

# Recent commits on branch
git log --oneline -5

# Ahead/behind remote
git rev-list --left-right --count origin/main...HEAD
```

#### 2.2 Planning Documents
```bash
# Check planning folder exists
ls planning/<ticket-id>/

# List planning files
ls -la planning/<ticket-id>/
```

#### 2.3 Generated Files
```bash
# Check .claude tracking file
cat .claude/generated-files.json 2>/dev/null || echo "{}"

# List test files
ls tests/Unit/*<ticket-related>* 2>/dev/null
ls e2e/<ticket-id>/ 2>/dev/null
```

#### 2.4 Build Status
```bash
# .NET
dotnet build --no-restore 2>&1 | tail -5

# Node.js
npm run build 2>&1 | tail -5
```

#### 2.5 Test Status
```bash
# .NET
dotnet test --no-build --list-tests 2>/dev/null | head -20

# Node.js
npm test -- --listTests 2>/dev/null | head -20
```

### Phase 3: Determine Workflow Stage

| Stage | Indicators |
|-------|------------|
| Planning | `planning/<ticket>/analysis.md` exists |
| Design | `planning/<ticket>/technical-design.md` exists |
| Implementation | Source files modified |
| Testing | Test files created |
| Review | All tests pass, format clean |
| Ready to Commit | No uncommitted changes |

## Status Output Format

```markdown
## Workflow Status: <TICKET-ID>

### Quick Summary
| Item | Status |
|------|--------|
| Stage | Implementation |
| Branch | feat/<TICKET-ID>/add-deal-endpoint |
| Build | Pass |
| Tests | 12/15 passing |
| Format | Pass |

### Progress
```
[##########----------] 50%
Planning -> Design -> [Implementation] -> Testing -> Review -> Done
```

---

### Planning Documents
| File | Status | Last Modified |
|------|--------|---------------|
| analysis.md | Complete | 2 hours ago |
| technical-design.md | Complete | 2 hours ago |
| README.md | Complete | 2 hours ago |

---

### Generated Files
| Category | Files | Status |
|----------|-------|--------|
| Source | 3 files | Created |
| Tests | 2 files | Created |
| E2E | 1 file | Pending |

**Source Files:**
- `src/Services/DealService.cs` - New
- `src/Controllers/DealController.cs` - New
- `src/Models/DealDto.cs` - New

**Test Files:**
- `tests/Unit/Services/DealServiceTests.cs` - New
- `tests/Unit/Controllers/DealControllerTests.cs` - Pending

---

### Git Status
| Item | Value |
|------|-------|
| Branch | feat/<TICKET-ID>/add-deal-endpoint |
| Base | main |
| Ahead | 3 commits |
| Behind | 0 commits |
| Uncommitted | 2 files |

**Uncommitted Changes:**
- M src/Services/DealService.cs
- A tests/Unit/Services/DealServiceTests.cs

**Recent Commits:**
- `abc1234` feat(<TICKET-ID>): add DealService
- `def5678` feat(<TICKET-ID>): add DealController
- `ghi9012` docs(<TICKET-ID>): add technical design

---

### Build & Test Status
| Check | Status | Details |
|-------|--------|---------|
| Build | Pass | 0 errors, 0 warnings |
| Tests | Partial | 12/15 passing |
| Format | Pass | No issues |
| Lint | Pass | No warnings |

**Failing Tests:**
- `DealServiceTests.GetById_WhenNotFound_ReturnsNull`
- `DealServiceTests.Create_WhenInvalid_ThrowsException`
- `DealControllerTests.Post_WhenValid_Returns201`

---

### Remaining Tasks
- [ ] Fix 3 failing tests
- [ ] Add e2e test script
- [ ] Update README
- [ ] Create PR

---

### Next Commands
```bash
/fix --test              # Fix failing tests
/test e2e                # Generate e2e scripts
/review                  # Review before commit
/verify <TICKET-ID> # Commit and create PR
```
```

## Verbose Mode (`--verbose`)

Additional information:
- Full file paths
- Complete git log
- All test names
- Detailed build output
- Coverage report summary

## JSON Output (`--json`)

The JSON output mirrors the data stored in `.github/copilot/workflow-state/<ticket>.json` when available:

```json
{
  "ticket": "<TICKET-ID>",
  "stage": "implementation",
  "branch": "feat/<TICKET-ID>/add-deal-endpoint",
  "planning": {
    "analysis": true,
    "technicalDesign": true
  },
  "files": {
    "source": ["src/Services/DealService.cs"],
    "tests": ["tests/Unit/Services/DealServiceTests.cs"],
    "e2e": []
  },
  "git": {
    "ahead": 3,
    "behind": 0,
    "uncommitted": 2
  },
  "checks": {
    "build": "pass",
    "tests": { "passed": 12, "failed": 3, "total": 15 },
    "format": "pass",
    "lint": "pass"
  }
}
```

## Flags

| Flag | Description |
|------|-------------|
| `--verbose` | Show detailed status information |
| `--json` | Output status as JSON |
| `--sync-state` | Refresh manifest and recalculate workflow data |
| `--model <tier>` | Override default model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) |

## Model Routing
| Phase | Default Model | Purpose |
|-------|--------------|---------|
| All phases | haiku | Simple status gathering |

## Integration

- Reads from **plan** output
- Tracks **implement** progress
- Monitors **test** results
- Prepares for **verify**
