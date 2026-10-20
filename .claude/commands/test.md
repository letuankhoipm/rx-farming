---
description: Create unit tests, contract tests, verify build, generate e2e curl scripts
argument-hint: <target> [--unit] [--e2e] [--contract] [--verbose] [--dry-run] [--help] [--model <cheap|mid|top>] [--sequential]
allowed-tools: Bash(git:*), Bash(dotnet:*), Bash(npm:*)
---

# 🧪 Test Command

Create comprehensive tests: unit tests, build verification, and e2e curl scripts.

## Usage

```bash
/test src/Services/DealService.cs    # Test specific file
/test src/Controllers/               # Test directory
/test PROJ-3276                      # Test ticket implementation
/test --unit                         # Only unit tests
/test --e2e                          # Only e2e scripts
/test --dry-run                      # Preview without creating files
```

## Flags

| Flag | Description |
|------|-------------|
| `--help` | Display this help documentation |
| `--unit` | Only create unit tests, skip e2e scripts |
| `--e2e` | Only create e2e curl scripts, skip unit tests |
| `--verbose` | Show detailed analysis and test generation |
| `--dry-run` | Preview test cases without creating files |
| `--coverage` | Run coverage report after tests |
| `--sync-state` | Persist test progress to `.github/copilot/workflow-state/<ticket>.json` |
| `--model <tier>` | Override default model (`cheap`/`mid`/`top`; `haiku`/`sonnet`/`opus` also accepted) for all phases |
| `--contract` | Generate contract tests from `planning/<ticket-id>/contracts/` |
| `--sequential` | Disable parallel agent execution |

## Model Routing

| Phase | Default Model | Purpose |
|-------|--------------|---------|
| Phase 1: Build Verification | haiku | Run build commands |
| Phase 2: Analyze Code | haiku | Identify methods to test |
| Phase 3: Create Unit Tests | sonnet | Generate test code |
| Phase 4: Run Tests | haiku | Execute test commands |
| Phase 5: Generate E2E | sonnet | Create curl scripts |

**All phases run as subagents** with explicit `model` parameter for automatic cost optimization.

## Safety Guard

> **MANDATORY: Follows [Safety Guard Protocol](../SAFETY-GUARD.md)**

Creating test files goes through Claude Code's own permission prompt — no extra confirmation block ([confirmation channels](../SAFETY-GUARD.md#confirmation-channel--cheapest-first)). Analyzing code, running existing tests, and `--dry-run` mode do not require confirmation.

## Workflow

### Phase 1: Build Verification

Run `<toolchain.build>` — resolution: `vloop.json > toolchain.build` → auto-detect → ask. Examples: `dotnet build --no-restore` · `npm run build` · `go build ./...` · `pytest --co -q` (collect-only).

If build fails, report errors and suggest fixes before proceeding.

### Phase 2: Analyze Code to Test

```
Agent tool call:
  subagent_type: "explore"
  prompt: |
    Analyze code to identify what needs testing for <target>:
    1. Find all public methods in target files
    2. Assess method complexity (Low/Medium/High)
    3. Count required test cases per method (success, error, edge cases)
    4. Check existing test coverage if test files already exist
    5. Identify dependencies to mock

    Return:
    - files_to_test: [{file, type, current_coverage, priority}]
    - methods: [{name, complexity, test_cases_needed, dependencies_to_mock}]
    - project_type: detected stack (.NET, Node.js, Python, Go, Java, …)
    - test_framework: xunit/nunit/jest/vitest/pytest/go-test/junit (or from vloop.json > testFramework)
```

### Phase 3: Create Unit Tests

#### .NET Unit Test Template
```csharp
using FluentAssertions;
using Moq;
using Xunit;

namespace Tests.Unit.Services;

public class {ClassName}Tests
{
    private readonly Mock<ILogger<{ClassName}>> _loggerMock;
    private readonly Mock<I{Dependency}> _dependencyMock;
    private readonly {ClassName} _sut;

    public {ClassName}Tests()
    {
        _loggerMock = new Mock<ILogger<{ClassName}>>();
        _dependencyMock = new Mock<I{Dependency}>();
        _sut = new {ClassName}(_loggerMock.Object, _dependencyMock.Object);
    }

    [Fact]
    public async Task MethodName_WhenValidInput_ShouldReturnExpectedResult()
    {
        // Arrange
        var input = new InputDto { Id = "test-id" };
        _dependencyMock
            .Setup(x => x.GetAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ExpectedResult());

        // Act
        var result = await _sut.MethodName(input, CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.Id.Should().Be("test-id");
        _dependencyMock.Verify(x => x.GetAsync("test-id", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task MethodName_WhenNotFound_ShouldReturnNull()
    {
        // Arrange
        _dependencyMock
            .Setup(x => x.GetAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((ExpectedResult?)null);

        // Act
        var result = await _sut.MethodName(new InputDto { Id = "not-found" }, CancellationToken.None);

        // Assert
        result.Should().BeNull();
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" ")]
    public async Task MethodName_WhenInvalidInput_ShouldThrowValidationException(string? invalidId)
    {
        // Arrange
        var input = new InputDto { Id = invalidId };

        // Act
        var act = () => _sut.MethodName(input, CancellationToken.None);

        // Assert
        await act.Should().ThrowAsync<ValidationException>();
    }
}
```

#### Node.js Unit Test Template
```typescript
import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { {ClassName} } from '../{ClassName}';

describe('{ClassName}', () => {
  let sut: {ClassName};
  let mockDependency: jest.Mocked<{Dependency}>;

  beforeEach(() => {
    mockDependency = {
      get: jest.fn(),
      save: jest.fn(),
    };
    sut = new {ClassName}(mockDependency);
  });

  describe('methodName', () => {
    it('should return expected result when valid input', async () => {
      const input = { id: 'test-id' };
      mockDependency.get.mockResolvedValue({ id: 'test-id', status: 'active' });
      const result = await sut.methodName(input);
      expect(result).toBeDefined();
      expect(result.id).toBe('test-id');
      expect(mockDependency.get).toHaveBeenCalledWith('test-id');
    });

    it('should return null when not found', async () => {
      mockDependency.get.mockResolvedValue(null);
      const result = await sut.methodName({ id: 'not-found' });
      expect(result).toBeNull();
    });

    it.each([null, '', ' '])('should throw when id is %s', async (invalidId) => {
      await expect(sut.methodName({ id: invalidId })).rejects.toThrow(ValidationError);
    });
  });
});
```

#### Parallel Test Generation

When testing multiple independent classes, spawn parallel sonnet agents in a single message:

```
Agent tool calls (parallel):
  model: "sonnet"
  subagent_type: "general-purpose"
  prompt: |
    Generate unit tests for <ClassName> in <file-path>.
    <inject: Phase 2 analysis, method list, dependencies to mock>
    Use the framework from Phase 2 analysis (xUnit/Jest/pytest/go test/JUnit/…). Follow AAA (Arrange-Act-Assert).
    Other stacks: use the framework configured in vloop.json > testFramework or the stack's default (pytest, go test, JUnit).
    Cover: happy path, not found, validation errors, null input, exceptions.
    IMPORTANT: Present test code for Safety Guard confirmation before creating.
```

- **Agent A** (sonnet): Generate tests for ServiceA
- **Agent B** (sonnet): Generate tests for ServiceB
- **Agent C** (sonnet): Generate tests for ControllerA

When `--sequential` is used, generate tests one class at a time.

### Contract Tests (`--contract`)

Reads every file in `planning/<ticket-id>/contracts/`. For each contract file, one sonnet agent generates tests in a parallel wave (one agent per file when multiple contracts exist).

**Per endpoint, generate tests asserting:**
- Status codes match every entry in the contract's response table (200, 201, 4xx, 5xx)
- Response body shape: all field names present, correct types
- Error envelope shape (`error`, `message` fields) for 4xx/5xx cases
- Validation rules: each field-level constraint in the Validation Rules table → one bad-input test case

**Naming convention:** `Contract_<ApiName>_<Endpoint>_<Case>` — filterable in CI with `--filter Contract_`.

**Project-type mapping** (resolve via AGENTS.md Project Adapters; examples below):

| Stack | Framework | Runner |
|-------|-----------|--------|
| .NET | xUnit + `WebApplicationFactory` | `dotnet test --filter Contract_` |
| Node.js | Jest + supertest | `npx jest --testNamePattern="^Contract_"` |
| Python | pytest + httpx/requests | `pytest -k "contract_"` |
| Go | standard `net/http/httptest` | `go test ./... -run Contract_` |

**Example — .NET (xUnit + WebApplicationFactory):**
```csharp
public class Contract_Deals_GetById : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;
    public Contract_Deals_GetById(WebApplicationFactory<Program> factory)
        => _client = factory.CreateClient();

    [Fact] public async Task Contract_Deals_GetById_200_ReturnsShape()
    { var r = await _client.GetAsync("/api/v1/deals/123");
      r.StatusCode.Should().Be(HttpStatusCode.OK);
      var body = await r.Content.ReadFromJsonAsync<JsonElement>();
      body.GetProperty("id").GetString().Should().NotBeNullOrEmpty();
      body.GetProperty("status").GetString().Should().NotBeNullOrEmpty(); }

    [Fact] public async Task Contract_Deals_GetById_404_ErrorEnvelope()
    { var r = await _client.GetAsync("/api/v1/deals/does-not-exist");
      r.StatusCode.Should().Be(HttpStatusCode.NotFound);
      var body = await r.Content.ReadFromJsonAsync<JsonElement>();
      body.GetProperty("error").GetString().Should().NotBeNullOrEmpty();
      body.GetProperty("message").GetString().Should().NotBeNullOrEmpty(); }
}
```

**Example — Node.js (Jest + supertest):**
```typescript
describe('Contract_Deals_GetById', () => {
  it('Contract_Deals_GetById_200_ReturnsShape', async () => {
    const res = await request(app).get('/api/v1/deals/123').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(typeof res.body.id).toBe('string');
    expect(typeof res.body.status).toBe('string');
  });
  it('Contract_Deals_GetById_404_ErrorEnvelope', async () => {
    const res = await request(app).get('/api/v1/deals/does-not-exist').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(404);
    expect(typeof res.body.error).toBe('string');
    expect(typeof res.body.message).toBe('string');
  });
});
```

**Agent spawn pattern (parallel wave when multiple contracts):**
```
Agent tool calls (parallel, one per contract file):
  model: "sonnet"
  subagent_type: "general-purpose"
  prompt: |
    Read planning/<ticket-id>/contracts/<api-name>.md.
    Generate Contract_ tests for every endpoint per the contract's response table,
    body schema, error envelope, and validation rules.
    Use the contract test framework for the detected project type (resolve per AGENTS.md Project Adapters).
    Name each test Contract_<ApiName>_<Endpoint>_<Case>.
    IMPORTANT: Present test code for Safety Guard confirmation before creating.
```

**Failure semantics:** A failing `Contract_*` test means contract drift — the implementation no longer matches what both parties agreed.

- Router: **implementation is wrong** → run `/fix` to align code to the contract.
- Router: **contract intentionally changed** → update the contract file first (both parties re-agree, bump version), then regenerate tests with `/test --contract`. Never edit the test to match drifted code.
- Cross-agent integration pass-rate target: **≥ 95%** of `Contract_*` tests must pass before a PR is raised.

> **Boundaries without a contract file:** contract tests only cover seams that have a `contracts/` entry. For seams that don't (API response shape ↔ consumer type, route ↔ link, state-map ↔ status writes, endpoint ↔ caller), apply `skills/integration-coherence/SKILL.md` — cross-compare both sides rather than checking each in isolation. A green build does not prove a seam holds.

### Phase 4: Run Tests

```
Agent tool call:
  subagent_type: "scout"   # pinned haiku, gathering-only tools
  prompt: |
    Run the project's test and coverage commands (resolve per AGENTS.md Project Adapters).
    Examples: dotnet test --verbosity normal --collect:"XPlat Code Coverage" · npm test -- --coverage · pytest --cov · go test ./... -cover
    Return: pass/fail counts, coverage %, failing test names.
```

### Phase 5: Generate E2E Curl Scripts

Output: `e2e/<ticket-id>/test-api.sh`

```bash
#!/bin/bash
# E2E Test Script for <TICKET-ID> — Usage: ./test-api.sh [BASE_URL]
set -e
BASE_URL="${1:-http://localhost:5000}"
AUTH_TOKEN="${AUTH_TOKEN:-your-token-here}"
PASSED=0; FAILED=0

test_endpoint() {
  local name="$1" method="$2" endpoint="$3" expected="$4" data="$5"
  # curl with -w "\n%{http_code}", compare status, increment PASSED/FAILED
}

test_endpoint "Health"             "GET"    "/health"              200
test_endpoint "Get by ID"          "GET"    "/api/v1/resource/123" 200
test_endpoint "Get not found"      "GET"    "/api/v1/resource/x"   404
test_endpoint "Create"             "POST"   "/api/v1/resource"     201 '{"name":"test"}'
test_endpoint "Create - invalid"   "POST"   "/api/v1/resource"     400 '{"name":""}'
test_endpoint "Update"             "PUT"    "/api/v1/resource/123" 200 '{"name":"updated"}'
test_endpoint "Delete"             "DELETE" "/api/v1/resource/123" 204

echo "Results: $PASSED passed, $FAILED failed"
[ $FAILED -gt 0 ] && exit 1 || exit 0
```

### Phase 6: Output Summary

```markdown
## Test Complete: <target>
| Metric          | Before | After | Change |
|-----------------|--------|-------|--------|
| Test Count      | 12     | 24    | +12    |
| Line Coverage   | 45%    | 78%   | +33%   |
| Branch Coverage | 40%    | 72%   | +32%   |

Files created: tests/Unit/Services/{ClassName}Tests.cs, e2e/<ticket-id>/test-api.sh
Build: passing | Tests: passing
```

## Sync-State Manifest (`--sync-state`)

1. Sets `phase = "testing"` in `.github/copilot/workflow-state/<ticket>.json`.
2. Stores metrics under `checks.tests` (pass/fail counts, coverage deltas, failing test names).
3. Adds files to `.github/copilot/generated-files.json` and mirrors to `.claude/generated-files.json` if available.
4. Notes failures in `notes[]` so `/status` highlights next actions.

See [docs/COPILOT-SYNC.md](../docs/COPILOT-SYNC.md) for schema guidance.

## Error Recovery

### Build Fails Before Testing

Report errors in a table (file/line/error). Prompt user to run `/fix --build`, then retry `/test`.

```bash
<toolchain.build>   # resolved per AGENTS.md Project Adapters — view detailed errors
```

### No Implementation Found

Prompt: run `/implement <ticket-id>` first, or adjust the target path.

### Tests Fail After Creation

Report failing tests with reason and suggestion. Re-run a single test:
```bash
# Examples — use the resolved toolchain.test command with a filter flag:
dotnet test --filter "FullyQualifiedName~TestName"
npm test -- --testNamePattern="test name"
pytest -k "test_name"
go test ./... -run TestName
```

### Missing Dependencies

```bash
# .NET
dotnet add package xunit xunit.runner.visualstudio Moq FluentAssertions

# Node.js
npm install --save-dev jest @types/jest ts-jest
```

## Test Case Categories

**Must cover:** happy path, not found/empty, validation errors, null/empty input, exception handling.
**Should cover:** timeouts, concurrent access, edge cases (max/min), authorization failures.
**Nice to have:** performance benchmarks, load/stress testing scripts.

## Integration

Works with `/implement` output; creates tests for `/optimize` to improve; e2e scripts run in `/verify`.
