---
description: Unified monitoring dashboard — service health (New Relic), PR tracking (GitHub), code quality (SonarQube) in one view
argument-hint: [--me] [--team] [--period <1h|6h|24h|7d>] [--services] [--prs] [--quality] [--alerts-only] [--verbose] [--model <cheap|mid|top>] [--help]
allowed-tools: Bash(gh:*), Bash(git:*)
---

# /monitor — Unified Monitoring Dashboard

Aggregate service health, PR status, and code quality metrics into a single dashboard. Data is gathered in parallel from New Relic (MCP), GitHub (`gh` CLI), and SonarQube (MCP), then synthesized into an actionable summary with risk scores and recommended actions.

**Read-only command** — no files are created or modified.

## Usage

```
/monitor                              # Full dashboard (all sources, last 24h)
/monitor --me                         # Personal view (my PRs, my assigned issues)
/monitor --period 1h                  # Last hour only
/monitor --services                   # Service health only
/monitor --prs                        # PR tracking only
/monitor --quality                    # Code quality only
/monitor --alerts-only                # Active alerts/incidents only
/monitor --verbose                    # Detailed metrics, deployment impact
```

Invoke with `/monitor`.

## Flags

| Flag | Description | Default |
|------|-------------|---------|
| `--help` | Display this help documentation | — |
| `--me` | Personal view only (my PRs, my assigned SonarQube issues) | Both |
| `--team` | Team-wide view only | Both |
| `--period <period>` | Time window: `1h`, `6h`, `24h`, `7d` | `24h` |
| `--services` | Show only Service Health section (New Relic) | All |
| `--prs` | Show only PR Tracking section (GitHub) | All |
| `--quality` | Show only Code Quality section (SonarQube) | All |
| `--alerts-only` | Show only active alerts/incidents — implies `--services` | Off |
| `--verbose` | Show deployment impact, transaction analysis, full error stacks | Off |
| `--sequential` | Disable parallel agent execution | Off |
| `--model <tier>` | Override default model for all phases (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) | — |
| `--offline` | Skip all MCP calls (only GitHub CLI data) | Off |

Focus modes (`--services`, `--prs`, `--quality`) are combinable. If none specified, all three sections are shown.

## Model Routing

| Phase | Default Model | Purpose |
|-------|--------------|---------|
| Phase 1: Gather Services | haiku | New Relic MCP data fetching |
| Phase 2: Gather PRs | haiku | GitHub CLI data fetching |
| Phase 3: Gather Quality | haiku | SonarQube MCP data fetching |
| Phase 4: Analyze | sonnet | Cross-correlation, risk scoring, recommendations |

**Priority chain**: `--model` flag > `vloop.json commandOverrides.monitor.phases.<phase>` > `vloop.json commandOverrides.monitor.default` > `vloop.json modelRouting.defaultModel` > command default > `sonnet`

## Configuration

```json
{
  "monitor": {
    "newrelic": {
      "accountId": "1234567",
      "services": [
        { "name": "enquiry-api", "entityGuid": "MTIzNDU2N3xBUE18..." },
        { "name": "autotrader-uk-api" }
      ]
    },
    "sonarqube": {
      "projectKeys": ["enquiry-api", "autotrader-uk-api"]
    },
    "github": {
      "repos": ["keyloop-platform/enquiry-api", "keyloop-platform/autotrader-uk-api"],
      "stalePrDays": 7
    }
  }
}
```

**Auto-detect mode** (no config): Uses current repo name for entity search, current repo for PRs, repo name as SonarQube project key.

## Safety Guard

> **MANDATORY: READ-ONLY. Follows [Safety Guard Protocol](../SAFETY-GUARD.md)**
> No files are created, modified, or deleted. All tool calls are read-only (MCP metrics, `gh pr list`, `gh pr checks`).

---

## Workflow

### Phase 0: Parse Arguments and Load Configuration

Read `vloop.json` from workspace root:
- Extract `monitor` config (newrelic, sonarqube, github settings)
- Extract `modelRouting.commandOverrides.monitor` for phase model assignments
- Parse CLI flags: `--me`, `--team`, `--period`, `--services`, `--prs`, `--quality`, `--alerts-only`, `--verbose`, `--model`
- Determine active sections: `--alerts-only` → services only; focus flags → specified sections only; none → all three
- Convert `--period` to epoch timestamps using `mcp__newrelic__convert_time_period_to_epoch_ms` if New Relic is needed

By default, spawn Phases 1–3 simultaneously. If `--sequential`, run them one by one.

---

### Phase 1: Gather Service Health (New Relic)

> **Condition**: Skipped if `--prs` or `--quality` is the only focus, or `--offline`, or New Relic MCP unavailable

```
Agent tool call:
  subagent_type: "scout"   # pinned haiku, gathering-only tools
  prompt: |
    Fetch service health data from New Relic for the monitoring dashboard.

    Configuration: <inject monitor.newrelic from vloop.json>
    Period: <inject --period value as epoch timestamps>
    Flags: --me=<value> --team=<value> --alerts-only=<value> --verbose=<value>

    Steps:

    1. If no accountId configured, discover it:
       mcp__newrelic__list_available_new_relic_accounts
       Use the first account returned.

    2. Convert period to epoch timestamps (if not already done):
       mcp__newrelic__convert_time_period_to_epoch_ms { text_input: "last <period>" }

    3. For each service in monitor.newrelic.services:
       a. Resolve entity GUID:
          - If entityGuid is provided, use it directly
          - If only name, search: mcp__newrelic__get_entity { name_pattern: "<name>", domains: ["APM"], types: ["APPLICATION"] }
       b. Fetch golden metrics:
          mcp__newrelic__analyze_golden_metrics { entity_guid: "<guid>", start_time_ms: <start>, end_time_ms: <end> }
          Extract: throughput, response_time, error_rate
       c. Fetch error groups:
          mcp__newrelic__list_entity_error_groups { entity_guid: "<guid>", start_time_ms: <start>, end_time_ms: <end> }

    4. Fetch recent alert issues for the account:
       mcp__newrelic__list_recent_issues { account_id: <accountId> }
       Filter to entities in our service list.

    5. If --verbose, for each service also fetch:
       mcp__newrelic__analyze_deployment_impact { entity_guid: "<guid>", deployment_timestamp_ms: <latest_deploy_ts>, account_id: <accountId> }
       mcp__newrelic__analyze_transactions { entity_guid: "<guid>", start_time_ms: <start>, end_time_ms: <end>, error_transaction_limit: 5 }

    6. If --alerts-only, filter out services with no active alerts.

    Return structured JSON:
    {
      "services": [
        {
          "name": "string",
          "entityGuid": "string",
          "status": "healthy|warning|critical",
          "metrics": { "throughput": "string", "responseTime": "string", "errorRate": "string" },
          "activeAlerts": [{ "title": "string", "priority": "string", "openedAt": "string" }],
          "errorGroups": [{ "message": "string", "count": number, "lastSeen": "string" }],
          "recentDeployments": [{ "version": "string", "timestamp": "string", "impact": "string" }]
        }
      ],
      "alertSummary": { "total": number, "critical": number, "warning": number, "info": number }
    }
```

**Auto-detect**: If no `monitor.newrelic.services`, get repo name from `git remote get-url origin` and search: `mcp__newrelic__get_entity { name_pattern: "<repo-name>" }`.

---

### Phase 2: Gather PR Status (GitHub CLI)

> **Condition**: Skipped if `--services` or `--quality` is the only focus mode

```
Agent tool call:
  subagent_type: "scout"   # pinned haiku, gathering-only tools
  prompt: |
    Fetch PR tracking data from GitHub for the monitoring dashboard.

    Configuration: <inject monitor.github from vloop.json, or "auto-detect" for current repo>
    Flags: --me=<value> --team=<value> --verbose=<value>
    Stale threshold: <stalePrDays from config, default 7>

    Steps:

    1. Determine repos to scan:
       - If monitor.github.repos configured: use those
       - Otherwise: extract from `git remote get-url origin`

    2. For each repo:
       a. List open PRs:
          gh pr list --repo <owner/repo> --state open --json number,title,author,createdAt,updatedAt,labels,reviewDecision,headRefName,isDraft,url

       b. If --me flag: filter to PRs where author.login matches current user:
          gh pr list --repo <owner/repo> --state open --author @me --json number,title,createdAt,updatedAt,reviewDecision,headRefName,isDraft,url

       c. For each PR, check CI status:
          gh pr checks <number> --repo <owner/repo> --json name,state,conclusion

       d. Classify each PR:
          - status: "draft" (if isDraft), "approved" (reviewDecision=APPROVED),
                    "changes-requested" (reviewDecision=CHANGES_REQUESTED),
                    "review-needed" (reviewDecision=REVIEW_REQUIRED or empty)
          - ciStatus: "passing" (all checks succeeded), "failing" (any failed),
                      "pending" (any in progress), "none" (no checks)
          - isStale: true if daysSinceUpdate > stalePrDays

       e. Calculate daysSinceUpdate from updatedAt to now.

       f. If --verbose: gh pr view <number> --repo <owner/repo> --json body,comments,reviews

    Return structured JSON:
    {
      "prs": [
        {
          "repo": "string", "number": number, "title": "string", "author": "string",
          "url": "string", "createdAt": "string", "updatedAt": "string",
          "status": "draft|review-needed|approved|changes-requested",
          "ciStatus": "passing|failing|pending|none",
          "isStale": boolean, "daysSinceUpdate": number
        }
      ],
      "summary": {
        "total": number, "drafts": number, "needingReview": number,
        "approved": number, "changesRequested": number, "stale": number, "failingCI": number
      }
    }
```

---

### Phase 3: Gather Code Quality (SonarQube)

> **Condition**: Skipped if `--services` or `--prs` is the only focus, or `--offline`, or SonarQube MCP unavailable

```
Agent tool call:
  subagent_type: "scout"   # pinned haiku, gathering-only tools
  prompt: |
    Fetch code quality data from SonarQube for the monitoring dashboard.

    Configuration: <inject monitor.sonarqube from vloop.json>
    Period: <inject --period value>
    Flags: --me=<value> --team=<value>

    Steps:

    1. Determine project keys:
       - If monitor.sonarqube.projectKeys configured: use those
       - Otherwise: extract repo name from `git remote get-url origin`

    2. For each project key:
       a. Fetch issue counts by severity (faceted):
          mcp__sonarqube__issues {
            component_keys: "<projectKey>",
            statuses: "OPEN,CONFIRMED,REOPENED",
            facets: "severities,types",
            page_size: 1
          }
          Extract facet counts for BLOCKER, CRITICAL, MAJOR, MINOR, INFO.

       b. Fetch security hotspots:
          mcp__sonarqube__issues {
            component_keys: "<projectKey>",
            types: "SECURITY_HOTSPOT",
            statuses: "OPEN,CONFIRMED,REOPENED",
            page_size: 1
          }

       c. Fetch blocker + critical details (top 10):
          mcp__sonarqube__issues {
            component_keys: "<projectKey>",
            severities: "BLOCKER,CRITICAL",
            statuses: "OPEN,CONFIRMED,REOPENED",
            page_size: 10
          }

       d. If --period specified, fetch new issues in period:
          mcp__sonarqube__issues {
            component_keys: "<projectKey>",
            statuses: "OPEN,CONFIRMED,REOPENED",
            created_in_last: "<period>"
          }

       e. If --me flag, fetch issues assigned to current user:
          mcp__sonarqube__issues {
            component_keys: "<projectKey>",
            assignees: "<current-user-login>",
            statuses: "OPEN,CONFIRMED,REOPENED"
          }

    Return structured JSON:
    {
      "projects": [
        {
          "projectKey": "string",
          "issues": { "blocker": number, "critical": number, "major": number, "minor": number, "info": number, "total": number },
          "securityHotspots": number,
          "newIssuesInPeriod": number,
          "topBlockers": [{ "rule": "string", "message": "string", "component": "string", "severity": "string" }]
        }
      ],
      "qualitySummary": { "totalBlockers": number, "totalCritical": number, "totalHotspots": number, "overallHealth": "good|warning|critical" }
    }
```

---

### Phase 4: Analyze and Synthesize

> **Runs as**: sonnet subagent (sequential — after Phases 1–3 complete). Always runs.

```
Agent tool call:
  model: "sonnet"
  subagent_type: "general-purpose"
  prompt: |
    Synthesize monitoring data from three sources into a unified dashboard.

    ## Input Data
    Phase 1 (Service Health): <inject results or "SKIPPED: reason">
    Phase 2 (PR Tracking): <inject results or "SKIPPED: reason">
    Phase 3 (Code Quality): <inject results or "SKIPPED: reason">
    Period: <--period value>

    ## Instructions

    1. **Cross-correlate findings:**
       - Services with high error rates + corresponding SonarQube blockers?
       - Recently deployed services correlating with new alerts?
       - PRs with failing CI matching SonarQube issue patterns?
       - Stale PRs blocking services with active incidents?

    2. **Calculate risk scores** (0-10 scale):
       - Service risk: error rate + active alerts + error group growth
       - Code risk: blocker/critical count + security hotspot count
       - PR risk: stale PR count + failing CI ratio + unreviewed PR count
       - Overall risk: weighted average

    3. **Generate action items** (prioritized, most urgent first):
       - [Critical] items: active incidents, blocker issues, security hotspots
       - [Warning] items: degraded metrics, stale PRs, failing CI
       - [Action] items: review needed, quality improvements

    4. **Format the dashboard** using these exact sections:
       ## Monitoring Dashboard
       **Period**: Last <period> | **Generated**: <timestamp>
       ### Overview (summary table)
       ### Service Health (if available)
       ### PR Tracking (if available)
       ### Code Quality (if available)
       ### Recommended Actions (prioritized list)
       ### Model Usage (phase/model/purpose table)

    5. For skipped sections, show:
       > **Note**: <Source> data unavailable — <reason>. See Error Recovery section.

    6. If --alerts-only, show only: active alert/incident table, affected service golden metrics, recommended immediate actions.
```

---

## Error Recovery

**New Relic MCP not connected** — Service Health section skipped. Configure MCP server in `~/.claude/mcp.json` and add `monitor.newrelic.accountId` + `monitor.newrelic.services[]` to `vloop.json`.

**SonarQube MCP not connected** — Code Quality section skipped. Configure MCP server in `~/.claude/mcp.json` and add `monitor.sonarqube.projectKeys[]` to `vloop.json`.

**GitHub CLI not authenticated** — PR Tracking section skipped. Run `gh auth login`, verify with `gh auth status`.

**No data sources available** — Check `~/.claude/mcp.json`, run `gh auth status`, configure at least one source in `vloop.json`.

**Partial data** (1–2 of 3 sources succeed): render available sections and show notice for unavailable ones:
> **Note**: SonarQube data unavailable — MCP not configured. Run /monitor --help for setup.

---

## Sample Output

```markdown
## Monitoring Dashboard
**Period**: Last 24 hours | **Generated**: 2026-03-03 14:30 UTC

### Overview
| Metric | Status |
|--------|--------|
| Services | 2 healthy, 1 warning |
| Open PRs | 5 (2 stale, 1 failing CI) |
| Code Quality | 3 blockers, 7 critical |
| Active Alerts | 1 warning |
| Overall Risk | 6/10 (Medium) |

### Recommended Actions
1. **[Critical]** Fix 3 blocker SonarQube issues
2. **[Warning]** Investigate autotrader-uk-api error rate 2.3%
3. **[Action]** Review 2 stale PRs (>7 days without update)
```

---

## Integration with Other Commands

- `/fix --build` — after `/monitor --alerts-only` reveals incidents
- `/review <number>` — for PRs flagged by `/monitor --prs --me`
- `/monitor --services --period 1h --verbose` — post-deployment health check
- `/optimize` — if code quality issues detected
