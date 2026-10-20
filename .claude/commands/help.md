---
description: Display help documentation for all VLoop commands
argument-hint: [command-name] [--model <cheap|mid|top>]
allowed-tools: Read
---

# 📚 VLoop Help & Documentation

Display comprehensive help documentation for all available VLoop commands and workflows.

## Usage

```bash
/help                    # Show all available commands
/help plan        # Help for specific command
/help --list             # List all commands with descriptions
/help --workflow         # Show recommended workflow
/help --glossary         # Show common terms and acronyms
```

## Available Commands

### 📋 Planning & Analysis

| Command | Purpose | Usage |
|---------|---------|-------|
| **`/plan`** | Plan and analyze a ticket | `/plan <TICKET-ID>` |
| **`/clarify`** | Resolve open questions interactively | `/clarify <TICKET-ID>` |
| **`/analyze`** | Consistency-check requirements↔design↔tasks | `/analyze <TICKET-ID>` |
| **`/agent`** | Switch to specialized agent role | `/agent analyst` |
| **`/help`** | Show help and documentation | `/help plan` |

### 💻 Implementation

| Command | Purpose | Usage |
|---------|---------|-------|
| **`/implement`** | Implement code from design | `/implement <TICKET-ID>` |
| **`/test`** | Create unit tests and e2e scripts | `/test src/Services/` |
| **`/test-cases`** | Generate QA test-case docs from `/plan` output | `/test-cases <TICKET-ID>` |
| **`/zephyr-link`** | Create Zephyr Scale test cases for implemented tests (Keyloop PLATFORM) | `/zephyr-link --create` |
| **`/optimize`** | Optimize code quality | `/optimize src/` |
| **`/fix`** | Detect and fix errors | `/fix --build` |

### 🔍 Review & Verification

| Command | Purpose | Usage |
|---------|---------|-------|
| **`/review`** | Review local changes (default) or a remote PR (`--pr`), with inline comments | `/review --staged` · `/review --pr 123` |
| **`/verify`** | Verify implementation → PASS/FAIL verdict | `/verify <TICKET-ID>` |
| **`/ship`** | Branch, commit, push, PR (requires verify PASS) | `/ship <TICKET-ID>` |
| **`/council`** | Multi-perspective decision harness on an ad-hoc question | `/council "should we use a queue here?"` |

### 📊 Reporting & Status

| Command | Purpose | Usage |
|---------|---------|-------|
| **`/status`** | Show workflow status | `/status <TICKET-ID>` |
| **`/my-work`** | Daily task dashboard + standup | `/my-work --standup` |
| **`/monitor`** | Services / PRs / quality dashboard | `/monitor --me` |
| **`/report`** | Generate reports | `/report --coverage` |
| **`/clean`** | Clean up generated files | `/clean <TICKET-ID>` |

### 🔗 Orchestration

| Command | Purpose | Usage |
|---------|---------|-------|
| **`/pipeline`** | Chain commands in sequence | `/pipeline plan,implement,test <TICKET-ID>` |
| **`/pipeline --loop`** | Bounded self-verify loop (whitelisted task types) | `/pipeline --loop <TICKET-ID>` |
| **`/to-speckit`** | Convert past `planning/` tickets to Spec Kit native layout | `/to-speckit --all` |

### 🔖 Session Continuity

| Command | Purpose | Usage |
|---------|---------|-------|
| **`/bookmark`** | Save/resume a named restore point for long sessions | `/bookmark auth-refactor` · `/bookmark --resume auth-refactor` |

---

## 📖 Complete Workflow

### Phase 1: Plan
```bash
/plan <TICKET-ID>              # Analyze ticket and create design
/plan <TICKET-ID> --verbose    # Detailed planning output
```

### Phase 2: Implement
```bash
/implement <TICKET-ID>                # Implement from technical design
/implement <TICKET-ID> --dry-run      # Preview implementation
```

### Phase 3: Test
```bash
/test src/Services/DealService.cs   # Create tests
/test --coverage                    # Check coverage
```

### Phase 4: Optimize
```bash
/optimize src/Services/             # Improve code quality
/optimize --tests-only              # Only improve tests
```

### Phase 5: Review
```bash
/review --staged                    # Review staged changes
/review --security                  # Security-focused review
```

### Phase 6: Verify
```bash
/verify <TICKET-ID>            # Final verification
/verify <TICKET-ID> --dry-run  # Preview verification
```

### Phase 7: Report & Status
```bash
/status <TICKET-ID>                   # Check status
/report --all                       # Generate full report
```

### Phase 8: Cleanup
```bash
/clean <TICKET-ID>                    # Clean temporary files
```

---

## 🎯 Common Workflows

### Fix Build Errors
```bash
/fix --build                        # Identify build errors
# Follow recommendations, then
/review --staged                    # Review fixes
/verify <TICKET-ID>            # Verify all issues resolved
```

### Add Tests to Existing Code
```bash
/test src/Services/                 # Generate tests
/optimize --tests-only              # Improve tests
/verify <TICKET-ID>            # Verify coverage
```

### Code Review Before Commit
```bash
/review --staged                    # Review staged files
/fix --lint                         # Fix any issues
/test --unit                        # Verify tests pass
/verify <TICKET-ID>            # Final verification
```

---

## 🚀 Quick Start

1. **Start a new task:**
   ```bash
   /plan <TICKET-ID>
   ```

2. **Implement the design:**
   ```bash
   /implement <TICKET-ID>
   ```

3. **Add tests:**
   ```bash
   /test src/
   ```

4. **Review and verify:**
   ```bash
   /review --staged
   /verify <TICKET-ID>
   ```

5. **Done!** ✨

---

## 🎨 Using Agent Roles

Switch to specialized agents for focused work:

```bash
/agent analyst     # Analyze requirements
/agent architect   # Design systems
/agent developer   # Implement code
/agent reviewer    # Review code
/agent tester      # Test automation
/agent devops      # CI/CD setup
```

---

## 📚 Glossary

| Term | Meaning |
|------|---------|
| **Ticket prefix** | Your tracker's project key (e.g. PROJ, DEVOPS, ABC) — precedes the ticket number in IDs like `PROJ-42` |
| **PR** | Pull Request |
| **ADR** | Architecture Decision Record |
| **CI/CD** | Continuous Integration / Continuous Deployment |
| **DRY** | Don't Repeat Yourself |
| **SOLID** | Software design principles |

---

## ⚡ Common Flags (Available on Most Commands)

| Flag | Description |
|------|-------------|
| `--help` | Display command help and examples |
| `--dry-run` | Preview changes without applying |
| `--verbose` | Show detailed progress |
| `--force` | Override checks and proceed |
| `--model <tier>` | Override default model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) |

**`--council [--debate]`** — available on `/plan`, `/review`, `/optimize`, `/fix`. Escalates that command's confidence-gate decision to a bounded multi-lens council (3-5 expert positions → optional debate round → neutral synthesis preserving dissent) instead of deciding alone. See `/council --help` and `skills/council/SKILL.md`.

## Model Routing
| Phase | Default Model | Purpose |
|-------|--------------|---------|
| All phases | haiku | Display help content |

---

## 🔗 Get Help for Specific Commands

```bash
/help                       # Show all commands
/help plan           # Planning help
/help implement             # Implementation help
/help test                  # Testing help
/help test-cases            # Test-case doc generation help
/help optimize              # Optimization help
/help review                # Review help
/help verify         # Verification help
/help status                # Status help
/help report                # Reporting help
/help clean                 # Cleanup help
/help agent                 # Agent help
```

---

## 📞 Troubleshooting

**Command not found?**
- Make sure you're using the correct prefix: `/`
- Commands are case-sensitive: `/plan` not `/PlanTicket`

**Need more details?**
- Add `--verbose` flag to any command
- Use `--dry-run` to preview changes first

**Want to learn more?**
- Each command has detailed documentation in its `--help`
- Scroll down in command output for examples and workflows

---

**Last Updated**: 2026-07-22
**VLoop Version**: 0.14.0
