---
name: smart-routing
description: "MUST invoke when starting a multi-step or multi-file job, spawning any subagent, or choosing an execution strategy: estimate cost, run independent subtasks in parallel waves on the cheapest capable tier, and send bulk gathering to the haiku scout."
---

# Smart Routing

Plan first, then swarm. Before any non-trivial job: estimate cost and how it parallelizes, then route each subtask to the cheapest capable option and run independent subtasks concurrently.

The order matters: **estimate → plan the swarm → execute.** The estimate is what tells you how many subagents to spawn, at which tier, and whether the job is worth running as specced.

This skill is deliberately tool- and model-agnostic. Map the tiers below onto whatever models and tools are actually available in your runtime.

## Tiers

Three capability tiers. In Claude Code, each maps to a concrete model alias you MUST pass when spawning (see Enforcement). Elsewhere, map to whatever's available.

| Tier | Claude Code alias | Rel. cost | Use for | Avoid for |
|------|-------------------|-----------|---------|-----------|
| **cheap** | `haiku` | ~1x | Read-only, mechanical, search, structured/templated work | Ambiguity, novel reasoning |
| **mid** | `sonnet` | ~5x | Code generation, analysis, reviews, most decisions | Trivial lookups; deep multi-file reasoning |
| **top** | `opus` | ~15x | Deep debugging, security, architecture, root-cause | Anything cheaper can do reliably |

A tier without an explicit `model` on the spawn is just an intention, not a routing decision — see Enforcement.

**On OpenCode**, the tier resolves to whatever model the active provider maps it to
(`vloop.json > modelRouting.provider` / `.tiers`, baked into `opencode.json` at build time), and
every agent's model is pinned there — so delegating to a named agent is always an explicit
routing decision. Enforcement is the `vloop-guard` plugin rather than a PreToolUse hook, but the
rule is identical: a spawn that resolves no model is a routing leak and is blocked. See
[docs/OPENCODE.md](../../docs/OPENCODE.md).

### Haiku-appropriate tasks (the cheap-tier catalog)

Cost control is a first-class goal here — but only where it doesn't cost accuracy. Route a subtask to **haiku** when it is retrieval or a mechanical transform with a clear spec, i.e. correctness is checkable and there is no open-ended judgment:

- **Locate / search** — grep/glob, "where is X / which files reference Y", symbol lookup → prefer `explore`.
- **Gather / digest** — run a command and summarize its output (git/gh/acli, build/test logs), read N files and extract the relevant lines, fetch a URL/web-search and pull the specific fact → prefer `scout`.
- **Parse / extract** — pull fields from JSON/XML/logs, list/inventory, count, tabulate.
- **Mechanical transform with a spec** — rename mapping, format conversion, apply a fixed find→replace across files, boilerplate from an agreed template.
- **Deterministic classify** — yes/no or bucket assignment against explicit, stated criteria (not a judgment call).

**Keep OFF haiku (accuracy risk — use sonnet, or opus):** non-trivial code generation, root-cause debugging, multi-file reasoning, security analysis, architecture/design decisions, correctness review, and anything where the requirements are ambiguous or the "right" answer needs interpretation. When unsure whether a task is mechanical or judgment, treat it as judgment → sonnet.

The rule of thumb from the gathering principle still governs: **if a subtask's raw output is larger than the answer it yields, it belongs on haiku** (via `scout`/`explore`), not on the primary model. This is the single biggest safe lever for shifting share to haiku without touching accuracy.

> The *primary session model* is a separate, larger lever than any subagent tier: on a real audit, ~93% of weighted cost sat on the main-session model (opus), not on subagents. Reserve opus for genuinely top-tier main-loop work; default the main session to sonnet and let opus be an escalation, mirroring how subagents escalate to `deep-analyst`. Measure with `scripts/cost-audit.mjs`.

## Phase 1 — Estimate (always first)

Estimating is cheap reasoning that prevents expensive mistakes. Steps:

1. **Decompose** into the smallest independent subtasks (independent = doesn't need another's output to start).
2. **Classify** each subtask and assign a tier (see Routing).
3. **Group into waves** by dependency — a wave runs in parallel; waves run in sequence.
4. **Estimate cost** (tokens × tier multiplier), sum it, compare to all-top.
5. **Present** before spawning:

```
## Estimate
Subtasks: <N> | Waves: <W> | Max concurrency: <C>
| Wave | Subtask | Tier | Model | ~Cost |
|------|---------|------|-------|-------|
Total: ~<X> (vs ~<Y> all-top — <Z>% saved)
```

Round to order-of-magnitude; precision isn't the point, the tier mix is. **Fill the Model column with the literal alias** (`haiku`/`sonnet`/`opus`) here in Phase 1 — that alias is what you copy into each spawn, so the routing decision is locked before execution. If the estimate is large or scope is fuzzy, stop and confirm — a surprising estimate usually means the decomposition is wrong.

## Phase 2 — Swarm

Once approved, run each wave's subtasks **concurrently**, then merge and move to the next wave.

**With real subagents:** spawn a whole wave in one turn so they run in parallel. Each subagent gets its tier, a tightly scoped prompt, only the inputs it needs, and an output location. Collect, then spawn the next wave.

**Without subagents (sequential runtime):** still produce the estimate, then execute subtasks yourself in dependency order at the appropriate rigor. Note that concurrency is simulated — scope/cost discipline still applies, wall-clock savings don't.

### Sizing rules
- Cap ~5–8 subtasks per wave; past that, coordination overhead eats the gains.
- Keep subtasks balanced — a wave is only as fast as its slowest member; split giants.
- One tier per subagent — decide it in Phase 1, don't let a subagent self-select.
- Merge deterministically yourself; don't let parallel subagents write to the same target.

### Delegate all gathering to haiku (core principle)

**Running a command or searching is expensive not because of the call, but because the primary model has to swallow the raw output** — long logs, full search-result pages, whole-file dumps, verbose CLI responses — even when 90% is noise. That raw output lands in the expensive model's context at its token rate.

So: **whenever you need to run a command, search the web, read files, or gather data — delegate it to a `haiku` subagent instead of doing it inline.** The haiku scout absorbs the raw output cheaply, distills it, and returns only the relevant digest. The primary model never sees the noise.

This applies two ways:
- **As a wave** — when a job has several sources to gather, swarm them (below).
- **Ad-hoc, mid-task** — even a single "let me just grep this / run this / search that" should be a one-off haiku delegation, not an inline call in the primary session. One scout, `model: haiku`, returns the digest.

Rule of thumb: if the action's *output* is likely larger than its *answer* (a 500-line log to find one error; a web search to extract one fact; a file read to grab one function), delegate it. The bigger the raw output relative to what you actually need, the more a haiku scout saves.

### Context-gathering wave (default first wave for most jobs)

Any subtask whose job is to **fetch or read, not reason** — CLI calls, HTTP GET, web search, reading files, `grep`/search, listing dirs, pulling tickets/logs/docs — goes to a **haiku swarm that runs first and feeds context up to the primary model.** This is usually Wave 1.

Why: gathering is mechanical, haiku does it reliably at ~1x cost, and it runs in parallel. The primary (mid/top) model never burns its expensive tokens crawling files, paging through search results, or waiting on sequential fetches — it only sees the distilled result.

How it works:
1. **Identify** every read-only/fetch subtask in the job → mark them all `haiku`.
2. **Swarm them in one wave**, in parallel (one Task per source). Each scout gets a narrow target and must return a **compact digest**, not raw dumps: the specific values, file excerpts, or facts needed — trimmed, deduped, with the source noted. Tell each scout an output budget (e.g. "≤200 words / only the relevant lines").
3. **Collect + merge** the digests yourself into one context block.
4. **Hand that block to the primary model** for the reasoning/generation waves that follow.

Scout prompt shape (works for commands, search, web, file reads — use the `scout` agent so haiku is pinned; see Enforcement):
```
Task:
  subagent_type: scout    # pinned to haiku in its frontmatter
  description: gather <source>
  prompt: |
    Run/fetch/search ONLY <target>. Return a compact digest of just what's
    relevant to <goal>: key values, the specific lines, the one fact/answer.
    No raw dumps, no full logs, no full pages. Cite the source. Budget: <N words / lines>.
```

Rules:
- Scouts **don't reason or decide** — they retrieve and summarize. Any judgment call belongs to the primary model downstream.
- Prefer the lighter fetch tool inside each scout (plain CLI / `gh` / `curl` over heavy integrations) — cheaper per call.
- If a fetch needs auth or is likely to fail, have the scout report the failure cleanly rather than guess; the primary model decides how to proceed.
- Don't let scouts return megabytes — the whole point is to shrink context before it reaches the expensive model. Cap output.
- Every handoff back to the orchestrator follows the explicit contract in `schemas/agent-handoff.schema.json` (status ok|partial|failed, facts with sources, gaps named). Reject malformed handoffs and re-spawn — never guess around a gap.

## Enforcement (Claude Code — read this if routing isn't happening)

A skill is advisory text; it cannot force delegation. Claude Code's model-resolution order for a subagent ([sub-agents docs](https://code.claude.com/docs/en/sub-agents)) is: per-invocation `model` parameter → `model:` in the agent's frontmatter → `CLAUDE_CODE_SUBAGENT_MODEL` env var → **the main session's model**. `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` makes the env var win over everything. The `haiku`/`sonnet`/`opus` aliases resolve through `ANTHROPIC_DEFAULT_HAIKU_MODEL` / `_SONNET_MODEL` / `_OPUS_MODEL`, which is how tiers map onto Bedrock, Vertex or Foundry model IDs. So any spawn that doesn't resolve a model explicitly runs on the parent model — routing silently ignored.

Make routing mechanical, in this order of preference:

1. **Use the plugin's pinned agents (strongest).** This plugin ships agents with pinned `model:` frontmatter in `agents/` — they auto-register on plugin install:
   - `scout` — `model: haiku`, gathering tools only. All gathering/commands/search (CLI, web, multi-file reads) go here via `subagent_type: scout`. Runs with `omitClaudeMd: true` (as do `explore` and `verifier`): everything it needs is in the delegation prompt, so no CLAUDE.md is loaded — put context in the prompt, not in project rules.
   - `explore` — `model: haiku`, read-only search tools only. This plugin ships a project override (`name: explore`, lowercase per the subagent spec) of Claude Code's built-in `Explore` agent, which otherwise **inherits the session model** — do not rely on the unmodified built-in for cheap search. Use for code *location* ("where is X" → `path:line`); use `scout` for gathering from sources.
   - `deep-analyst` — `model: opus`. Escalation target for root-cause/security/architecture.
   - Role agents are pinned too: `architect`, `security` → `opus`; `analyst`, `developer`, `reviewer`, `tester`, `devops` → `sonnet`.
   A pinned frontmatter model cannot be forgotten at spawn time. An agent file without a `model:` line is a routing leak (it inherits).
2. **If spawning `general-purpose`, pass the per-invocation `model` parameter** with the literal alias from the estimate (`haiku`/`sonnet`/`opus`). Decide in Phase 1, copy at spawn time — never re-decide, never omit.
3. **Put the standing rule in the always-loaded rulebook.** Skills load on demand; the rulebook is always in context. A 4-line routing rule there (delegate gathering to scout, estimate first, explicit model on every spawn, escalate to deep-analyst) is what makes this fire on ordinary tasks without anyone typing /smart-routing. This plugin keeps it in AGENTS.md under "Standing Routing Rules", which CLAUDE.md imports.
4. **Hard enforcement via hook (cannot be ignored).** The plugin ships a `PreToolUse` hook ([hooks/validate-subagent-model.js](../../hooks/validate-subagent-model.js)) that blocks any Task/Agent spawn that neither targets a pinned agent nor passes an explicit `model`; the block message tells the model how to fix the spawn. Items 1–3 are advisory; this is the backstop. Requires `node` on PATH (fails open if missing).

**Verify before launching a wave:** every subtask resolves to an explicit model (pinned agent or model param) matching the estimate. Any subtask that would inherit is misconfigured — fix before spawning.

**Environment checks when routing "doesn't work":**
- `echo $CLAUDE_CODE_SUBAGENT_MODEL $CLAUDE_CODE_SUBAGENT_MODEL_FORCE` — the first sets the model for subagents that pin none; with `_FORCE=1` it overrides frontmatter and params for ALL subagents. Unset `_FORCE` unless intentional.
- `echo $ANTHROPIC_DEFAULT_HAIKU_MODEL $ANTHROPIC_DEFAULT_SONNET_MODEL $ANTHROPIC_DEFAULT_OPUS_MODEL` — a wrong value here moves a whole tier to the wrong model.
- `/agents` — confirm scout/deep-analyst are actually registered.
- `/hooks` — confirm the PreToolUse validate-subagent-model hook is registered; without it, enforcement is advisory only.
- `/model` — confirm your plan offers opus in Claude Code; if not, opus routing can never happen, so escalate to your best available tier instead.

Spawn shapes (whole wave in a single turn):

```
# Preferred — pinned agent, model can't be forgotten
Task:
  subagent_type: scout
  description: gather <source>
  prompt: <narrow target, goal, output budget>

# Fallback — general-purpose with explicit model param
Task:
  subagent_type: general-purpose
  model: sonnet           # REQUIRED — literal alias from the estimate
  description: <short>
  prompt: <tightly scoped task, inputs, output location>
```


## Routing

Per subtask:

```
READ-ONLY / MECHANICAL / SEARCH        → cheap
GENERATE
  known pattern, clear spec            → mid
  novel / large / unclear              → mid (break down first)
  cross-cutting / architectural        → mid (escalate if stuck)
ANALYZE
  single-file, surface                 → mid
  multi-file / root-cause / security   → top
DECIDE
  clear options & constraints          → mid
  ambiguous / high-stakes / novel      → top
UNKNOWN                                → mid (safe default)
```

## Escalation

Escalate, don't retry on the same tier:
- Output wrong after 1 attempt → next tier up
- Reasoning needed across many files, implicit behavior (races, state machines), threat modeling, or >3 non-obvious competing approaches → top

Pass compressed context when escalating (task / what was tried / where it failed / what's needed). An escalation adds a subtask — update the running estimate so the total stays honest.

If a confidence score is available (e.g. from a confidence-gating step): very low → stop and gather data (no tier fixes missing context); low-mid → break into validated steps; mid-high → standard routing; high → cheap if mechanical; high-but-contested → spawn one top-tier second opinion.

## Topology (which shape, before which tier)

Before picking tiers, name the **shape** of the multi-agent work. Most of what this plugin does is already one of six topologies (vocabulary from revfactory/harness). Naming it makes the wave plan obvious and tells you when independent sub-agents are the wrong tool.

| Topology | Shape | Where it shows up here | Execution |
|----------|-------|------------------------|-----------|
| **Pipeline** | sequential, each stage feeds the next | `/pipeline`, plan→implement→test→verify | sub-agents, one wave per stage |
| **Fan-out/Fan-in** | parallel workers → merge | `/verify` 3-agent verify, multi-file implement waves | sub-agents (default); **team** only if workers must cross-check live |
| **Expert Pool** | router calls the one relevant specialist | `/fix --security` → security; `/agent <role>` | sub-agent — call only the expert needed |
| **Producer-Reviewer** | generate → independent review → maybe redo | `/implement` → `/verify` fresh `verifier` | sub-agents; keep reviewer **independent** (don't let it co-author) |
| **Supervisor** | central agent assigns work dynamically | `/pipeline --loop` orchestrator | sub-agents + shared task list |
| **Hierarchical** | lead delegates to sub-leads (recursive) | rare; large multi-repo changes | flatten to ≤2 levels |

**Default stays sub-agents.** The estimate/swarm model above is unchanged — independent workers returning digests is cheaper and is the right shape for five of the six.

**The one case a *team* beats sub-agents:** true Fan-out/Fan-in where workers must **challenge each other and adjust in real time** (e.g. one reviewer's finding should redirect another's investigation mid-flight). Independent sub-agents can't talk; a team (`TeamCreate`/`SendMessage`) can. This is an **opt-in escalation tier, default off**, because Claude Code Agent Teams are **gated behind `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`** (not GA) and cost more tokens. Enable only when **both** hold:
- `vloop.json > teams.enabled: true` AND the env flag is set, and
- the job is genuinely cross-checking Fan-out/Fan-in, not just parallel work.

Otherwise route it as a normal sub-agent wave. Never make teams a default — they conflict with the cost discipline this skill exists to enforce, and a missing flag means the spawn silently fails.

> Note: this is the opposite trade-off from harness (which defaults to teams + opus everywhere). This plugin keeps sub-agents + tiered models as the default and treats teams as a rare, flagged escalation.

## Tool selection

Prefer the lighter tool when it's capable — a plain CLI call is cheaper than a heavy integration that loads schemas and parses large responses. Factor this into the estimate: integration-heavy jobs cost more. Fallback chain: lightweight CLI → integration/MCP → report missing capability with setup hint.

## Worked example

"Add a field to 4 services and review each."
- Wave 1 — **gather (4× haiku)**: each scout greps its repo, returns a compact digest of the model/migration files — ~8k
- Wave 2 (4× sonnet): given the digests, add field + migration — ~12k × 5 = 60k
- Wave 3 (4× sonnet): review each diff — ~8k × 5 = 40k
- **~108k vs ~420k all-top (~74% saved)**; gather runs 4-wide and feeds clean context up, so the sonnet waves never crawl raw files.

## Anti-patterns

- Swarming before estimating — the estimate sizes the swarm.
- Top tier for everything — burns budget fast.
- Cheap tier for real code generation — rework exceeds the savings.
- Retrying failed work on the same tier — escalate or decompose.
- Serializing independent subtasks — same cost, much slower.
- **Spawning a subagent without an explicit `model`** — it inherits the parent model and silently ignores your routing. The most common reason routing "doesn't work."
- **Running big commands / web searches / file reads inline in the primary model** — the raw output floods expensive context. Delegate to a haiku scout and take back only the digest.
- Over-sharding past ~5–8 per wave.
- Parallel subagents writing the same output — merge deterministically instead.