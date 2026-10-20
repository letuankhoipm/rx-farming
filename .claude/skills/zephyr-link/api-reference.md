# API Reference: Zephyr Scale API

## Zephyr Scale Integration

Complete API reference for creating and managing test cases in Zephyr Scale.

---

## Authentication

**Base URL:** `https://api.zephyrscale.smartbear.com/v2`

**Authentication Method:** Bearer Token

**Header:**
```http
Authorization: Bearer <ZEPHYR_TOKEN>
```

**Getting Your Token:**
https://keyloop.atlassian.net/plugins/servlet/ac/com.kanoah.test-manager/api-token-spa

---

## Project Context

**Project Information:**
- **Project Key:** `PLATFORM`
- **Project ID:** `10059`
- **Project URL:** https://keyloop.atlassian.net/projects/PLATFORM

All test cases you create will be under the PLATFORM project.

---

## Key Endpoints

### 1. Create Test Case

Create a new test case in Zephyr Scale.

**Endpoint:**
```http
POST /testcases
```

**Headers:**
```http
Content-Type: application/json
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "projectKey": "PLATFORM",
  "name": "Should_Get_Tenant_200_Response",
  "objective": "Verify GET /api/tenants/{id} returns 200 OK with valid tenant data",
  "precondition": "Valid tenant exists in DevEu environment",
  "estimatedTime": 60000,
  "folderId": 12345,
  "statusName": "Approved",
  "priorityName": "Normal",
  "labels": [],
  "testScript": {
    "type": "STEP_BY_STEP",
    "steps": [
      {
        "description": "Send GET request to /api/tenancy-management/v1/tenants/{id}",
        "expectedResult": "Returns 200 OK with tenant data containing id, name, and isInternalUse fields"
      }
    ]
  }
}
```

**Field Descriptions:**
- **projectKey** (required): Always "PLATFORM"
- **name** (required): Test case name (Should_[Action]_[Expected] format)
- **objective** (optional): What the test verifies
- **precondition** (optional): Prerequisites for running the test
- **estimatedTime** (optional): Estimated execution time in milliseconds (60000 = 1 minute)
- **folderId** (optional): Folder ID where test case should be created
- **statusName** (optional): "Draft" (default), "Approved" (recommended for implemented tests), "Deprecated"
- **priorityName** (optional): "Low", "Normal" (default), "High"
- **labels** (optional): Array of label strings
- **testScript** (optional): Test steps

**Response:**
```json
{
  "id": "12345",
  "key": "PLATFORM-T500",
  "name": "Should_Get_Tenant_200_Response",
  "project": {
    "id": "10059",
    "key": "PLATFORM"
  },
  "folder": {
    "id": "12345",
    "name": "TenancyManagement"
  },
  "status": {
    "id": "1",
    "name": "Approved"
  },
  "priority": {
    "id": "2",
    "name": "Normal"
  },
  "objective": "Verify GET /api/tenants/{id} returns 200 OK with valid tenant data",
  "precondition": "Valid tenant exists in DevEu environment",
  "estimatedTime": 60000,
  "labels": [],
  "testScript": {
    "type": "STEP_BY_STEP",
    "steps": [
      {
        "index": 0,
        "description": "Send GET request to /api/tenancy-management/v1/tenants/{id}",
        "expectedResult": "Returns 200 OK with tenant data containing id, name, and isInternalUse fields"
      }
    ]
  },
  "createdOn": "2026-01-23T10:30:00Z",
  "updatedOn": "2026-01-23T10:30:00Z"
}
```

**Important Response Fields:**
- **key**: "PLATFORM-T500" (use this for updating test code)
- **id**: "12345" (numeric ID for API operations)
- **createdOn**: Timestamp when created

**Status Codes:**
- **201 Created**: Test case created successfully
- **400 Bad Request**: Invalid request body
- **401 Unauthorized**: Invalid or missing token
- **403 Forbidden**: Token doesn't have permissions

---

### 2. Get Folders

Retrieve folders for the project.

**Endpoint:**
```http
GET /folders?projectKey=PLATFORM&folderType=TEST_CASE
```

**Headers:**
```http
Authorization: Bearer <token>
```

**Response:**
```json
{
  "next": null,
  "startAt": 0,
  "maxResults": 50,
  "total": 25,
  "isLast": true,
  "values": [
    {
      "id": "12345",
      "name": "TenancyManagement",
      "type": "TEST_CASE",
      "index": 0,
      "parentId": null
    },
    {
      "id": "12346",
      "name": "Tenants",
      "type": "TEST_CASE",
      "index": 0,
      "parentId": "12345"
    },
    {
      "id": "12347",
      "name": "GET",
      "type": "TEST_CASE",
      "index": 0,
      "parentId": "12346"
    }
  ]
}
```

**Use Case:** Resolve folder ID from folder path

**Folder Hierarchy:**
```
TenancyManagement (id: 12345, parentId: null)
└── Tenants (id: 12346, parentId: 12345)
    └── GET (id: 12347, parentId: 12346)
```

To find folder "TenancyManagement/Tenants/GET":
1. Find "TenancyManagement" with parentId: null
2. Find "Tenants" with parentId: 12345
3. Find "GET" with parentId: 12346
4. Use folder ID: 12347

---

### 3. Create Folder

Create a new folder in Zephyr.

**Endpoint:**
```http
POST /folders
```

**Headers:**
```http
Content-Type: application/json
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "projectKey": "PLATFORM",
  "name": "POST",
  "folderType": "TEST_CASE",
  "parentId": 12346
}
```

**Field Descriptions:**
- **projectKey** (required): Always "PLATFORM"
- **name** (required): Folder name (e.g., "POST", "Stores", "TenancyManagement")
- **folderType** (required): Always "TEST_CASE"
- **parentId** (optional): Parent folder ID (null for root level)

**Response:**
```json
{
  "id": "12347",
  "name": "POST",
  "type": "TEST_CASE",
  "index": 0,
  "parentId": "12346",
  "projectKey": "PLATFORM"
}
```

**Use Case:** Create folder if it doesn't exist

---

### 4. Set BDD Gherkin Script

Add or replace the Gherkin scenario on a test case. This is a **mandatory step** performed immediately after creating every test case — always add a BDD Gherkin explanation.

**⚠️ Critical API behaviour — read before calling:**
- `POST /testcases` with `testScript.type = "BDD"` creates the test case in BDD mode but saves **empty text** — the `text` field is silently ignored on creation.
- `PUT` and `PATCH` on `/testscript` return **405 Method Not Allowed** — do not use them.
- `GET /teststeps` returns **422** for BDD-type test cases — use `/testscript` instead.
- **Only `POST /testscript` saves the Gherkin text.** It replaces whatever is currently stored.

**Endpoint:**
```http
POST /testcases/{testCaseIdOrKey}/testscript
```

**Headers:**
```http
Content-Type: application/json
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "type": "bdd",
  "text": "Given ...\nWhen ...\nThen ..."
}
```

**Field Descriptions:**
- **type** (required): always `"bdd"` (lowercase)
- **text** (required): full Gherkin scenario as a single string; use `\n` for newlines

**Gherkin structure — map from test body:**

| Test section | Gherkin keyword |
|---|---|
| `//Given` — setup / test data | `Given` / `And` |
| `//When` — API call | `When` |
| `//Then` — assertion | `Then` / `And` |
| cleanup (finally block) | `And cleanup …` (last `And` under final `Then`) |

**Example:**
```json
{
  "type": "bdd",
  "text": "Given a unique customerId and agreementId GUIDs are generated\nAnd a CreateStoreBody is prepared with a unique name\n\nWhen a POST request is sent to Ingress /messages\n\nThen the Ingress response status is 202 Accepted\nAnd the store appears in ADC (polled until present)\nAnd cleanup deletes the store from ADC"
}
```

**Response:**
- **201 Created**: Script saved — body contains `{"id": <scriptId>, "self": "..."}`
- **405 Method Not Allowed**: Wrong HTTP method (PUT/PATCH) — use POST
- **422 Unprocessable Entity**: Wrong endpoint (e.g. `/teststeps` on a BDD test case)

**Verify the saved text:**
```http
GET /testcases/{testCaseIdOrKey}/testscript
```
Returns: `{"type": "bdd", "text": "Given ...", "id": <scriptId>}`

---

### 5. Link Test Case to Jira Issue

Associate a Zephyr test case with a Jira issue (epic, story, task, etc.) to create a traceability link visible in both Zephyr Scale and Jira.

**Endpoint:**
```http
POST /testcases/{testCaseIdOrKey}/links/issues
```

**Headers:**
```http
Content-Type: application/json
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "issueId": 1143492
}
```

**Field Descriptions:**
- **issueId** (required): The **numeric** Jira issue ID (not the key like `PLATFORM-30688`). Retrieve it from the Jira REST API or the `id` field of a Jira issue fetched via `acli jira workitem view --json` or a Jira MCP server.

**Response:**
- **201 Created**: Link created successfully (empty body)
- **400 Bad Request**: Invalid issueId or test case key
- **404 Not Found**: Test case or Jira issue does not exist

**How to get the numeric Jira issue ID:**

Fetch the issue (`acli jira workitem view <KEY> --json`, else a connected Jira MCP server) and read the top-level `id` field:
```json
{
  "id": "1143492",       ← this numeric string is the issueId
  "key": "PLATFORM-30688",
  ...
}
```

Or from a JQL search result, each issue in `.issues[]` has an `id` field.

**Example — link PLATFORM-T500 to story PLATFORM-30688 (id: 1143492):**
```bash
curl -s -o /tmp/link_response.txt -w "%{http_code}" \
  -X POST "https://api.zephyrscale.smartbear.com/v2/testcases/PLATFORM-T500/links/issues" \
  -H "Authorization: Bearer $ZEPHYR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"issueId": 1143492}'
```

---

## Common Workflows

### Workflow 1: Resolve Folder ID from Path

**User provides:** "TenancyManagement/Tenants/GET"

**Your process:**
1. Call GET /folders?projectKey=PLATFORM&folderType=TEST_CASE
2. Parse "TenancyManagement" (find folder with name "TenancyManagement", parentId: null)
3. Parse "Tenants" (find folder with name "Tenants", parentId: <TenancyManagement id>)
4. Parse "GET" (find folder with name "GET", parentId: <Tenants id>)
5. Return folder ID for "GET"

---

### Workflow 2: Resolve Folder ID from URL

**User provides:**
```
https://keyloop.atlassian.net/projects/PLATFORM?selectedItem=com.atlassian.plugins.atlassian-connect-plugin:com.kanoah.test-manager__main-project-page#!/v2/testCases?projectId=10059&folderId=12345
```

**Your process:**
1. Parse URL query parameters
2. Extract folderId: `12345`
3. Use folder ID directly

**Regex pattern:**
```
folderId=(\d+)
```

---

### Workflow 3: Create Missing Folder

**Scenario:** User specifies "TenancyManagement/Stores/POST" but "POST" folder doesn't exist

**Your process:**
1. Call GET /folders to find "TenancyManagement/Stores" (exists, id: 12346)
2. Ask user: "Folder 'POST' doesn't exist under 'TenancyManagement/Stores'. Should I create it?"
3. If yes: Call POST /folders with name="POST", parentId=12346
4. Use newly created folder ID for test case creation

---

### Workflow 4: Create Test Case with Steps

**Scenario:** Creating test case with multiple steps

**Your process:**
1. Extract test information from existing code
2. Map to Zephyr step-by-step format
3. Create test case via API

**Zephyr step-by-step format:**
```json
"testScript": {
  "type": "STEP_BY_STEP",
  "steps": [
    {
      "description": "Send POST request to /api/tenancy-management/v1/stores with CreateStoreBody",
      "expectedResult": "API returns 201 Created"
    },
    {
      "description": "Verify response contains storeId",
      "expectedResult": "storeId is not null and not empty"
    }
  ]
}
```

---

## Error Handling

### 401 Unauthorized

**Cause:** Invalid or expired token

**Your response:**
```markdown
Error: Zephyr API returned 401 Unauthorized

**Likely cause:** Invalid or expired token

**Action:** Please provide a valid Zephyr API token.
Get a new token from: https://keyloop.atlassian.net/plugins/servlet/ac/com.kanoah.test-manager/api-token-spa
```

---

### 403 Forbidden

**Cause:** Token doesn't have permissions

**Your response:**
```markdown
Error: Zephyr API returned 403 Forbidden

**Likely cause:** Token doesn't have permissions to create test cases

**Action:** Please verify your token has the following permissions:
- Create test cases
- Update test cases
- View folders

Contact your Zephyr Scale administrator if needed.
```

---

### 404 Not Found (Folder)

**Cause:** Folder doesn't exist

**Your response:**
```markdown
Error: Folder not found

**Folder:** TenancyManagement/Stores/POST

**Options:**
1. I can create the folder for you
2. You can specify a different folder path or link

Would you like me to create the folder?
```

---

### 400 Bad Request

**Cause:** Invalid request payload

**Your response:**
```markdown
Error: Zephyr API returned 400 Bad Request

**Details:** [API error message]

**Likely causes:**
- Missing required fields (projectKey, name)
- Invalid field values
- Invalid folder ID

I'll review the request and try again with corrected data.
```

---

## Best Practices

### Folder Organization
Organize by: `Slice → Feature → HTTP Method`

Example:
```
TenancyManagement/Tenants/GET
TenancyManagement/Stores/POST
```

### Test Case Naming
Follow: `Should_[Action]_[Expected]`

Example: `Should_Get_Tenant_By_Id_Return_200_With_Valid_Data`

### Batch Operations
When creating multiple test cases:
- Process sequentially
- Handle errors gracefully (continue on failure)
- Report progress after each test case

---

## Reference

**Official API docs:** https://support.smartbear.com/zephyr-scale-cloud/api-docs/
