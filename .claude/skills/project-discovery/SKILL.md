---
name: project-discovery
description: "Keyloop projects: find information across workspace repos and Confluence ('what does X do', 'how is Y implemented', 'find docs about Z', 'which projects use X') and the architecture, dependencies and conventions of Keyloop services such as bmw-leads-management, Genesis, AutoTrader and core-unifieddatamodel."
---

# Project Discovery Skill

Find comprehensive project information by searching workspace repositories and Confluence.

## When to Use

Automatically invoked when:
- Understanding a project's structure or purpose
- Looking for existing patterns or implementations
- Searching for technical documentation
- Finding related projects or dependencies
- Understanding team conventions

## Information Sources

### 1. Workspace Repositories

Search these locations in each repository:

| Location | Content Type |
|----------|--------------|
| `CLAUDE.md` | AI-specific context, commands, architecture |
| `README.md` | Project overview, setup, usage |
| `docs/` | Technical documentation, ADRs, guides |
| `planning/` | Technical designs, ticket analysis |
| `.editorconfig` | Code style conventions |
| `Directory.Build.props` | .NET project configuration |
| `package.json` | Node.js project configuration |
| `release-please-config.json` | Versioning and changelog |
| `serverless.yml` | Serverless configuration |
| `helm/` | Kubernetes deployment |

### 2. Confluence (MCP only — acli has no search)

`acli confluence` exposes only `page view`, `blog`, and `space`; there is **no search
command**, so the CLI-first rule does not apply to Confluence discovery. Search via MCP,
then optionally fetch a known page id with `acli confluence page view <id> --json`.

**MCP Atlassian:**
```
mcp__atlassian__searchConfluenceUsingCql:
  cql: "text ~ '<project-name> OR <keywords>'"
```

Search for:
- Project documentation spaces
- Architecture Decision Records (ADRs)
- Technical design documents
- Runbooks and playbooks
- API specifications
- Onboarding guides

## Workspace Repository Index

### .NET Projects (C#)

| Project | Path | Description |
|---------|------|-------------|
| bmw-leads-management-service | `bmw-leads-management-service/` | BMW Leads Management API |
| Genesis UK Enquiry Service | `Genesis/` | Genesis UK enquiry processing |
| AutoTrader UK Enquiry Service | `AutoTrade/` | AutoTrader UK integration |
| Keyloop Leads SDK | `lead_management_keyloopleads-enquiry-service-sdk/` | Shared SDK |
| JLR Lead Adapter | `JLR/jlr-lead-adapter/` | JLR integration |

### Node.js/TypeScript Projects

| Project | Path | Description |
|---------|------|-------------|
| app-registry | `app-registry/` | Central product catalog API |
| core-unifieddatamodel | `core-unifieddatamodel/` | Data modeling with NuGet generation |

### Configuration/Infrastructure

| Project | Path | Description |
|---------|------|-------------|
| platform-digital-integration-hub-configuration | `platform-digital-integration-hub-configuration/` | DIH JSONata mappers |
| core-master-data | `core-master-data/` | Master data definitions |

## Discovery Workflow

### Step 1: Identify Project Type

```
.NET Detection:
- *.sln file → .NET solution
- *.csproj → C# project
- Directory.Build.props → Central config

Node.js Detection:
- package.json → Node.js project
- Check "engines" for version
```

### Step 2: Read Context Files

Priority order:
1. `CLAUDE.md` - AI-relevant context
2. `README.md` - Overview
3. `docs/` - Documentation
4. Project configs

### Step 3: Search Confluence (MCP — acli has no search command)

```bash
# Search: MCP only
mcp__atlassian__searchConfluenceUsingCql:
  cql: "text ~ '<project-name> architecture'"
mcp__atlassian__getConfluencePage:
  pageId: "<found-page-id>"

# Once you have an id, acli can fetch the page more cheaply than MCP:
acli confluence page view <page-id> --json
```

### Step 4: Cross-Reference

- Link JIRA tickets to designs
- Connect Confluence docs to code
- Identify dependencies

## Usage Examples

### Find Project Overview
```
Question: What is bmw-leads-management-service?

Actions:
1. Read bmw-leads-management-service/README.md
2. Read bmw-leads-management-service/CLAUDE.md
3. Search Confluence: "BMW Leads Management"
4. Return consolidated overview
```

### Find Implementation Patterns
```
Question: How do we implement API clients?

Actions:
1. Search for *Client.cs files
2. Read existing implementations
3. Check CLAUDE.md for patterns
4. Return pattern documentation
```

### Find Related Projects
```
Question: What uses the Keyloop Leads SDK?

Actions:
1. Search *.csproj for SDK reference
2. List dependent projects
3. Read SDK README
4. Return dependency map
```

## Output Format

```markdown
## Project: <Name>

### Overview
<Brief description>

### Tech Stack
- Runtime: .NET 8 / Node.js 22
- Framework: ASP.NET Core / Express
- Testing: xUnit / Jest

### Key Documentation
- [README](path/to/README.md)
- [Confluence: Architecture](url)
- [Technical Design](planning/...)

### Related Projects
- <Project A> - Description
- <Project B> - Description

### Quick Commands
- Build: `dotnet build` / `npm run build`
- Test: `dotnet test` / `npm test`
```
