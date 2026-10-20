---
description: Run a ticket's workflow as a sequence of commands - supervised chaining (plan,implement,test,verify) or a bounded autonomous self-verify loop (--loop)
argument-hint: <ticket-id> [<command1,command2,...>] [--loop] [--workflow] [--max-iterations N] [--auto-approve] [--stop-on-fail] [--verbose] [--model <cheap|mid|top>] [--help]
allowed-tools: Bash(git:*), Bash(gh:*), Bash(dotnet:*), Bash(npm:*), Read, Edit, Write
disable-model-invocation: true
---

# Pipeline

Run a ticket's workflow as a sequence of commands. Two modes — both manual-trigger only (`/pipeline` is never auto-run by Claude):

- **Supervised chain** (default) — run an explicit command list (`plan,implement,test,verify`) one at a time, pausing for confirmation between commands unless `--auto-approve`.
- **Autonomous loop** (`--loop`) — run the implement → build/test → repair → verify cycle **autonomously** until PASS or a stop condition, with a single up-front approval and quality gates instead of per-step confirmation. Whitelisted task types only. See [Autonomous Loop Mode](#autonomous-loop-mode---loop) below.

> Supersedes the former `/vl-loop` command (folded in as `--loop`).

**Supported pipeline commands (supervised mode):** `plan`, `implement`, `test`, `review`, `verify`, `ship` (`ship` requires a verify PASS and always pauses for human confirmation)

## Usage

```bash
/pipeline <TICKET-ID> plan,implement,test,verify     # Full workflow
/pipeline <TICKET-ID> implement,test                 # Start from implementation
/pipeline <TICKET-ID> plan,implement --stop-on-fail  # Stop if any step fails
/pipeline <TICKET-ID> plan,implement --auto-approve  # Skip confirmations (risky)
/pipeline <TICKET-ID> implement,test --verbose       # Verbose output per step
/pipeline <TICKET-ID> plan --model opus              # Override model for all phases
/pipeline --help                                   # Show this help documentation
```

## Supported Commands

| Command | Maps To | Description |
|---------|---------|-------------|
| `plan` | `/plan` | Analyse ticket → requirements, design, tasks.md |
| `implement` | `/implement` | Implement code from tasks.md (ticks tasks) |
| `test` | `/test` | Generate unit tests for implemented code |
| `review` | `/review` | Run code quality and optional security review |
| `verify` | `/verify` | Verify implementation → PASS/FAIL verdict |
| `ship` | `/ship` | Branch, commit, push, PR (requires verify PASS) |

**Valid pipeline sequences (must follow dependency order):**

| Sequence | Use Case |
|----------|----------|
| `plan,implement,test,verify,ship` | Full workflow from scratch |
| `plan,implement,test` | Full workflow without commit |
| `implement,test,verify` | Skip planning (design already exists) |
| `implement,test` | Implement and test only |
| `test,verify` | Test and commit existing implementation |
| `plan` | Planning only |

## Flags

| Flag | Description |
|------|-------------|
| `--help` | Display this help documentation |
| `--auto-approve` | Skip inter-command confirmations. Dangerous — use only in CI or trusted environments |
| `--stop-on-fail` | Halt the entire pipeline if any command returns a failure verdict |
| `--verbose` | Show detailed output for every command phase |
| `--model <tier>` | Override default model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) for all phases across all commands |

## Model Routing

| Phase | Default Model | Purpose |
|-------|--------------|---------|
| Phase 1: Parse Pipeline | haiku | Validate sequence, check prerequisites |
| Phase 2: Execute Command | inherits per-command routing | Each command uses its own model routing |
| Phase 3: Inter-Command Checkpoint | haiku | Summarise result, format confirmation prompt |
| Phase 4: Pipeline Summary | haiku | Compile final execution report |

**Model selection priority:**
1. `--model` flag (highest priority, overrides all phases and all sub-commands)
2. Each sub-command's own `vloop.json` model routing configuration
3. `vloop.json` > `modelRouting.defaultModel`
4. Fall back to `sonnet`

**All orchestration phases run as subagents** with explicit `model` parameter.
Each delegated command (plan, implement, etc.) manages its own subagent model routing internally.

```
Agent tool call:
  model: "haiku"   # or "sonnet" / "opus"
  subagent_type: "general-purpose"
  prompt: "..."
```

## Safety Guard Active

> **MANDATORY: This command follows the [Safety Guard Protocol](../SAFETY-GUARD.md)**

**The pipeline inherits the Safety Guard of every command it chains.**

**Before EACH command executes, I MUST (unless `--auto-approve`):**
1. Show the inter-command checkpoint summary for the completed step
2. Present what the next command will do
3. **Wait for explicit user confirmation** (`yes`/`approve`/`skip`/`stop`)
4. Only proceed after receiving confirmation

**`--auto-approve` warning:** This flag bypasses the mandatory inter-command checkpoint. It skips all confirmation prompts and allows the pipeline to run end-to-end without user input. Use only in controlled CI environments. Never use on main/master branch work without understanding the full consequences.

**Protected Actions (Require Confirmation unless `--auto-approve`):**
- Starting each new command in the pipeline
- Any file creation, modification, or deletion performed by sub-commands
- Git commits and pushes performed by `verify`
- GitHub PR creation

**Allowed without confirmation:**
- Parsing and validating the pipeline sequence
- Checking prerequisites (planning docs, git status, JIRA)
- Reading any file or ticket information
- Generating checkpoint summaries
- `--dry-run` mode (if passed through to individual commands)

## Workflow

### Phase 1: Parse Pipeline

> **Runs as**: haiku subagent (automatic model routing)

**Agent: Pipeline Parser** (model: haiku)
```
Agent tool call:
  model: "haiku"
  subagent_type: "general-purpose"
  prompt: |
    Parse and validate the pipeline request for ticket <TICKET-ID>.

    ## Pipeline Input
    - ticket: <TICKET-ID>
    - commands: <comma-separated command list>
    - flags: <all flags passed>

    ## Validation Steps

    1. Validate ticket ID format (e.g. PROJ-42, DEVOPS-412, ABC-12)

    2. Validate each command in the list:
       - Must be one of: plan, implement, test, review, verify
       - Unknown commands should be flagged as errors

    3. Validate command ordering (dependency rules):
       - "implement" requires "plan" to have run first OR planning docs to exist
       - "test" requires "implement" to have run first OR source files to exist
       - "review" can run independently or after implement
       - "verify" requires implementation to exist

    4. Check prerequisites for the starting command:
       - If starting with "implement": check planning/<ticket-id>/technical-design.md exists
       - If starting with "test": check that source files for the ticket exist
       - If starting with "verify": check that git has staged/uncommitted changes

    5. Detect project type: .sln => .NET, package.json => Node.js

    Return:
    - parsed_commands: validated ordered list
    - validation_errors: any errors found
    - warnings: prerequisite warnings (not blocking)
    - project_type
    - estimated_duration: rough estimate per command
```

**If validation errors exist**, report them and stop:

```markdown
## Pipeline Validation Error

The following issues were found with your pipeline:

| Command | Error |
|---------|-------|
| implement | No technical design found at planning/<TICKET-ID>/. Run `plan` first. |
| xyz | Unknown command. Valid commands: plan, implement, test, review, verify |

Fix the errors and retry:
/pipeline <TICKET-ID> plan,implement,test,verify
```

### Phase 2: Execute Commands Sequentially

For each command in the validated list, invoke the corresponding command with the ticket ID and any inherited flags.

**Command Invocation Pattern:**

The pipeline delegates to each command by injecting the equivalent prompt for that command, passing through `--model` and `--verbose` flags if set. Each command runs with its full multi-phase workflow including its own subagent calls.

**Example — executing `plan`:**
```
Agent tool call:
  model: "sonnet"   # inherits from plan model routing
  subagent_type: "general-purpose"
  prompt: |
    Execute the full /plan workflow for ticket <TICKET-ID>.

    Follow all phases defined in commands/plan.md:
    - Phase 1+2: Parallel context gathering (JIRA, codebase, Confluence)
    - Phase 3: Bug verification if applicable
    - Phase 4: Analyse requirements
    - Phase 5: Create planning documents

    Flags to forward: <inject flags from pipeline call>

    IMPORTANT: This is running as part of a pipeline. After completing,
    return a structured result:
    - status: "success" | "failure" | "warning"
    - summary: one-sentence description of what was done
    - files_created: list of files created
    - issues: list of any warnings or issues
    - verdict: the command's own pass/fail verdict
```

**Example — executing `implement`:**
```
Agent tool call:
  model: "sonnet"   # inherits from implement model routing
  subagent_type: "general-purpose"
  prompt: |
    Execute the full /implement workflow for ticket <TICKET-ID>.

    Follow all phases defined in commands/implement.md:
    - Phase 1: Validate and load context
    - Phase 2: Setup git branch
    - Phase 4: Implement code (parallel file creation)
    - Phase 5: Progress tracking

    Flags to forward: <inject flags from pipeline call>

    IMPORTANT: This is running as part of a pipeline. Return structured result:
    - status: "success" | "failure" | "warning"
    - summary: one-sentence description
    - files_created: list
    - files_modified: list
    - issues: list
    - verdict: pass/fail
```

Apply the same pattern for `test`, `review`, and `verify`.

### Phase 3: Inter-Command Checkpoint

> **Runs between every pair of commands unless `--auto-approve`**
> **Runs as**: haiku subagent (automatic model routing)

After each command completes and before the next begins, present a checkpoint:

**Agent: Checkpoint Reporter** (model: haiku)
```
Agent tool call:
  model: "haiku"
  subagent_type: "general-purpose"
  prompt: |
    Generate an inter-command checkpoint summary.

    ## Completed Command
    - Command: <command that just finished>
    - Status: <success | failure | warning>
    - Duration: <elapsed time>
    - Result: <inject command result from Phase 2>

    ## Next Command
    - Command: <next command in pipeline>
    - What it will do: <one sentence description>

    ## Remaining Pipeline
    - Commands left: <list>

    Format a concise checkpoint report showing:
    1. What was accomplished
    2. Any issues or warnings from the completed step
    3. What the next step will do
    4. Confirmation prompt

    Return the formatted checkpoint markdown.
```

**Checkpoint Prompt displayed to user:**

```markdown
## Pipeline Checkpoint: <TICKET-ID>

### Completed: <command>
| Field | Value |
|-------|-------|
| Status | Success / Failure / Warning |
| Duration | X minutes |
| Summary | <one-sentence result> |

<any issues or warnings>

---

### Next: <next-command>
<brief description of what the next command will do>

### Pipeline Remaining
<remaining commands list>

---

**Continue?** Type:
- `yes` / `approve` — proceed to next command
- `skip` — skip next command and continue pipeline
- `stop` — halt pipeline here
- `retry` — retry the completed command
```

**If `--stop-on-fail` is set** and the completed command returned `status: "failure"`:

```markdown
## Pipeline Halted: Failure Detected

Command `<command>` failed. Pipeline is stopping because --stop-on-fail is active.

### Failure Details
<inject failure details from command result>

### Options
1. Fix the issue manually, then resume: /pipeline <TICKET-ID> <remaining-commands>
2. Retry from this step: /pipeline <TICKET-ID> <failed-command,...remaining>
3. Force continue (not recommended): /pipeline <TICKET-ID> <remaining-commands> --auto-approve
```

### Phase 4: Pipeline Summary

After all commands complete (or pipeline is stopped), generate a final execution report.

**Agent: Summary Reporter** (model: haiku)
```
Agent tool call:
  model: "haiku"
  subagent_type: "general-purpose"
  prompt: |
    Generate the final pipeline execution report.

    ## Pipeline Results
    <inject: result from each command in Phase 2>

    ## Report Requirements
    - One row per command in the execution table
    - Overall pipeline status (All Passed / Partial / Failed)
    - List all files created or modified across all commands
    - List any issues or warnings
    - Show recommended next steps

    Return the formatted final report markdown.
```

## Error Recovery

### Unknown Command in Pipeline

```markdown
## Unknown Command: <command>

"<command>" is not a valid pipeline command.

### Valid Commands
plan, implement, test, review, verify

### Examples
/pipeline <TICKET-ID> plan,implement,test,verify
/pipeline <TICKET-ID> implement,test
```

### Missing Prerequisites

```markdown
## Missing Prerequisites for <command>

Cannot run "<command>" because required inputs are missing.

| Prerequisite | Status | Action |
|--------------|--------|--------|
| planning/<TICKET-ID>/technical-design.md | Missing | Add "plan" before "implement" |
| Source files in src/ | Missing | Add "implement" before "test" |

### Fix
/pipeline <TICKET-ID> plan,implement,test,verify
```

### Command Failure Mid-Pipeline

```markdown
## Command Failed: <command>

The "<command>" step failed during pipeline execution.

### Error Details
<error from command>

### Pipeline Progress
| Command | Status |
|---------|--------|
| plan | Success |
| implement | Failed |
| test | Skipped |
| verify | Skipped |

### Options
1. Fix the issue, then continue from this point:
   /pipeline <TICKET-ID> implement,test,verify
2. Retry just the failed command:
   /implement <TICKET-ID>
3. Review error details with verbose output:
   /pipeline <TICKET-ID> implement,test,verify --verbose
```

### Auto-Approve Used on Destructive Step

```markdown
## Warning: --auto-approve Active

The pipeline is about to run "verify" which will:
- Commit staged files
- Push to remote
- Create a Pull Request

--auto-approve will bypass the final confirmation for these git operations.

Are you sure you want to proceed? (yes / no)
```

Even with `--auto-approve`, the pipeline MUST pause before `verify` if it includes a git push or PR creation, unless the user explicitly confirms this specific warning.

## Output

```markdown
## Pipeline Complete: <TICKET-ID>

### Execution Summary
| Command | Status | Duration | Notes |
|---------|--------|----------|-------|
| plan | Success | 2 min | analysis.md + technical-design.md created |
| implement | Success | 5 min | 3 files created, 2 modified |
| test | Success | 3 min | 14 unit tests generated |
| verify | Success | 2 min | Committed + PR #127 created |

### Overall Status
All 4 commands completed successfully.

---

### Files Created
| File | By Command |
|------|-----------|
| planning/<TICKET-ID>/analysis.md | plan |
| planning/<TICKET-ID>/technical-design.md | plan |
| src/Services/DealStatusService.cs | implement |
| src/Controllers/DealStatusController.cs | implement |
| tests/DealStatusControllerUnitTests.cs | test |

### Files Modified
| File | By Command |
|------|-----------|
| Program.cs | implement |
| appsettings.json | implement |

---

### Model Usage
| Phase | Model | Purpose |
|-------|-------|---------|
| Pipeline Parsing | haiku | Validation |
| plan phases | haiku + sonnet | Per plan routing |
| implement phases | haiku + sonnet | Per implement routing |
| test phases | haiku + sonnet | Per test routing |
| verify phases | haiku + sonnet | Per verify routing |
| Checkpoints | haiku | Summary generation |

---

### PR Created
https://github.com/org/repo/pull/127

### Next Steps
- Wait for CI checks to pass
- Request code review
- Monitor PR feedback
```

## Autonomous Loop Mode (`--loop`)

`/pipeline <ticket-id> --loop` runs the implement → build/test → repair → verify cycle **autonomously** until PASS or a stop condition. The human approves **once** up front; the loop then runs without further confirmations, using build+test green as the per-iteration checkpoint. Shipping always stays human — `/ship` is never called by the loop. (Folded in from the former `/vl-loop`.)

**Loop-mode flags:** `--max-iterations N` (override iteration cap; default `vloop.json autoLoop.maxIterations`, fallback 3) · `--workflow` (run the approved loop as the `/vl:loop` workflow instead of inline; same as `autoLoop.engine: "workflow"`; Claude Code only) · `--dry-run` (print eligibility + approval preview, change nothing) · `--verbose`.

**Loop-mode model routing:** orchestration sonnet · implement waves sonnet · checkpoint haiku (`scout`) · repair sonnet · escalation opus (`deep-analyst`) · verify phases as `/verify`.

### Loop Phase 0a: Eligibility Gate (HARD STOP)

All four must hold; on any failure print exactly what to configure and stop:
1. `vloop.json > autoLoop.enabled` is `true` — else print the JSON snippet to add and stop.
2. `autoLoop.owner` is a non-empty string (accountability) — else stop.
3. `planning/<ticket-id>/tasks.md` exists AND every unchecked task maps to a type in `autoLoop.allowedTaskTypes`; any task outside the whitelist → STOP, list the offending tasks + inferred types, direct to `/implement`.
4. If `planning/<ticket-id>/contracts/` exists, every contract must be status `AGREED`; list any non-AGREED and stop.

### Loop Phase 0b: Confidence Gate (MANDATORY)

Read `skills/confidence-gate/SKILL.md`, state a score (1-10), pick the strategy per `skills/smart-routing/SKILL.md`. Do not proceed to approval without stating the score.

### Loop Phase 0c: One-time Approval (Safety Guard)

> **MANDATORY: [Safety Guard Protocol](../SAFETY-GUARD.md)**. Present once, wait for explicit `yes`. On `--dry-run`: print and stop.

```
=== PIPELINE --loop: APPROVAL REQUIRED ===
Ticket:          <ticket-id>
Owner:           <autoLoop.owner>
Max iterations:  <N>
Engine:          command | workflow (/vl:loop)
Pass condition:  <resolved autoLoop.check command> exits 0
Tasks in scope:  <task ID, description, type — from tasks.md>
Files may touch: <ONLY files in tasks.md + co-located test files>
Stop conditions: iteration cap | same failure twice post-escalation | file-scope violation | contract conflict | verify PASS
After approval the loop runs WITHOUT further confirmations. Shipping requires a separate /ship. Approve? (yes / no)
```

### Loop Engine: workflow (opt-in)

Engine resolves `--workflow` flag > `vloop.json > autoLoop.engine` > default `"command"`. After the one-time approval above, when the engine resolves to `workflow`:

Model roles are fixed in the script, not inherited: **sonnet is primary** (implement, repair, and verify via `vl:verifier`); **haiku supports** (each check run, log rows, the escalation record); **opus supports** with at most one `vl:deep-analyst` attempt per run. Launch from a sonnet session (`/model sonnet`). The session only runs phases 0a–0c and prints the summary, so an opus session there spends opus tokens without improving the loop.

- If the `Workflow` tool is available, launch workflow `loop` (plugin-namespaced `/vl:loop`) with args exactly: `{ ticket, repo, owner, cap, check, startedAt (current UTC ISO — the script cannot read the clock), logPath: "planning/<ticket-id>/loop-log.md", tasks: [{ id, desc, files, parallel }] from the approved tasks.md list, approvedFiles, pluginRoot (resolve like /learn does: ${CLAUDE_PLUGIN_ROOT} → .claude-plugins/vloop → OpenCode skills.paths[0] parent), evidenceKind: "real" (or "seeded" when the user said the task is seeded) }`. The workflow runs the same Loop Body (implement sonnet → check haiku → repair sonnet → one deep-analyst → escalate) with every agent's model pinned in the script, writes `loop-log.md`, and records the escalation itself. Claude Code may show its own workflow-launch approval; that is in addition to, not instead of, Phase 0c.
- On return, print its summary: `pass` → print `Run /ship <ticket-id>` (never call it); `escalated` → print the human handoff from [docs/AGENT-FAILURE-ESCALATION.md](../docs/AGENT-FAILURE-ESCALATION.md) (the event is already recorded — don't record twice); `safety-stop` → report the out-of-scope paths and stop; `invalid-args` → report and fall back to the command engine.
- **Fallback:** if the `Workflow` tool is not available (non-Claude-Code runtime, `disableWorkflows` / `CLAUDE_CODE_DISABLE_WORKFLOWS`, older Claude Code), print `Workflows unavailable — running the command engine` and continue with the Loop Body below. Why: the workflow engine exists to keep the loop's intermediate results out of the main session context (cost); the command engine stays the portable default.

### Loop Body (per iteration, max N)

1. **Implement** the next unchecked tasks from `tasks.md`: `[P]` tasks (disjoint files) → one parallel sonnet wave (approved files only); sequential tasks one at a time. Change needed outside the approved path list → **STOP** (file-scope violation). Contract deviation → **STOP**, never auto-resolve.
2. **Checkpoint** via `scout`: run the pass condition and return failures only. Resolve it in this order: `vloop.json > autoLoop.check` → `toolchain.build` then `toolchain.test` → auto-detect (`.NET`: `dotnet build --no-restore && dotnet test --no-build`; `Node`: `npm run build && npm test`). **Green** means that command exited 0, and nothing else counts as green. Append each run to `loop-log.md` (see Loop Run Log). **Green** → tick completed tasks, append iteration record, continue. **Red (1st)** → spawn sonnet repair (error digest + approved files), re-checkpoint. **Still red** → escalate once to `deep-analyst` (opus), apply fix, re-checkpoint; still red → **STOP** and record the escalation (see Loop Escalation). **Same failure twice after escalation** → **STOP**, record the escalation (see Loop Escalation), suggest `/fix <ticket-id>`.
3. **All tasks ticked** → run `/verify <ticket-id>` logic. **PASS** → exit, print `Run /ship <ticket-id>`. **FAIL** → convert findings into new unchecked repair tasks; counts as one iteration; continue if cap not reached.

### Loop Stop Conditions

Iteration cap reached · same failure twice after escalation · file-scope violation · contract conflict · verify PASS — each reported with its specifics. File-scope violation and contract conflict are safety stops and keep their own STOP. Only the first two are loop failures that escalate.

### Loop Escalation (KLMS-4226)

When the loop stops on the iteration cap or on the same failure twice after escalation, it does not retry. It records one event per [Agent-failure escalation](../docs/AGENT-FAILURE-ESCALATION.md) and hands over to the human:

1. Locate `record-escalation.mjs` as `/learn --record-escalation` does (`${CLAUDE_PLUGIN_ROOT}/scripts/` → `.claude-plugins/vloop/scripts/` → OpenCode `skills.paths[0]` parent).
2. From the project root, pipe on stdin:
   `{"ticket":"<ticket-id>","failure_class":"stuck_or_looping","tier_reached":"top","failure_reason":"<stop condition>: <last failing check, one line>","human_decision":"pending","evidence_kind":"real"}`
   Use `"evidence_kind":"seeded"` when the task was deliberately unsolvable. Use `"tier_reached":"mid"` if the stop came before the `deep-analyst` attempt.
3. Print the human handoff from that guide (ticket, failure class, evidence, tier reached, recommended action), and draft the Jira comment and team-channel message. Recording is not delivery.

A recorder error is shown, not hidden. The loop is stopped either way.

### Loop Run Log

Every run writes `planning/<ticket-id>/loop-log.md`, appending to it if it exists. This is the transcript evidence for the run:

```markdown
## Run <UTC timestamp> — <ticket-id> · <repo name> · owner <autoLoop.owner> · cap <N>
Check: `<resolved pass-condition command>`

| Iteration | Exit | Failing tests | Action |
|-----------|------|---------------|--------|
| 1 | 1 | 2 | sonnet repair |
| 1 | 0 | 0 | green — T003, T004 ticked |

Result: <ticket-id> | <repo> | iterations to green: <n or —> | escalated: <yes/no>
```

Write one row per checkpoint run as it happens, with no human message between rows, and the `Result:` line on exit. The `Result:` line is the per-run record that KLMS-4222 counts.

### Loop Failure Modes & Recovery (soft gates)

The loop can be "green" each iteration yet make no real progress, or quietly burn budget. Watch for: **loop churn** (checked-task count / verify gap-list not shrinking), **same-root-cause retries** (same underlying cause recurs), **cost drift** (per-iteration spawns/tokens climbing without progress, from `.claude/usage-log.jsonl`), **scope creep** (repair tasks keep appending repair tasks). **Recovery drill:** freeze → `/status <ticket-id>` (+ `/report --cost` if cost-driven) → reduce scope to the single failing unit → replay with explicit acceptance criteria. Never silently continue a churning loop to the cap. (Reinforces the "escalate, don't retry" rule in CLAUDE.md.)

### Loop Telemetry (Governance)

Every spawn auto-logs to `.claude/usage-log.jsonl` (context `pipeline-loop/<ticket-id>`). Every checkpoint run is recorded in `planning/<ticket-id>/loop-log.md` (Loop Run Log), and every stop without PASS in `.claude/escalations.jsonl` (Loop Escalation). Each iteration appends to `.github/copilot/workflow-state/<ticket-id>.json`: `{ "phase": "loop", "iteration": N, "checkpoint": "green|red|escalated", "tasksCompleted": N }`. Emit a final summary table (iteration · tasks done · checkpoint · outcome; total spawns + tokens) on exit. The run is not evidence without this trail.

With the `workflow` engine, the workflow agents' tokens land in `<session>/subagents/*.jsonl` instead of the top-level session transcript; `node scripts/cost-audit.mjs --session <id>` reads both and measures the run.

## Integration

- Orchestrates **plan**, **implement**, **test**, **review** (`/review`), **verify**, and **ship** commands
- Each command retains its own Safety Guard and model routing
- **Supervised mode**: end-to-end automation of repeatable ticket workflows; results feed forward (planning docs → implement → test targets → verify → ship)
- **`--loop` mode**: upstream `/plan` must produce `tasks.md` first; downstream `/ship` is run manually after PASS (never auto-called); for tasks outside `allowedTaskTypes` or when per-step confirmation is needed, use `/implement` instead
- `ship` hard-stops unless the preceding `verify` produced a PASS; on FAIL the pipeline halts and suggests the fix/test loop
- Use `/status <ticket-id>` at any point to check progress
