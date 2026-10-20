---
description: Generate a test plan and QA checklist (or full test-case matrix) from /plan output, then push to Jira QA Notes on confirmation
argument-hint: <ticket-id> [--qa-checklist|--full-report] [--comment] [--replace] [--dry-run] [--model <cheap|mid|top>] [--help]
allowed-tools: Read, Write, Bash(node:*), Bash(git:*), Bash(twg:*)
disable-model-invocation: true
---

# 🧾 Test Cases

**Must be run after `/plan <ticket-id>`.** Reads the planning context `/plan` produced, generates a test plan (`templates/test-plan-template.md`), then either projects a QA checklist from the plan's Integration Tests section (`templates/qa-checklist-template.md`, default / `--qa-checklist`) or expands every row into a detailed test-case matrix (`templates/test-case-template.md`, `--full-report`), and — on confirmation — pushes the result into the ticket's **QA Notes** in Jira. See `templates/qa-checklist-template.md` for the checklist format.

Distinct from `/test`: `/test` writes executable test code from source files; `/test-cases` writes QA documentation from planning artifacts.

## Pipeline

```
planning/<ticket-id>/              (prerequisite — produced by /plan)
        │  (Phase 1: read + digest)
        ▼
tests/checklists/<ticket-id>/test-plan.md    ← templates/test-plan-template.md   (Phase 2)
        ├──▶ --qa-checklist (default)  → tests/checklists/<ticket-id>/qa-checklist.md  ← templates/qa-checklist-template.md
        └──▶ --full-report             → tests/checklists/<ticket-id>/test-cases.md
        │  (Phase 4: confirm, Phase 5: push)
        ▼
Jira QA Notes                      — optional, on confirmation
```

## Usage

```bash
/test-cases PMS-1234 --qa-checklist  # (default) generate test-plan.md + qa-checklist.md, ask to push
/test-cases PMS-1234 --full-report   # generate the full test-case matrix instead
```

## Flags

| Flag | Description |
|------|-------------|
| `--help` | Display this help |
| `--qa-checklist` | QA checklist from Integration Tests in test plan — warns on AC coverage gaps (**default**) |
| `--full-report` | Full test-case matrix — expands every test-plan row into a detailed case |
| `--comment` | Push as a Jira comment instead of the `tracker.fields.qaNotes` custom field |
| `--replace` | Overwrite existing QA Notes instead of appending (default: append) |
| `--dry-run` | Generate and preview locally; skip the push prompt entirely |
| `--model <tier>` | Override default model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) |

If both `--qa-checklist` and `--full-report` are passed, `--full-report` wins and a warning is printed.

## Setup: Tracker Configuration

### Option A: vloop.json (recommended)

```json
{
  "tracker": {
    "type": "jira",
    "fields": { "qaNotes": "customfield_10111" }
  }
}
```

### Option B: Custom push command

```json
{
  "tracker": {
    "commands": {
      "pushQaNotes": "my-tracker-cli push-qa-notes ${id} --file ${file}"
    }
  }
}
```

### Jira credentials — TWG CLI (primary), MCP OAuth (fallback)

The built-in Jira path tries the **Atlassian TWG CLI** (`twg`) first, then falls back to the **Atlassian MCP server** automatically. Neither uses API tokens; both use browser OAuth. Install TWG CLI: [developer.atlassian.com/cloud/twg-cli](https://developer.atlassian.com/cloud/twg-cli/getting-started/installation/), verify with `twg doctor`.

MCP server setup (one-time):
```json
// ~/.claude/mcp.json
{ "servers": { "atlassian": { "url": "https://mcp.atlassian.com/v1/sse", "type": "http" } } }
// ~/.claude/settings.local.json
{ "enabledMcpjsonServers": ["atlassian"] }
```

Finding the QA Notes field id: Jira Admin → Issues → Custom fields, hover the field, the id is in the URL.

## Safety Guard

> **MANDATORY: Follows [Safety Guard Protocol](../SAFETY-GUARD.md)**

- Writing local files (test-plan.md, qa-checklist.md, test-cases.md) needs no special confirmation beyond the native Write prompt.
- **Pushing to Jira is EXECUTE + visible to others** — never skip, batch, or default to yes. Always prompt in Phase 4. `--dry-run` is the only flag that skips the prompt.

## Workflow

### Phase 0: Prerequisite Gate

Check for `planning/<ticket-id>/`. If missing, output:

```
planning/<ticket-id>/ not found. Run /plan <ticket-id> first.
```

Stop here.

### Phase 1: Read Planning Context

```
Agent tool call:
  model: "haiku"
  subagent_type: "scout"
  prompt: |
    Read these files under planning/<ticket-id>/ if present:
    - analysis.md, requirements.md, technical-design.md, contracts/*.md

    Return a compact digest:
    - ticket_type, title, feature_summary
    - functional_requirements: [{id, text}]
    - acceptance_criteria: [{id, fr_ref, given, when, then}]
    - contracts_summary: [{endpoint, method, status_codes, validation_rules}]
    - out_of_scope: [items from analysis.md]

    Note missing files as "not found" and continue.
```

### Phase 2: Generate Test Plan

```
Agent tool call:
  model: "sonnet"
  subagent_type: "general-purpose"
  prompt: |
    You are a QA lead. Using ONLY the Phase 1 digest for <TICKET-ID>, fill
    templates/test-plan-template.md — do not invent requirements the digest
    doesn't support.

    - Overview: feature name/type/priority; estimated test count from AC/contract entries.
    - Scope: In Scope = acceptance_criteria covered; Out of Scope = digest's out_of_scope.
    - Test Environment: prerequisites implied by requirements.
    - Unit/Integration/Edge Cases/Error Scenarios tables: one row per AC and per contract
      status code/validation rule. Do not pad with generic rows.
    - Acceptance Criteria Mapping: every AC-### mapped to at least one planned row.
    - Mocking Strategy / Coverage Targets: only fill what technical-design.md or contracts name.
    - E2E Test Scripts / Commands: leave template placeholders — those are /test's job.

    Return the fully rendered test-plan.md content.
```

Write to `tests/checklists/<ticket-id>/test-plan.md`.

### Phase 3a: Expand Into Test Cases (`--full-report` only)

Skip this phase for `--qa-checklist` (the default) — go straight to Phase 3b.

```
Agent tool call:
  model: "sonnet"
  subagent_type: "general-purpose"
  prompt: |
    You are a QA analyst. Using tests/checklists/<ticket-id>/test-plan.md, expand every row in the
    Unit/Integration/Edge Cases/Error Scenarios tables — plus every AC Mapping entry —
    into a full test case. No scenarios beyond what's in the plan.

    For each: Priority (High for AC/contract-backed, Medium/Low for supplementary),
    Category (Unit/Integration/E2E/Regression matching the plan section),
    Type (Automated if a test function is named, Manual otherwise).

    Return: test_cases: [{
      id (TC-001...), title, type, category, priority,
      objective, pre_conditions, steps: [{action, expected_result}],
      test_data: [{field, value}], post_conditions, ac_refs: [AC-###]
    }]
    Also return: ac_mapping: [{ac_id, tc_ids}]
```

### Phase 3: Render Full Report (`--full-report`)

Fill `templates/test-case-template.md`:

- `{{TICKET_ID}}` / title ← digest `title`/`feature_summary`.
- Author / dates ← `git config user.name` / today's date.
- One `### TC-NNN` block per case in the template's shape.
- Summary table: all **Not Run**. Defects Found: empty.
- Add **Acceptance Criteria Mapping** subsection using `ac_mapping` output.
- Footer: `*Generated by VLoop Plugin — /test-cases {{TICKET_ID}}*`

Write to `tests/checklists/<ticket-id>/test-cases.md`.

### Phase 3b: Render QA Checklist (default / `--qa-checklist`)

Runs directly after Phase 2 — no expansion agent.

**Step 1 — AC coverage check (warn, don't block):**

Read `## Acceptance Criteria Mapping` and `### Integration Tests` from `test-plan.md`. For every AC row, verify at least one Integration Tests row references it. Warn for any gap:

```
⚠️ AC coverage gap — no integration test found for:
  AC2: <description>
Use --full-report to capture these via the full test-case matrix.
```

**Step 2 — Group Integration Tests rows into checklist sections:**

1. **Acceptance Criteria section (always first):** every `### Integration Tests` row that appears in `## Acceptance Criteria Mapping`, ordered by AC number. Its section title is always `Critical — Acceptance Criteria` — the `Critical` label is fixed regardless of that row's own Priority column, because AC-linked tests gate sign-off.
2. **Remaining rows:** every `### Integration Tests` row NOT in the AC mapping. Cluster them first by their own Priority column (Critical → High → Medium → Low), then within each priority group rows that share a common thread (same FR reference, same page/feature family, same filter type, etc.) into one section per thread. Name each section after what its rows share (e.g. `High — Filter Type Coverage (Corporate/Technology)`) — never a generic name like "Other" or "Misc".
3. Keep each row's own `IT-NNN` id and its original table order within its section.

**Step 3 — Render exactly in `templates/qa-checklist-template.md`'s syntax:**

```
---<Priority> — <Category>
[<ID>] **<short test name>** · <action → expected result> *(<AC-ref>)*
```

- `<Priority> — <Category>` — literal `—` (em dash) with one space either side; no `#### ` heading, no blank line between the `---` line and its item lines.
- `<short test name>` — a short label for the page/feature/scenario under test, derived from the row (don't invent new scope).
- `<action → expected result>` — the row's scenario condensed to one line.
- ` *(<AC-ref>)*` — append only when the row is AC-mapped; omit entirely (including the leading space) otherwise.
- No checkboxes, no other markdown inside the sections — match `templates/qa-checklist-template.md` line-for-line.

Assemble the file:

- Header: `### QA Checklist — <TICKET_ID> <feature title>` ← digest.
- `**Generated**` ← today's date; `**Author**` ← `VLoop Plugin /test-cases <TICKET_ID> --qa-checklist` (literal, not git user).
- `### Verification Checklist` heading, followed directly by the Step 3 sections in order (the `---<Priority> — <Category>` lines are the only section headers — no further subheadings).
- Footer: `*Generated by VLoop Plugin — /test-cases <TICKET_ID> --qa-checklist*`

Write to `tests/checklists/<ticket-id>/qa-checklist.md`.

**`--dry-run`**: print rendered documents in chat, save locally, stop — do not proceed to Phase 4.

### Phase 4: Confirmation Prompt

Unless `--dry-run`, ask (substitute "QA checklist"/"test cases" per mode):

```
Do you want to push this QA checklist into the 'QA Notes' tab of Jira ticket <TICKET-ID>?
```

Use `AskUserQuestion` (options: "Yes, push to Jira" / "No, keep local only"). No `--force`.

- **Yes** → Phase 5.
- **No** → report file saved locally. Stop.

### Phase 5: Push via Tracker Adapter Chain

**Step 1 — read vloop.json:**
```bash
node -e "try{const c=require('./vloop.json');console.log(JSON.stringify({type:c.tracker?.type,pushCmd:c.tracker?.commands?.pushQaNotes,qaNotes:c.tracker?.fields?.qaNotes}))}catch{console.log('{}')}"
```

**Step 2 — route:**

- If `tracker.commands.pushQaNotes` set → run it (`${id}`, `${file}` substituted).

- Else if `tracker.type === "jira"`:

  Check for TWG CLI: `command -v twg 2>/dev/null || where twg 2>nul`

  If found, push via `twg`:
  - Field update (when `tracker.fields.qaNotes` set and `--comment` not passed):
    1. Read current value: `twg jira workitem get <id> -o json --select data.fields.<qaNotes>`
    2. Append or replace, then write: `twg jira workitem update --id <id> --field <qaNotes>=<value>`
  - Comment (when field unset or `--comment` passed): `twg jira workitem comment create --id <id> --body <markdown-body>`

  If `twg` not found or errors → fall back to MCP:
  - Field update: `mcp__atlassian__getJiraIssue` → extract current value → `mcp__atlassian__editJiraIssue` (append or replace).
  - Comment: `mcp__atlassian__addCommentToJiraIssue`.

  Surface any final error verbatim (local files already saved).

- Else → report not configured, save locally only.

Report: method (`field`/`comment`/`custom`), access path (`twg`/`mcp`), field id, mode (`append`/`replace`).

### Phase 6: Output Summary

```markdown
## /test-cases: <TICKET-ID>

| | |
|---|---|
| Output Mode | QA Checklist / Full Report |
| Items generated | N |
| ACs covered | X / Y |
| Test Plan | tests/checklists/<ticket-id>/test-plan.md |
| Output | tests/checklists/<ticket-id>/qa-checklist.md or test-cases.md |
| Pushed to Jira | Yes (field/comment via twg|mcp) / No |
```

## Error Recovery

### Requirements Too Thin

If `requirements.md` has no ACs and no contracts exist:

```
Insufficient requirements — no AC-### entries and no contracts/ found.
Run /clarify <ticket-id> to resolve open questions, then retry.
```

### Push: Tracker Not Configured

```
Push skipped — tracker.type is not "jira" and tracker.commands.pushQaNotes is not set.
Add one to vloop.json (see Setup). Files saved locally.
```

### Jira Push: Error

Surface the exact error verbatim, then:

```
1. Verify ticket exists: `twg jira workitem get <id>` or `mcp__atlassian__getJiraIssue`
2. Check Browse + Edit Issues permission
3. For field 403: confirm field is on the issue type's screen (Jira Admin → Screens)
4. Re-authenticate: twg doctor (TWG) or re-trigger browser OAuth (MCP)
```

### Neither TWG CLI nor MCP Available

```
No Atlassian access path available.
- TWG CLI: developer.atlassian.com/cloud/twg-cli, then twg doctor
- MCP server: add to ~/.claude/mcp.json + settings.local.json, restart Claude Code
```
