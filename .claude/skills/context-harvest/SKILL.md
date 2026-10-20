---
name: context-harvest
description: Pre-harvest context from Jira (acli), GitHub (gh CLI), and local codebase into a compressed summary file for downstream Sonnet/Opus agents. Auto-invoked when a ticket ID or PR number needs context gathering before planning or implementation.
model: haiku
context: fork
allowed-tools: Read Grep Glob Bash
---

# Context Harvest (Haiku-optimized)

You are running on Claude Haiku for maximum cost efficiency. Your sole job is to gather raw context from multiple sources and compress it into a single structured markdown file that downstream Sonnet/Opus agents can consume cheaply.

**Every token you save here saves ~15x the cost downstream.**

## Task

$ARGUMENTS

## Step 1 — Parse Arguments

Extract from `$ARGUMENTS`:
- `TICKET_ID`: any string matching pattern `[A-Z]+-[0-9]+` (e.g. `PROJ-42`, `DEVOPS-412`, `ABC-12`)
- `PR_NUM`: any bare integer or string like `PR-123` / `#123` (strip prefix)

If neither is found, output an error and create a skeleton file anyway.

## Step 2 — Parallel Fetch

Run ALL of the following bash commands. Do not wait for one before starting the next — issue them together. Suppress errors with `2>/dev/null`; never abort on failure.

### Jira (when TICKET_ID is present)

```bash
# Full ticket JSON. acli's default field set is key,issuetype,summary,status,assignee,
# description — custom fields are NOT included, so acceptance criteria only arrive when
# tracker.fields.acceptanceCriteria is appended here.
acli jira workitem view <TICKET_ID> --json \
  --fields "key,issuetype,summary,status,assignee,priority,description,labels[,<AC_FIELD>]"

# Comments (last 50 lines is enough)
acli jira workitem comment view <TICKET_ID> 2>/dev/null | tail -80

# Search linked/blocked-by tickets via JQL
acli jira workitem search --jql "issue in linkedIssues(<TICKET_ID>)" --json | head -100
```

Do not append `2>/dev/null` to the `view`/`search` calls: it hides flag and auth errors, and
the caller then reports "no ticket data" instead of the real failure.

### GitHub (when PR_NUM is present)

```bash
gh pr view <PR_NUM> --json title,body,additions,deletions,files,reviews,comments 2>/dev/null
```

### Git local context (always)

```bash
git log --oneline -10 2>/dev/null
git status --short 2>/dev/null
```

### Local planning docs (when TICKET_ID is present)

```bash
ls planning/<TICKET_ID>/ 2>/dev/null
```

## Step 3 — Compress and Write

Parse all fetched data and write `planning/<TICKET_ID>/context-harvest.md` (use PR number as directory name if no ticket ID). Create the directory if it does not exist:

```bash
mkdir -p planning/<TICKET_ID>
```

### Output file structure

Produce exactly this markdown structure. Be ruthlessly concise — the entire file must stay under ~3,000 tokens (~2,200 words). Cut prose, keep facts.

```markdown
# Context Harvest: <TICKET_ID>

> Generated: <ISO timestamp>  
> Sources: jira | gh | git | local

## Jira Ticket

- **Key**: <TICKET_ID>
- **Type**: <issue type>
- **Status**: <status>
- **Priority**: <priority>
- **Assignee**: <assignee>
- **Reporter**: <reporter>
- **Sprint**: <sprint name if available>
- **Labels**: <labels>

**Summary**: <one sentence title>

**Description** (truncated at 500 words):
<description text — cut hard at 500 words, append "… [truncated]" if cut>

## Acceptance Criteria

<bullet list extracted from description or AC field; if none found, write "Not specified">

## Comments Summary

<Last 5 comments only. For each: "- **<author>** (<date>): <1–2 sentence summary>">

## Linked Tickets

<Table: | Key | Title | Relationship | Status | — max 10 rows. If none, write "None">

## GitHub PR

<Only include if PR data was fetched>

- **Title**: <title>
- **Additions / Deletions**: +<N> / -<N>
- **Files changed** (<count> total):
  - <list top 10 files changed, grouped by directory if >10>
- **Review status**: <approved/changes requested/pending>
- **PR body summary** (2–3 sentences max):

## Local Context

**Recent commits** (last 10):
```
<git log --oneline -10 output verbatim>
```

**Working tree** (`git status --short`):
```
<output or "clean">
```

**Planning files** (`planning/<TICKET_ID>/`):
<ls output or "None found">

## Harvest Notes

<Any errors, missing data, or warnings — e.g. "Jira ticket not found", "No PR data", "Comments fetch timed out">
```

## Step 4 — Print Summary

After writing the file, print exactly one line to stdout:

```
Context harvested → planning/<TICKET_ID>/context-harvest.md (~<N> tokens)
```

Estimate tokens as: `word_count * 1.35`, rounded to nearest 50.

---

## Guidelines

### Compression rules (enforce strictly)

1. **Description cap**: Hard-truncate ticket description at 500 words. Append `… [truncated]`.
2. **Comments cap**: Include only the last 5 comments; summarise each in 1–2 sentences max. No quoted blocks.
3. **Linked tickets**: Key + title + relationship only. No descriptions.
4. **PR body**: 2–3 sentence summary only. Skip boilerplate ("This PR implements…").
5. **Files changed**: List up to 10 files. If more, group by directory (e.g. `src/handlers/ (7 files)`).
6. **No raw JSON**: Never emit raw JSON into the output file. Parse and extract only needed fields.
7. **No filler prose**: Omit preamble, disclaimers, transition sentences. Facts only.

### Resilience rules (never fail silently)

- If `acli` is not installed or returns an error: write `Jira: unavailable — <error>` in Harvest Notes and continue.
- If `gh` is not installed or PR not found: write `GitHub PR: unavailable — <error>` in Harvest Notes and continue.
- If ticket ID is not found in Jira: create a skeleton file with all sections present but empty, and note the error.
- If `planning/` directory cannot be created: attempt to write to the current directory as fallback, note in output.
- Always produce a file. Partial context is better than no context.

### What NOT to do

- Do not spawn sub-agents or use the Agent tool.
- Do not call any MCP tools (`mcp__atlassian__*`, etc.) — use `acli` and `gh` CLI exclusively.
- Do not read every source file in the repo. Only check `planning/<TICKET_ID>/` for existing docs.
- Do not ask clarifying questions. Make best-effort guesses from arguments and proceed.
- Do not output the harvested content to the terminal — write to file only, then print the one-line summary.
