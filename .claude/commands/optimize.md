---
description: Optimize code quality and add/improve unit tests
argument-hint: [path] [--dry-run] [--verbose] [--tests-only] [--refactor-only] [--model <cheap|mid|top>] [--council] [--debate] [--help]
allowed-tools: Bash(git:*), Bash(dotnet:*), Bash(npm:*)
---

# Optimize Code

Optimize code quality, improve readability, enhance performance, and add/improve unit tests.

## Usage

```bash
/optimize                               # Optimize recently modified files
/optimize src/Services/                 # Optimize specific directory
/optimize src/Services/DealService.cs   # Optimize specific file
/optimize --tests-only                  # Only improve tests
/optimize --refactor-only               # Only refactor code, no tests
/optimize --dry-run                     # Preview optimizations
/optimize --verbose                     # Detailed output
/optimize --help                        # Show help documentation
```

## Flags

| Flag | Description |
|------|-------------|
| `--help` | Display this help documentation |
| `--dry-run` | Preview optimizations without applying changes |
| `--verbose` | Show detailed analysis and decision explanations |
| `--tests-only` | Focus only on adding/improving unit tests |
| `--refactor-only` | Focus only on code refactoring, skip tests |
| `--coverage` | Include coverage analysis in report |
| `--model <tier>` | Override default model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) |

## Model Routing
| Phase | Default Model | Purpose |
|-------|--------------|---------|
| Static analysis | haiku | Identify code smells |
| Refactoring | sonnet | Code restructuring |
| Test improvement | sonnet | Enhance test coverage |

**Spawn shape:**

```
Agent tool call:                  # Phase 1 — static analysis
  subagent_type: "scout"          # pinned haiku, gathering-only tools
  prompt: |
    Run static analysis (dotnet build /warnaserror | npm run lint) on <path>.
    Return a digest of code smells only (file, line, smell) — no full output.

Agent tool call:                  # Phase 3 — refactoring (one per approved file group)
  model: "sonnet"
  subagent_type: "general-purpose"
  prompt: <refactor plan for files X..Y from the approved optimization report>
```

## 🛡️ Safety Guard Active

> **⚠️ MANDATORY: This command follows the [Safety Guard Protocol](../SAFETY-GUARD.md)**

**Confirm per the [Safety Guard confirmation channels](../SAFETY-GUARD.md#confirmation-channel--cheapest-first):** routine edits go through Claude Code's own permission prompt (no extra confirmation block); batch or partial approvals use one `AskUserQuestion` tick-list; anything destructive or irreversible is spelled out in plain language first.

**Protected Actions (Require Confirmation):**
- Refactoring code
- Creating new test files
- Modifying existing tests
- Extracting methods/classes
- Applying formatting changes

**Allowed without confirmation:**
- Analyzing code quality (output to chat)
- Running static analysis
- Generating optimization report
- `--dry-run` mode (preview only)

## Phase 0: Confidence Gate (MANDATORY)

Before any action phase: read `skills/confidence-gate/SKILL.md`, state a confidence score (1-10), then pick the execution strategy per `skills/smart-routing/SKILL.md` — 1-4 stop and list the missing data; 5-6 break into smaller validated steps; 9-10 mechanical → delegate to `scout` (haiku). Do not start Phase 1 without stating the score.

**Council escalation (`--council`):** for a high-stakes or multi-faceted decision — or a high-but-contested gate — convene a multi-lens council before acting per `skills/council/SKILL.md` (independent expert positions → neutral synthesis preserving dissent). Add `--debate` for one bounded cross-examination round.

## Scope

If argument provided: Focus on `$ARGUMENTS`
If no argument: Analyze recently modified files

```bash
# Find recently modified files
git diff --name-only HEAD~5
```

## Workflow

### Phase 1: Analyze Code Quality

**Static Analysis** — run `<toolchain.build>` (with warnings-as-errors if supported) and `<toolchain.lint>` (resolution: `vloop.json > toolchain.*` → auto-detect → ask). Examples: `dotnet build /warnaserror` · `npm run lint` · `ruff check .` · `go vet ./...`

**Code Review Checklist:**
- [ ] Code readability
- [ ] Method length (max 20-30 lines)
- [ ] Cyclomatic complexity
- [ ] Naming conventions
- [ ] Magic numbers/strings
- [ ] Duplicate code
- [ ] Error handling completeness
- [ ] Null safety

### Phase 2: Identify Optimizations

```markdown
## Optimization Report

### Code Smells Found
| Location | Issue | Severity | Suggestion |
|----------|-------|----------|------------|
| Service.cs:45 | Long method | Medium | Extract to smaller methods |
| Handler.cs:30 | Magic string | Low | Use constants |

### Performance Concerns
| Location | Issue | Impact | Solution |
|----------|-------|--------|----------|
| Query.cs:20 | N+1 query | High | Use Include() |

### Refactoring Opportunities
- Extract interface for testability
- Apply DRY principle
- Simplify conditionals
```

### Phase 3: Refactor

Apply refactoring patterns:

**Extract Method:**
```csharp
// Before
public void Process()
{
    // 50 lines of validation
    // 30 lines of processing
}

// After
public void Process()
{
    ValidateInput();
    ProcessData();
}
```

**Remove Magic Values:**
```csharp
// Before
if (status == "completed") { }

// After
if (status == DealStatus.Completed) { }
```

**Improve Naming:**
```csharp
// Before
var x = GetData();

// After
var customerEnquiries = GetCustomerEnquiries();
```

### Phase 4: Unit Tests

**Analyze Test Coverage:**
```bash
# .NET
dotnet test --collect:"XPlat Code Coverage"

# Node.js
npm run test:coverage
```

**Test Strategy:**

| Component | Test Type | Priority |
|-----------|-----------|----------|
| Services | Unit | High |
| Validators | Unit | High |
| Controllers | Integration | Medium |
| Mappers | Unit | Medium |

**Test Patterns:**

```csharp
// .NET xUnit pattern
public class MyServiceTests
{
    private readonly Mock<IDependency> _mockDep;
    private readonly MyService _sut;

    public MyServiceTests()
    {
        _mockDep = new Mock<IDependency>();
        _sut = new MyService(_mockDep.Object);
    }

    [Fact]
    public async Task MethodName_Scenario_ExpectedResult()
    {
        // Arrange
        _mockDep.Setup(x => x.Method()).Returns(expected);

        // Act
        var result = await _sut.MethodName(input);

        // Assert
        result.Should().BeEquivalentTo(expected);
    }

    [Theory]
    [InlineData("input1", "expected1")]
    [InlineData("input2", "expected2")]
    public void MethodName_WithVariousInputs_ReturnsExpected(
        string input, string expected)
    {
        // Test with multiple data sets
    }
}
```

```typescript
// Node.js Jest pattern
describe('MyService', () => {
    let service: MyService;
    let mockDep: jest.Mocked<IDependency>;

    beforeEach(() => {
        mockDep = { method: jest.fn() };
        service = new MyService(mockDep);
    });

    it('should return expected when scenario', async () => {
        // Arrange
        mockDep.method.mockResolvedValue(expected);

        // Act
        const result = await service.methodName(input);

        // Assert
        expect(result).toEqual(expected);
    });
});
```

### Phase 5: Verify Tests Pass

```bash
# .NET
dotnet test

# Node.js
npm test
```

## Test Coverage Goals

| Type | Target | Current |
|------|--------|---------|
| Line coverage | 80% | ? |
| Branch coverage | 70% | ? |
| Critical paths | 100% | ? |

## Output

```markdown
## Optimization Complete

### Refactoring Applied
| Change | Files Affected | Impact |
|--------|---------------|--------|
| Extracted methods | Service.cs | +Readability |
| Added constants | Constants.cs | +Maintainability |

### Tests Added/Updated
| Test File | Tests Added | Coverage Change |
|-----------|-------------|-----------------|
| ServiceTests.cs | 5 | +15% |

### Quality Metrics
| Metric | Before | After |
|--------|--------|-------|
| Test coverage | 60% | 75% |
| Warnings | 5 | 0 |
| Code smells | 3 | 0 |

### Next Steps
Run `/verify <ticket-id>` to verify and commit
```

## Integration

- Follows **implement** command
- Uses project-specific patterns from skills
- Prepares code for **verify**
