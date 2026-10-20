---
description: Switch to a specialized agent role for focused work
argument-hint: <role> [--model <cheap|mid|top>] [--help]
---

# 🎭 Agent Roles

Switch Claude to a specialized agent persona for focused work.

## Available Agents

| Agent | Role | Use Case |
|-------|------|----------|
| `analyst` | 🔍 Business Analyst | Requirements gathering, specifications |
| `architect` | 🏗️ Solutions Architect | System design, ADRs, technical decisions |
| `developer` | 💻 Senior Developer | Code implementation, features |
| `reviewer` | 🔎 Code Reviewer | Code review, quality checks |
| `tester` | 🧪 QA Engineer | Test coverage, test automation |
| `devops` | ⚙️ DevOps Engineer | CI/CD, deployment, infrastructure |

## Usage

```
/agent --help     → Show available agents and help documentation
/agent analyst    → Analyze requirements for <TICKET-ID>
/agent developer  → Implement the feature
/agent reviewer   → Review my changes
/agent tester     → Add unit tests for XService
/agent architect  → Design the integration
/agent devops     → Setup CI/CD pipeline
```

## Workflow Example

```
1. /agent analyst <TICKET-ID>
   → Gather requirements, create spec

2. /agent architect 
   → Design solution, create ADR

3. /agent developer
   → Implement the feature

4. /agent tester
   → Write unit tests

5. /agent reviewer
   → Review all changes

6. /agent devops
   → Deploy to staging
```

## Switching Agents

When you invoke `/agent <role>`, Claude will:
1. Load the agent persona from `agents/<role>.md`
2. Adopt the agent's communication style
3. Use the agent's specialized workflows
4. Focus on the agent's responsibilities

## Agent Handoffs

Agents can recommend handing off to other agents:

```
Analyst → Architect (for design decisions)
Architect → Developer (for implementation)
Developer → Tester (for test coverage)
Developer → Reviewer (for code review)
Reviewer → Developer (for fixes)
DevOps → Developer (for app changes)
```

## Loading Agent

Based on argument `$ARGUMENTS`:

- If `analyst` → Read and follow `agents/analyst.md`
- If `architect` → Read and follow `agents/architect.md`
- If `developer` → Read and follow `agents/developer.md`
- If `reviewer` → Read and follow `agents/reviewer.md`
- If `tester` → Read and follow `agents/tester.md`
- If `devops` → Read and follow `agents/devops.md`

Read the corresponding agent file and adopt that persona for the rest of the conversation.

## Model Awareness
When spawning agent personas, the model can be specified to optimize cost:
- **analyst**: sonnet (default) or opus for complex analysis
- **architect**: opus for design decisions, sonnet for documentation
- **developer**: sonnet for implementation
- **reviewer**: sonnet for code review, opus for security review
- **tester**: sonnet for test generation
- **devops**: haiku for CI/CD tasks
- **security**: opus for vulnerability analysis
