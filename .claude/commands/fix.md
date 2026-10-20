---
description: Detect errors, analyze root cause, and suggest fixes
argument-hint: [file-path or error-message] [--build] [--test] [--lint] [--auto-fix] [--verbose] [--model <cheap|mid|top>] [--council] [--debate] [--help]
---

# 🔧 Fix Command

Detect errors, analyze root cause, and provide actionable fix recommendations.

## Usage

```bash
/fix                                    # Analyze all errors in workspace
/fix src/Services/DealService.cs        # Fix specific file
/fix "NullReferenceException"           # Fix specific error
/fix --build                            # Fix build errors
/fix --test                             # Fix test failures
/fix --lint                             # Fix lint/format errors
/fix --help                             # Show help documentation
```

## 🛡️ Safety Guard Active

> **⚠️ MANDATORY: This command follows the [Safety Guard Protocol](../SAFETY-GUARD.md)**

**Confirm per the [Safety Guard confirmation channels](../SAFETY-GUARD.md#confirmation-channel--cheapest-first):** routine edits go through Claude Code's own permission prompt (no extra confirmation block); batch or partial approvals use one `AskUserQuestion` tick-list; anything destructive or irreversible is spelled out in plain language first.

**Protected Actions (Require Confirmation):**
- Applying code fixes
- Modifying source files
- Auto-formatting code
- Updating configuration files

**Allowed without confirmation:**
- Detecting and listing errors
- Running build/test/lint commands (read-only)
- Analyzing root causes (output to chat)
- Providing fix suggestions in conversation

## Phase 0: Confidence Gate (MANDATORY)

Before any action phase: read `skills/confidence-gate/SKILL.md`, state a confidence score (1-10), then pick the execution strategy per `skills/smart-routing/SKILL.md` — 1-4 stop and list the missing data; 5-6 break into smaller validated steps; 9-10 mechanical → delegate to `scout` (haiku). Do not start Phase 1 without stating the score.

**For non-trivial root causes** (race conditions, cross-boundary bugs, anything irreversible): before proposing the fix, apply `skills/doubt-driven/SKILL.md` — spawn a fresh `deep-analyst` to try to disprove your diagnosis, so the fix targets the real cause rather than the first plausible one.

**Council escalation (`--council`):** for a high-stakes or multi-faceted decision — or a high-but-contested gate — convene a multi-lens council before acting per `skills/council/SKILL.md` (independent expert positions → neutral synthesis preserving dissent). Add `--debate` for one bounded cross-examination round.

## Workflow

### Phase 1: Error Detection

**Collect errors from multiple sources** using the resolved toolchain commands (resolution: `vloop.json > toolchain.*` → auto-detect → ask; see AGENTS.md Project Adapters):

```bash
# Build errors — run <toolchain.build>
# Examples: dotnet build · npm run build · go build ./... · python -m pytest --co -q

# Test errors — run <toolchain.test>
# Examples: dotnet test --no-build · npm test · pytest · go test ./...

# Lint/format errors — run <toolchain.lint> and/or <toolchain.format>
# Examples: dotnet format --verify-no-changes · npm run lint · ruff check . · gofmt -l .
```

Collect all errors from the build/test/lint output above before classifying.

### Phase 2: Error Classification

```markdown
## Error Report

### Summary
| Type | Count | Severity |
|------|-------|----------|
| Build Errors | 3 | 🔴 Critical |
| Test Failures | 5 | 🟡 High |
| Lint Warnings | 12 | 🟢 Low |

### Critical Errors (Must Fix)
| # | File | Line | Error | Category |
|---|------|------|-------|----------|
| 1 | DealService.cs | 45 | CS1002: ; expected | Syntax |
| 2 | DealController.cs | 78 | CS0246: Type not found | Missing Reference |
| 3 | Program.cs | 23 | CS0103: Name not in scope | DI Registration |

### Test Failures
| # | Test | Error | Type |
|---|------|-------|------|
| 1 | GetById_WhenNotFound_ReturnsNull | Assert.Null failed | Logic |
| 2 | Create_WhenValid_Returns201 | Timeout | Async |

### Lint Issues
| # | File | Line | Rule | Issue |
|---|------|------|------|-------|
| 1 | Service.cs | 10 | IDE0044 | Make field readonly |
```

### Phase 3: Root Cause Analysis

For each error, analyze:

```markdown
## Error Analysis: CS0246 - Type 'IDealClient' not found

### Error Details
- **File**: src/Services/DealService.cs
- **Line**: 12
- **Code**: `private readonly IDealClient _client;`

### Root Cause
The interface `IDealClient` is referenced but:
1. ❌ Not defined in the project
2. ❌ Not imported via using statement
3. ❌ Package containing it not installed

### Investigation Steps Taken
1. Searched for `IDealClient` in workspace → Not found
2. Checked NuGet packages → Not installed
3. Checked related projects → Defined in `Clients` namespace

### Related Files
- `src/Clients/IDealClient.cs` - Should define this interface
- `src/Clients/DealClient.cs` - Should implement this interface
```

### Phase 4: Fix Recommendations

```markdown
## Recommended Fixes

### Fix #1: CS0246 - Missing Type 'IDealClient'
**Priority**: 🔴 Critical
**Effort**: Low

**Option A: Create missing interface (Recommended)**
```csharp
// Create: src/Clients/IDealClient.cs
namespace EnquiryService.Clients;

public interface IDealClient
{
    Task<DealResponse?> GetDealAsync(string dealId, CancellationToken ct);
    Task<bool> CompleteDealAsync(string dealId, CancellationToken ct);
    Task<bool> CancelDealAsync(string dealId, CancellationToken ct);
}
```

**Option B: Add missing using statement**
```csharp
// Add to top of DealService.cs
using EnquiryService.Clients;
```

**Option C: Install missing package**
```bash
dotnet add package Keyloop.Clients.Deal
```

---

### Fix #2: Test Failure - Null Assertion
**Priority**: 🟡 High
**Effort**: Low

**Problem**: Test expects null but gets empty object
**Root Cause**: Service returns `new DealResponse()` instead of `null`

**Fix**:
```csharp
// Before (DealService.cs:67)
return new DealResponse();

// After
return null;
```

**Or update test expectation**:
```csharp
// Before (DealServiceTests.cs:45)
result.Should().BeNull();

// After
result.Should().NotBeNull();
result.Id.Should().BeEmpty();
```

---

### Fix #3: Async Timeout
**Priority**: 🟡 High
**Effort**: Medium

**Problem**: Test times out after 30s
**Root Cause**: Missing `await` on async call

**Fix**:
```csharp
// Before (DealService.cs:89)
_client.SendAsync(request);  // Fire and forget!

// After
await _client.SendAsync(request, ct);
```
```

### Phase 5: Auto-Fix (When Safe)

With `--auto-fix`, apply the **Safe to auto-fix** category below without the Phase 6 prompt; everything else still needs approval.

**Safe to auto-fix:**
- ✅ Formatting issues (`dotnet format`)
- ✅ Missing using statements
- ✅ Unused variable warnings
- ✅ Readonly field suggestions

**Require confirmation:**
- ⚠️ Logic changes
- ⚠️ Test expectation changes
- ⚠️ API contract changes

**Never auto-fix:**
- ❌ Security-related code
- ❌ Database schema changes
- ❌ External API calls

```bash
# Auto-fix safe issues — run <toolchain.format> and/or <toolchain.lint>:fix
# Examples: dotnet format · npm run lint:fix · ruff check --fix . · gofmt -w .
```

### Phase 6: Apply Fixes

**Interactive mode:**
```markdown
## Apply Fixes?

### Auto-fixable (Safe)
- [x] 12 lint warnings → `dotnet format`
- [x] 3 missing usings → Add imports

### Manual Review Required
- [ ] Fix #1: Create IDealClient interface
- [ ] Fix #2: Update null handling in DealService
- [ ] Fix #3: Add await to async call

Proceed with auto-fixes? (y/n)
```

### Phase 7: Verification

After applying fixes, re-run the resolved toolchain commands:

```bash
# Rebuild — <toolchain.build>
# Re-run tests — <toolchain.test>
# Re-check lint/format — <toolchain.lint> / <toolchain.format> --verify-no-changes (if supported)
# Examples: dotnet build · dotnet test · dotnet format --verify-no-changes
#           npm run build · npm test · npm run lint
#           go build ./... · go test ./... · gofmt -l .
```

```markdown
## Fix Results

### Before
| Type | Count |
|------|-------|
| Build Errors | 3 |
| Test Failures | 5 |
| Lint Issues | 12 |

### After
| Type | Count | Fixed |
|------|-------|-------|
| Build Errors | 0 | ✅ 3 |
| Test Failures | 1 | ⚠️ 4 |
| Lint Issues | 0 | ✅ 12 |

### Remaining Issues
| # | Issue | Reason | Action |
|---|-------|--------|--------|
| 1 | Test timeout | External API mock needed | Manual fix required |

### Next Steps
1. Mock external API in test setup
2. Re-run: `/fix --test`
```

## Common Error Patterns

### .NET Errors

| Error Code | Description | Common Fix |
|------------|-------------|------------|
| CS0246 | Type not found | Add using or install package |
| CS1002 | ; expected | Add missing semicolon |
| CS0103 | Name not in scope | Add using or fix typo |
| CS0161 | Not all paths return | Add return statement |
| CS8600 | Null assignment | Add null check or use nullable |

### Node.js Errors

| Error | Description | Common Fix |
|-------|-------------|------------|
| TS2304 | Cannot find name | Import missing module |
| TS2345 | Argument type mismatch | Fix type or cast |
| TS2531 | Object possibly null | Add null check |
| TS7006 | Implicit any | Add type annotation |

### Test Failures

| Pattern | Common Cause | Fix |
|---------|--------------|-----|
| Null assertion failed | Wrong return value | Check service logic |
| Timeout | Missing await | Add await keyword |
| Mock not called | Wrong setup | Fix mock configuration |
| Expected X got Y | Logic error | Debug step by step |

## Error Recovery

### No Errors Found

```markdown
## No Errors Detected

All checks passed:
- ✅ Build succeeded
- ✅ Tests passing
- ✅ No lint errors

### Suggestions
If you expected errors:
1. **Check specific file**
   ```
   /fix src/Services/MyService.cs
   ```

2. **Run with verbose output**
   ```bash
   dotnet build --verbosity detailed
   npm run build 2>&1
   ```

3. **Check IDE for warnings**
   Some issues only show in IDE, not command line.
```

### Unable to Build Project

```markdown
## Cannot Build Project

Build system not configured or dependencies missing.

Resolve the build command via AGENTS.md Project Adapters, then restore dependencies for your stack:
- .NET: `dotnet restore` → `dotnet build`
- Node.js: `npm install` → `npm run build`
- Python: `pip install -r requirements.txt` → `pytest --co -q`
- Go: `go mod download` → `go build ./...`

If the toolchain is not yet configured, add `toolchain.build` to `vloop.json` (see AGENTS.md Project Adapters).

Would you like me to run dependency restoration?
```

### Multiple Cascading Errors

```markdown
## Cascading Errors Detected

Found 47 errors, but many are caused by a single root issue.

### Root Cause Analysis
The following error is causing 42 other errors:
- **File**: src/Models/BaseEntity.cs
- **Error**: CS0246 - Type 'IEntity' not found

### Recommendation
Fix the root cause first:
1. Fix BaseEntity.cs (line 5)
2. Rebuild to see remaining errors
3. Run `/fix` again

**Estimated remaining errors after fix**: 5
```

### Permission or Access Errors

```markdown
## Access Error

Cannot read/write files. Possible causes:
- File is open in another process
- Insufficient permissions
- File is read-only

### Actions
1. **Close files in IDE**
2. **Check permissions**
   ```bash
   ls -la src/Services/
   ```
3. **Remove read-only**
   ```bash
   chmod +w src/Services/MyService.cs
   ```
```

### Conflicting Fixes

```markdown
## Conflicting Fixes Detected

Multiple fixes affect the same code:
- Fix #1: Add null check at line 45
- Fix #2: Change return type at line 45

### Recommendation
Apply fixes in order:
1. First: Fix #2 (return type change)
2. Then: Fix #1 (null check)

Or apply combined fix:
```csharp
// Combined fix at line 45
public async Task<DealResponse?> GetDealAsync(string id)
{
    if (string.IsNullOrEmpty(id))
        return null;  // Combined null handling
    ...
}
```
```

## Flags

| Flag | Description |
|------|-------------|
| `--build` | Focus on build errors |
| `--test` | Focus on test failures |
| `--lint` | Focus on lint/format errors |
| `--verbose` | Show detailed analysis |
| `--auto-fix` | Apply safe fixes automatically |
| `--model <tier>` | Override default model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) |

## Model Routing
| Phase | Default Model | Purpose |
|-------|--------------|---------|
| Error detection | haiku | Parse build/test output |
| Root cause analysis | sonnet | Analyze code paths |
| Auto-fix generation | sonnet | Generate fixes |

**Spawn shape** (gathering goes to a scout; simple fixes stay inline after the digest returns):

```
Agent tool call:                  # Phase 1 — error detection
  subagent_type: "scout"          # pinned haiku, gathering-only tools
  prompt: |
    Run the project's build/test/lint commands for <target> (resolve per AGENTS.md Project Adapters). Return ONLY the error list
    (file, line, error code, message) — no full logs.

Agent tool call:                  # Root cause — only when multi-file / sonnet attempt failed
  subagent_type: "deep-analyst"   # pinned opus
  prompt: <error digest + what was tried + where it failed + what's needed>
```

## Integration

- Errors come from build/test/lint command output (resolved via toolchain adapter: `dotnet build` · `npm run lint` · `go build` · `ruff check` · etc.)
- Uses **`mcp__sonarqube__issues`** for security issues (`--security` flag) when the SonarQube MCP is available; otherwise skip with a note
- Outputs guide for **developer** agent to implement fixes
- Can be run before **verify** to ensure clean state
