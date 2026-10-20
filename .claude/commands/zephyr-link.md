---
description: Create Zephyr Scale test cases for already-implemented tests and link them to Jira
argument-hint: --create [--file <path>] [--method <name>] [--folder <id-or-path>] [--prefix <text>] [--help]
allowed-tools: Read, Edit, Bash(curl:*)
disable-model-invocation: true
---

# Zephyr Link

Create Zephyr Scale test cases for ALREADY-IMPLEMENTED tests, rename the test method to embed the Zephyr ID, and optionally link to Jira issues.

**Prerequisites:** Test code must already be implemented and (ideally) code-reviewed. Manual-trigger only (`disable-model-invocation`) — it writes to Zephyr Scale and renames code, so a human starts it.

## Usage

```bash
/zephyr-link --create                                         # Guided mode — prompts for file/method/folder
/zephyr-link --create --file path/to/Tests.cs --method My_Test_Method
/zephyr-link --create --file path/to/Tests.cs --method My_Test_Method --folder 12345
/zephyr-link --create --file path/to/Tests.cs --method My_Test_Method --prefix "[Smoke] "
/zephyr-link --help
```

## Flags

| Flag | Description |
|------|-------------|
| `--create` | Create a Zephyr test case for an already-implemented test method (**required**) |
| `--file <path>` | Path to the test file (prompted if omitted) |
| `--method <name>` | Test method name (prompted if omitted) |
| `--folder <id-or-path>` | Zephyr folder ID or path like `TenancyManagement/Stores/POST` (prompted if omitted) |
| `--prefix <text>` | Text prepended verbatim to the Zephyr test case name (optional; not prompted if omitted). Does not affect the code method name |
| `--help` | Display this help |

## Workflow

### Step 0: Flag Dispatch

If no flag is given, or `--help` is passed:

```
Usage: /zephyr-link --create [--file <path>] [--method <name>] [--folder <id-or-path>] [--prefix <text>]

  --create   Create a Zephyr test case for an already-implemented test
  --prefix   Prepend text to the Zephyr test case name
  --help     Show this help

Examples:
  /zephyr-link --create
  /zephyr-link --create --file TenancyManagement/Tests/StoresTests.cs --method Should_Create_Store
  /zephyr-link --create --file TenancyManagement/Tests/StoresTests.cs --method Should_Create_Store --folder 12345
  /zephyr-link --create --file TenancyManagement/Tests/StoresTests.cs --method Should_Create_Store --prefix "[Smoke] "
```

Stop here.

If `--create` is present → proceed to Step 1.

Any other flag combination → print the usage block above and stop.

---

### Step 1: Load the Skill

Read `skills/zephyr-link/SKILL.md` and follow its workflow exactly.

The skill drives all subsequent steps: gathering information, reading the test file, calling the Zephyr API, verifying folder structure, renaming the method, and optionally linking to Jira.

**Pass-through values from flags:**

If `--file` was provided → treat it as the "test file path" the skill would otherwise ask for.
If `--method` was provided → treat it as the "test method name" the skill would otherwise ask for.
If `--folder` was provided → treat it as the "Zephyr folder ID or path" the skill would otherwise ask for.

If `--prefix` was provided → prepend it verbatim to the Zephyr test case name (the `name` field in the API call), e.g. `--prefix "[Smoke] "` turns `Should_Create_Store` into `[Smoke] Should_Create_Store`. The prefix applies ONLY to the Zephyr name — the renamed code method keeps the skill's `Should_[Action]_[Expected]_PLATFORM_T[ID]` format. Show the final prefixed name in the printed `curl` payload.

Any value not supplied via flags (except the optional `--prefix`) → the skill asks the user interactively.

---

## Safety Guard

> **MANDATORY: Follows [Safety Guard Protocol](../SAFETY-GUARD.md)**

- **Renaming the test method** (Step 5 in the skill) requires a user confirmation of the folder structure first (Step 4). Never rename before confirmation.
- **API calls to Zephyr Scale** are write operations. Print the full `curl` payload before executing it and let the user see it in the conversation.
- **Linking to Jira** (Step 7) is optional and always requires the user to choose explicitly (options 1/2/3).
- Never commit, push, or create a PR without explicit user approval.
