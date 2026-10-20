---
description: Show developer daily task dashboard - assigned JIRA tickets, local branch status, and optional standup summary
argument-hint: [--week] [--standup] [--verbose] [--model <cheap|mid|top>] [--help]
allowed-tools: Bash(git:*)
---

# My Work

Personal work dashboard for developers. Fetches your assigned JIRA tickets, maps them to local git branches, organises everything into a clear status view, and optionally generates a ready-to-paste standup update.

## Usage

```bash
/my-work                    # Today's dashboard (default)
/my-work --week             # Weekly view of all assigned tickets
/my-work --standup          # Generate Yesterday / Today / Blockers standup
/my-work --verbose          # Show extra details per ticket
/my-work --model haiku      # Override model for all phases
/my-work --help             # Show this help documentation
```

## Flags

| Flag | Description |
|------|-------------|
| `--help` | Display this help documentation |
| `--week` | Show weekly view including recently completed tickets |
| `--standup` | Generate a formatted standup update (Yesterday / Today / Blockers) |
| `--verbose` | Show full ticket descriptions and branch details |
| `--model <tier>` | Override default model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) for all phases |

## Model Routing

| Phase | Default Model | Purpose |
|-------|--------------|---------|
| Phase 1: Fetch Assignments | haiku | JQL query to Atlassian |
| Phase 2: Check Local Branches | haiku | git branch inspection |
| Phase 2b: Gather Session Activity | haiku | Parse recent Claude session history |
| Phase 3: Compile Dashboard | haiku | Format and organise sections |
| Phase 4: Generate Standup | sonnet | Natural language standup (--standup only) |

**Model priority:** `--model` flag > `vloop.json` commandOverrides > `vloop.json` defaultModel > `haiku`

All phases run as subagents with explicit `model` parameter.

## Safety Guard Active

> **MANDATORY: This command follows the [Safety Guard Protocol](../SAFETY-GUARD.md)**

Read-only command — no files created or modified, no git mutations. Protected actions: none by default.

## Workflow

### Phase 1: Fetch Assignments

**Agent: Assignment Fetcher**
```
Agent tool call:
  subagent_type: "scout"   # pinned haiku, gathering-only tools
  prompt: |
    Fetch all tickets currently assigned to the authenticated user.

    **If `vloop.json > tracker.commands.list` is set, run it — works for any tracker tool. Otherwise resolve `vloop.json > tracker.type` and use the matching fetch below:**

    - `jira` (preferred CLI, fallback MCP):
        acli auth status                     # confirms the authenticated account
        acli jira workitem search --jql "assignee = currentUser() AND statusCategory != Done AND sprint in openSprints() ORDER BY priority DESC, updated DESC" --json
        # If --week: also query statusCategory = Done AND updated >= -7d
        # JQL currentUser() resolves the account server-side, so no separate lookup is needed.
        Fallback if acli unavailable:
          mcp__atlassian__atlassianUserInfo
          mcp__atlassian__searchJiraIssuesUsingJql with same JQL queries
    - `github`: gh issue list --assignee @me --state open --json number,title,labels,milestone,assignees
    - `azure-devops`: az boards query --wiql "SELECT [System.Id],[System.Title],[System.State] FROM WorkItems WHERE [System.AssignedTo] = @Me AND [System.State] <> 'Closed'"
    - `linear`: Linear MCP — list issues assigned to current user
    - `none` (default): scan planning/*/brief.md for active work items + inspect local git branches for feat/*/*, fix/*/* patterns

    For each ticket extract: key, summary, status, priority, type, sprint name,
    storyPoints, labels, blockers (linked "is blocked by" issues).

    Return structured list of tickets grouped by status category.
```

### Phase 2: Check Local Branches

**Agent: Branch Inspector**
```
Agent tool call:
  subagent_type: "scout"   # pinned haiku, gathering-only tools
  prompt: |
    Inspect local git branches to find work in progress for each assigned ticket.

    1. git branch --all
    2. git branch --show-current
    3. For each ticket key from Phase 1, check for branch matching feat/<key>/*, fix/<key>/*, etc.
       If found: branch name, last commit (git log <branch> --oneline -1),
       last commit date (git log <branch> --format="%ar" -1),
       push status (git for-each-ref --format='%(upstream:short)' refs/heads/<branch>),
       ahead/behind vs origin/main (git rev-list --left-right --count origin/main...<branch>)
    4. Collect unmatched local branches (orphan/completed work candidates).

    Return: map of { ticket_key -> branch_info } and list of unmatched branches.
```

### Phase 2b: Gather Session Activity

> **Condition**: Only when `--standup` flag is provided

**Agent: Session Activity Gatherer**
```
Agent tool call:
  subagent_type: "scout"   # pinned haiku, gathering-only tools
  prompt: |
    Parse recent Claude Code session history to extract what the developer actually worked on.

    ## Steps

    1. Determine the project session directory. The convention is:
       ~/.claude/projects/<encoded-cwd>/
       where <encoded-cwd> replaces "/" with "-" and drops the leading "-".
       For example, /home/moclaw/lead-integrations → -home-moclaw-lead-integrations

       Run: ls -lt ~/.claude/projects/<encoded-cwd>/*.jsonl | head -5
       to find the most recent session files.

    2. Identify the CURRENT session ID from the environment or from:
       cat ~/.claude/sessions/*.json
       Find the entry matching the current PID/cwd. Exclude this session's JSONL.

    3. Read the most recent PREVIOUS session JSONL file (the second-newest, or newest
       that is not the current session). These files can be large — use a Python script
       to parse efficiently:

       python3 -c "
       import json, sys, re
       from collections import Counter, defaultdict

       session_file = sys.argv[1]
       user_requests = []
       files_edited = set()
       files_written = set()
       files_read = set()
       bash_commands = []
       ticket_keys = set()
       tool_counts = Counter()

       with open(session_file) as f:
           for line in f:
               try:
                   obj = json.loads(line.strip())
                   t = obj.get('type')

                   # Extract user messages
                   if t == 'user':
                       msg = obj.get('message', {}).get('content', '')
                       if isinstance(msg, str) and len(msg) > 10:
                           # Skip system/command messages
                           if not msg.startswith('<local-command') and not msg.startswith('<command'):
                               user_requests.append(msg[:300])
                           # Extract ticket keys from any user message
                           keys = re.findall(r'[A-Z]+-\d+', msg if isinstance(msg, str) else '')
                           ticket_keys.update(keys)

                   # Extract tool usage from assistant messages
                   if t == 'assistant':
                       content = obj.get('message', {}).get('content', [])
                       if isinstance(content, list):
                           for block in content:
                               if isinstance(block, dict) and block.get('type') == 'tool_use':
                                   name = block.get('name', '')
                                   inp = block.get('input', {})
                                   tool_counts[name] += 1

                                   if name == 'Edit':
                                       fp = inp.get('file_path', '')
                                       if fp: files_edited.add(fp)
                                   elif name == 'Write':
                                       fp = inp.get('file_path', '')
                                       if fp: files_written.add(fp)
                                   elif name == 'Read':
                                       fp = inp.get('file_path', '')
                                       if fp: files_read.add(fp)
                                   elif name == 'Bash':
                                       cmd = inp.get('command', '')
                                       if cmd and len(cmd) < 200:
                                           bash_commands.append(cmd)

                                   # Extract ticket keys from tool inputs
                                   for v in inp.values():
                                       if isinstance(v, str):
                                           keys = re.findall(r'[A-Z]+-\d+', v)
                                           ticket_keys.update(keys)
               except:
                   pass

       # Output structured summary
       print('=== SESSION ACTIVITY SUMMARY ===')
       print(f'Session file: {session_file}')
       print()
       print('--- USER REQUESTS ---')
       for i, req in enumerate(user_requests[:10], 1):
           print(f'{i}. {req}')
       print()
       print('--- FILES EDITED ---')
       for f in sorted(files_edited):
           print(f'  - {f}')
       print()
       print('--- FILES CREATED ---')
       for f in sorted(files_written):
           print(f'  - {f}')
       print()
       print('--- KEY BASH COMMANDS ---')
       for cmd in bash_commands[:15]:
           print(f'  $ {cmd}')
       print()
       print('--- TICKET KEYS REFERENCED ---')
       for k in sorted(ticket_keys):
           print(f'  - {k}')
       print()
       print('--- TOOL USAGE ---')
       for name, count in tool_counts.most_common(10):
           print(f'  {name}: {count}')
       " "$SESSION_FILE"

    4. If the previous session is older than 48 hours, also check the session before that
       (up to 2 previous sessions max). Use the file modification time to judge recency.

    5. Return the structured activity summary. Focus on:
       - What the user asked to do (user requests)
       - What files were actually changed (Edit/Write tool calls)
       - Which JIRA tickets were referenced
       - Key bash commands (especially git, dotnet, npm commands)

    ## Important
    - Do NOT read the current session file — it only contains this /my-work invocation
    - Keep the output concise — this feeds into a standup generator
    - If no previous sessions are found, return "No previous session activity found"
```

### Phase 3: Compile Dashboard

**Agent: Dashboard Compiler**
```
Agent tool call:
  model: "haiku"
  subagent_type: "general-purpose"
  prompt: |
    Compile a formatted developer dashboard from ticket and branch data.

    ## Input Data
    <inject: ticket list from Phase 1, branch map from Phase 2>

    ## Dashboard Sections
    - **In Progress**: status "In Progress" or "In Review" — key, title, priority, branch, last commit date
    - **Ready for Dev**: status "To Do" — key, title, priority, story points
    - **Blocked**: blocked status or "is blocked by" links — key, title, blocking issue
    - **Recently Completed** (--week only): tickets completed last 7 days
    - **Unmatched Local Branches**: branches not matching any active ticket

    ## Format Rules
    - Markdown tables; Quick Summary table at top; highlight blockers prominently
    - Show branch name and push status when available; full descriptions if --verbose

    Return the formatted dashboard markdown.
```

### Phase 4: Generate Standup (only with `--standup`)

**Agent: Standup Writer**
```
Agent tool call:
  model: "sonnet"
  subagent_type: "general-purpose"
  prompt: |
    Generate a concise, human-sounding standup update for the developer.

    ## Context
    <inject: full ticket and branch data from Phases 1-3>
    <inject: session activity summary from Phase 2b>

    ## Priority signals

    **Yesterday** (strongest first):
    1. Session activity (Phase 2b) — files edited, user requests → describe concrete work
    2. Git commits (Phase 2) — recent commits
    3. Ticket status (Phase 1) — fallback only

    **Today**: "To Do" next-priority tickets; "In Progress" tickets with remaining work.
    **Blockers**: Blocked status, "is blocked by" links, or issues blocking progress in session activity.

    ## Output Format
    **Yesterday:** - <brief description, ticket key>
    **Today:** - <brief description, ticket key>
    **Blockers:** - <blocker> (or "None")

    Keep each bullet 1-2 sentences. Sound like a human. Include JIRA ticket keys.
    Prefer concrete descriptions from session activity over vague status updates.
```

## Error Recovery

**Tracker not connected:** Check `vloop.json > tracker.type`. For `jira`: configure mcp.json with Atlassian credentials, authenticate, verify with `mcp__atlassian__atlassianUserInfo` (see `docs/INSTALLATION.md#mcp-atlassian-setup`). For `github`: `gh auth login`. For `azure-devops`: `az login`. For `none`: ensure `planning/*/brief.md` files exist.

**No tickets assigned:** Check sprint assignment in JIRA directly, or run `--week` for a broader window.

**Not a git repo:** Navigate to your project root before running `/my-work`. Branch columns will be empty otherwise.

## Output Sketch

```markdown
## My Work Dashboard
### Quick Summary
| Metric | Count | | In Progress | 2 | | Ready for Dev | 3 | | Blocked | 1 |

### In Progress
| Ticket | Title | Priority | Branch | Last Commit | Pushed |
| PROJ-3504 | Deal Status Validation | High | feat/PROJ-3504/deal-status | 2h ago | Yes |

### Standup Update (--standup)
**Yesterday:** Implemented deal status validation for PROJ-3504, edited DealMapper.cs, added 14 unit tests.
**Today:** Finish fix for PROJ-3510 and push for review.
**Blockers:** PROJ-3515 waiting on API credentials (PROJ-3490).
```

## Integration

- Reads from **plan** planning documents when available
- Feeds into `/status` for per-ticket deep dive
- Standup output can be pasted directly into team standup channels
- Run `/my-work` before starting a session to orient your day
