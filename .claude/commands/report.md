---
description: Generate metrics and reports for code quality, coverage, and workflow
argument-hint: [--coverage | --quality | --summary | --all | --cost | --flow] [--model <cheap|mid|top>] [--help]
allowed-tools: Bash(git:*), Bash(dotnet:*), Bash(npm:*), Bash(node:*)
---

# Report

Generate comprehensive reports on code quality, test coverage, and development metrics.

## Usage

```bash
/report                    # Summary report
/report --coverage         # Test coverage report
/report --quality          # Code quality metrics
/report --summary          # Brief summary
/report --all              # Full comprehensive report
/report --output html      # Output as HTML
/report --output json      # Output as JSON
/report --help             # Show help documentation
```

Add `--sync-state` to persist collected metrics into `.github/copilot/workflow-state/<ticket>.json` (under `checks` and `artifacts.reports`) so `/status` and reviewers can reuse them without rerunning `/report`.

## Report Types

### 1. Summary Report (Default)

Quick overview of project health.

### 2. Coverage Report (`--coverage`)

Detailed test coverage analysis.

### 3. Quality Report (`--quality`)

Code quality metrics and technical debt.

### 4. Full Report (`--all`)

All reports combined.

## Workflow

### Phase 1: Collect Metrics

#### 1.1 Test Coverage

**.NET Projects:**
```bash
# Run tests with coverage
dotnet test --collect:"XPlat Code Coverage" --results-directory ./TestResults

# Generate report
reportgenerator -reports:./TestResults/**/coverage.cobertura.xml \
  -targetdir:./coverage \
  -reporttypes:Html
```

**Node.js Projects:**
```bash
# Run tests with coverage
npm test -- --coverage --coverageReporters=json-summary

# Read summary
cat coverage/coverage-summary.json
```

#### 1.2 Code Quality

```bash
# .NET analyzers
dotnet build /p:EnforceCodeStyleInBuild=true 2>&1 | grep -E "warning|error"

# Count lines of code
find src -name "*.cs" | xargs wc -l
find src -name "*.ts" | xargs wc -l

# Complexity (if tools available)
# dotnet tool run jb inspectcode
```

#### 1.3 Git Metrics

```bash
# Commits this week
git log --since="1 week ago" --oneline | wc -l

# Files changed
git diff --stat origin/main...HEAD

# Contributors
git shortlog -sn --since="1 month ago"
```

### Phase 2: Analyze Data

#### 2.1 Coverage Analysis
- Line coverage percentage
- Branch coverage percentage
- Uncovered files/methods
- Coverage trends (if history available)

#### 2.2 Quality Analysis
- Warning count by category
- Technical debt indicators
- Code duplication
- Complexity metrics

#### 2.3 Velocity Analysis
- Commits per day/week
- Files changed
- Lines added/removed

## Report Output Format

### Summary Report

```markdown
## Project Report

### Quick Stats
| Metric | Value | Trend |
|--------|-------|-------|
| Test Coverage | 78% | +2% |
| Build Status | Pass | - |
| Open Issues | 3 | -1 |
| Code Warnings | 12 | +2 |

### Health Score
```
[################----] 80/100
```

### Highlights
- Coverage improved by 2% this week
- 3 new tests added
- 1 security vulnerability fixed

### Concerns
- Coverage below 80% threshold
- 2 high-priority warnings

### Recommendations
1. Add tests for `DealService` (currently 65%)
2. Address IDE0044 warnings
3. Update deprecated dependencies
```

### Coverage Report (`--coverage`)

```markdown
## Test Coverage Report

### Summary
| Metric | Value | Target | Status |
|--------|-------|--------|--------|
| Line Coverage | 78.5% | 80% | Below |
| Branch Coverage | 72.3% | 75% | Below |
| Method Coverage | 85.2% | 85% | Met |

### Coverage by Project
| Project | Lines | Branches | Methods |
|---------|-------|----------|---------|
| Core | 82% | 78% | 90% |
| API | 75% | 68% | 80% |
| Infrastructure | 71% | 65% | 82% |

### Lowest Coverage Files
| File | Coverage | Uncovered Lines |
|------|----------|-----------------|
| DealService.cs | 45% | 23-45, 67-89 |
| AuthHandler.cs | 52% | 15-30 |
| CacheService.cs | 58% | 40-55, 78-92 |

### Uncovered Methods
| Class | Method | Reason |
|-------|--------|--------|
| DealService | HandleError | Error path |
| AuthHandler | RefreshToken | Complex flow |

### Recommendations
1. Add unit tests for `DealService.HandleError`
2. Add integration tests for `AuthHandler.RefreshToken`
3. Consider mocking external calls in `CacheService`

### Coverage Trend
```
Last 5 runs:
76% -> 77% -> 75% -> 78% -> 78.5%
```
```

### Quality Report (`--quality`)

```markdown
## Code Quality Report

### Summary
| Category | Count | Severity |
|----------|-------|----------|
| Errors | 0 | - |
| Warnings | 12 | Medium |
| Suggestions | 25 | Low |

### Warnings by Category
| Category | Count | Examples |
|----------|-------|----------|
| IDE0044 | 5 | Make field readonly |
| CA1062 | 3 | Validate arguments |
| CS8600 | 4 | Possible null assignment |

### Technical Debt
| Metric | Value | Rating |
|--------|-------|--------|
| Code Duplication | 2.3% | Good |
| Cyclomatic Complexity | 12 avg | Acceptable |
| Lines per Method | 18 avg | Good |

### Complexity Hotspots
| File | Method | Complexity | Action |
|------|--------|------------|--------|
| DealService.cs | ProcessDeal | 25 | Refactor |
| Mapper.cs | MapToResponse | 18 | Review |

### Dependencies
| Status | Count |
|--------|-------|
| Up to date | 15 |
| Minor update | 8 |
| Major update | 3 |
| Vulnerable | 0 |

### Recommendations
1. Address CA1062 warnings (null checks)
2. Refactor `ProcessDeal` method
3. Update major dependencies
```

### Full Report (`--all`)

Combines all reports above plus:

```markdown
## Development Velocity

### This Week
| Metric | Value |
|--------|-------|
| Commits | 23 |
| PRs Merged | 4 |
| Lines Added | +1,245 |
| Lines Removed | -456 |
| Files Changed | 34 |

### Contributors
| Developer | Commits | Lines |
|-----------|---------|-------|
| developer1 | 12 | +800 |
| developer2 | 8 | +345 |
| claude-ai | 3 | +100 |

### Tickets Completed
| Ticket | Type | Points |
|--------|------|--------|
| PROJ-42 | Feature | 5 |
| DEVOPS-412 | Bug | 2 |
| ABC-12 | Chore | 1 |

## CI/CD Status

### Recent Builds
| Build | Status | Duration | Date |
|-------|--------|----------|------|
| #245 | Pass | 3m 42s | Today |
| #244 | Pass | 3m 38s | Yesterday |
| #243 | Fail | 2m 15s | 2 days ago |

### Deployment Status
| Environment | Version | Status |
|-------------|---------|--------|
| Development | 1.2.3 | Deployed |
| Staging | 1.2.2 | Deployed |
| Production | 1.2.1 | Deployed |
```

## Output Formats

### HTML (`--output html`)
Generates `report.html` with styled tables and charts.

### JSON (`--output json`)
```json
{
  "generated": "2024-01-15T10:30:00Z",
  "coverage": {
    "line": 78.5,
    "branch": 72.3,
    "method": 85.2
  },
  "quality": {
    "errors": 0,
    "warnings": 12,
    "suggestions": 25
  },
  "velocity": {
    "commits": 23,
    "linesAdded": 1245,
    "linesRemoved": 456
  }
}
```

## Cost Report (`--cost`)

Reads `.claude/usage-log.jsonl` (JSONL, one line per subagent spawn, written automatically by `hooks/usage-logger.js` via PostToolUse). Entry shape: `{ts, event:"subagent_spawn", agent, model, modelSource, description, tokens|null, session}`. `modelSource` says how the `model` was determined: `response` (true runtime receipt from the API), `param` (explicit `model:` on the spawn), `pinned` (resolved from the agent's frontmatter), or `inherit` (unknown — inherited the parent). Only `response` is proof the model actually ran; for the authoritative per-model breakdown regardless of source, run `node scripts/cost-audit.mjs` (reads the session transcripts — the model the API actually billed — and prints a weighted-cost breakdown + verdict). See [COST-TRACKING.md](../docs/COST-TRACKING.md#verifying-the-actual-model).

**Aggregate and render with this one-liner:**
```bash
node -e "
const fs = require('fs');
const lines = fs.readFileSync('.claude/usage-log.jsonl','utf8').trim().split('\n').filter(Boolean);
const entries = lines.map(l => JSON.parse(l));
const weights = {haiku:1, sonnet:5, opus:15};
const byModel = {};
entries.forEach(e => {
  const m = e.model || 'unknown';
  if (!byModel[m]) byModel[m] = {spawns:0, tokens:0, unknownTokens:0, agents:{}};
  byModel[m].spawns++;
  if (e.tokens != null) byModel[m].tokens += e.tokens;
  else byModel[m].unknownTokens++;
  const a = e.agent || 'unset';
  byModel[m].agents[a] = (byModel[m].agents[a] || 0) + 1;
});
console.log('Model | Spawns | Tokens (known) | Est. cost units | Top agents');
console.log('------|--------|----------------|-----------------|------------');
Object.entries(byModel).forEach(([m, d]) => {
  const pct = d.spawns ? Math.round(d.unknownTokens/d.spawns*100) : 0;
  const cost = d.tokens * (weights[m] || 1);
  const top = Object.entries(d.agents).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,v])=>k+':'+v).join(', ');
  console.log(m + ' | ' + d.spawns + ' | ' + d.tokens + ' (' + pct + '% unknown) | ' + cost + ' | ' + top);
});
"
```

Apply relative cost weights: haiku=1x, sonnet=5x, opus=15x to produce "Est. cost units" (dimensionless relative to haiku).

**Retention pruning** — respect `costTracking.logRetentionDays` from `vloop.json`. Entries older than the retention window may be pruned with:
```bash
node -e "
const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync('vloop.json','utf8'));
const days = cfg.costTracking?.logRetentionDays ?? 90;
const cutoff = Date.now() - days * 86400000;
const lines = fs.readFileSync('.claude/usage-log.jsonl','utf8').trim().split('\n').filter(Boolean);
const kept = lines.filter(l => { try { return new Date(JSON.parse(l).ts).getTime() >= cutoff; } catch { return true; } });
fs.writeFileSync('.claude/usage-log.jsonl', kept.join('\n') + (kept.length ? '\n' : ''));
console.log('Pruned ' + (lines.length - kept.length) + ' entries older than ' + days + ' days.');
"
```

If `.claude/usage-log.jsonl` is missing, report: **"telemetry hook not registered — run `install.sh --update` and restart Claude Code"**.

## Flow Report (`--flow`)

Reads delivery-flow metrics from `.github/copilot/workflow-state/*.json`. For each ticket file, compute:
- **Elapsed**: `lastUpdatedAt` (when `phase === "done"`) minus `createdAt`
- **Phase reached**: the `phase` field at last update
- **Human touchpoints**: count of `humanTouchpoints` entries if recorded

These map to the maturity metrics **"issue-to-merge time"** (elapsed for done tickets) and **"human touchpoints per workflow** (automation vs. human intervention ratio).

**Aggregate with this one-liner:**
```bash
node -e "
const fs = require('fs'), path = require('path');
const dir = '.github/copilot/workflow-state';
if (!fs.existsSync(dir)) { console.log('No workflow-state directory found.'); process.exit(0); }
const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
const rows = [];
files.forEach(f => {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const elapsed = (d.phase === 'done' && d.createdAt && d.lastUpdatedAt)
      ? Math.round((new Date(d.lastUpdatedAt) - new Date(d.createdAt)) / 60000) + 'm'
      : 'in-progress';
    const touches = Array.isArray(d.humanTouchpoints) ? d.humanTouchpoints.length : 'n/a';
    rows.push({ ticket: d.ticket || f.replace('.json',''), phase: d.phase || '?', elapsed, touches });
  } catch {}
});
console.log('Ticket | Phase | Elapsed | Human touchpoints');
console.log('-------|-------|---------|------------------');
rows.forEach(r => console.log(r.ticket + ' | ' + r.phase + ' | ' + r.elapsed + ' | ' + r.touches));
const done = rows.filter(r => r.elapsed !== 'in-progress').map(r => parseInt(r.elapsed));
if (done.length) {
  done.sort((a,b) => a-b);
  const median = done[Math.floor(done.length/2)];
  console.log('\nMedian elapsed (done tickets): ' + median + 'm');
}
"
```

## Flags

| Flag | Description |
|------|-------------|
| `--coverage` | Generate test coverage report |
| `--quality` | Generate code quality metrics |
| `--summary` | Brief summary report |
| `--all` | Full comprehensive report |
| `--cost` | Cost report from `.claude/usage-log.jsonl` (telemetry hook) |
| `--flow` | Delivery-flow metrics from workflow-state JSON files |
| `--output html` | Output as HTML file |
| `--output json` | Output as JSON |
| `--sync-state` | Persist metrics into workflow-state JSON |
| `--model <tier>` | Override default model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) |

## Model Routing
| Phase | Default Model | Purpose |
|-------|--------------|---------|
| Data gathering | haiku | Collect metrics |
| Cost/flow aggregation | haiku | Parse logs, compute aggregates |
| Report generation | sonnet | Compile and format report |

## Integration

- Uses test results from **test** command
- Reads quality data from build output
- Tracks progress across workflow
- Can be scheduled for regular reporting
