# Example: Single Test Zephyr Integration

This example shows creating a Zephyr test case for an already-implemented test method.

**⚠️ FOCUS:** This example shows ONLY Zephyr integration - API calls, folder verification, and method renaming. The test code is already implemented by Test Developer.

---

## Task

**User Request:**
```
Create Zephyr test case for Should_Create_Store_And_Return_201_With_StoreId
File: TenancyManagement/Tests/StoresTests.cs
Folder: TenancyManagement/Stores/POST
Priority: Normal
Status: Approved
Token: <provided separately>
```

---

## Step 2: Extract Info from Existing Test

Read the file `TenancyManagement/Tests/StoresTests.cs` and find method `Should_Create_Store_And_Return_201_With_StoreId`.

**Extract this information:**
- Method name: `Should_Create_Store_And_Return_201_With_StoreId`
- Endpoint: POST /api/tenancy-management/v1/stores (from helper method name `CreateStoreAndAssert201Created`)
- Environments: DevEu (from `[EnvironmentRegion(DevEu)]`)
- Expected behavior: Returns 201 Created; verifies store.Name and store.TenantId (from `//Then` assertions)

**Map test body to Gherkin (written in Step 3b):**

```
//Given  → "Prepare CreateStoreBody with unique name and valid TenantId"
//When   → "Send POST request to /api/tenancy-management/v1/stores"
//Then   → "Verify store.Name matches request body"
          "Verify store.TenantId matches request body"
```

---

## Step 3: Create Zephyr Test Case via API

**Before the POST — confirm the folder:**
```markdown
Resolved folder: TenancyManagement/Stores/POST (id 12347)
Payload below. Create the test case here?
```
**User confirms:** ✅ Create in this folder

**API Request:**
```bash
curl -X POST https://api.zephyrscale.smartbear.com/v2/testcases \
  -H "Authorization: Bearer $ZEPHYR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "projectKey": "PLATFORM",
    "name": "Should_Create_Store_And_Return_201_With_StoreId",
    "objective": "Verify POST /api/tenancy-management/v1/stores successfully creates a store and returns 201 Created with a valid storeId",
    "precondition": "User has valid authentication token for DevEu/StageEu environments",
    "estimatedTime": 60000,
    "folderId": 12347,
    "statusName": "Approved",
    "priorityName": "Normal"
  }'
```

**API Response:**
```json
{
  "id": "67890",
  "key": "PLATFORM-T1234",
  "name": "Should_Create_Store_And_Return_201_With_StoreId",
  "folder": {
    "id": "12347",
    "name": "POST"
  },
  "status": {
    "name": "Approved"
  },
  "createdOn": "2026-01-23T10:30:00Z"
}
```

**Result:** ✅ Zephyr test case created with key **PLATFORM-T1234**

---

## Step 3b: Add BDD Gherkin Script (MANDATORY)

```bash
curl -s -o /tmp/bdd_response.txt -w "%{http_code}" \
  -X POST "https://api.zephyrscale.smartbear.com/v2/testcases/PLATFORM-T1234/testscript" \
  -H "Authorization: Bearer $ZEPHYR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "bdd",
    "text": "Given a CreateStoreBody with a unique name and valid TenantId\n\nWhen a POST request is sent to /api/tenancy-management/v1/stores\n\nThen the API returns 201 Created\nAnd store.Name matches the request body\nAnd store.TenantId matches the request body"
  }'
```

**Result:** HTTP 201; `GET /testcases/PLATFORM-T1234/testscript` returns non-empty `text`.

---

## Step 4: Verify Folder Structure

**Check in Zephyr:**
- Visit: https://keyloop.atlassian.net/projects/PLATFORM?selectedItem=com.atlassian.plugins.atlassian-connect-plugin:com.kanoah.test-manager__main-project-page#!/v2/testCases?projectId=10059
- Search for: PLATFORM-T1234
- Verify folder: TenancyManagement/Stores/POST

**Ask user:**
```markdown
✅ Test case created successfully: **PLATFORM-T1234**

**Folder Location:**
- Expected: TenancyManagement/Stores/POST
- Created in: TenancyManagement/Stores/POST ✓

Please confirm the folder structure is correct before I update the test code.
```

**User confirms:** ✅ Folder is correct

---

## Step 5: Rename Test Method

**Change ONLY the method name:**

```diff
- public async Task Should_Create_Store_And_Return_201_With_StoreId()
+ public async Task Should_Create_Store_And_Return_201_With_StoreId_PLATFORM_T1234()
```

**Everything else stays the same** (attributes, test body, assertions - unchanged)

---

## Step 6: Report to User

```markdown
✅ **Zephyr test case created successfully!**

**Created:**
- Zephyr Key: **PLATFORM-T1234**
- Test Name: Should_Create_Store_And_Return_201_With_StoreId
- Link: https://keyloop.atlassian.net/projects/PLATFORM?selectedItem=com.atlassian.plugins.atlassian-connect-plugin:com.kanoah.test-manager__main-project-page#!/v2/testCase/PLATFORM-T1234

**Updated Code:**
- File: `TenancyManagement/Tests/StoresTests.cs`
- Method renamed to: `Should_Create_Store_And_Return_201_With_StoreId_PLATFORM_T1234()`
```

---

## Step 7: Link to Jira Issues (Optional)

After the report, present the linking choice (epic / specific issues / skip). This example skips it; see `responsibilities.md` Step 7.

---

## Key Points

**Zephyr Integration Workflow:**
1. ✅ Read existing test → Extract info
2. ✅ Create Zephyr test case → API call
3. ✅ Add BDD Gherkin script → `POST /testscript`
4. ✅ Verify folder structure → User confirms
5. ✅ Rename method only → Add Zephyr ID
6. ✅ Offer Jira linking → Step 7

**Focus:** Zephyr API integration, folder verification, method renaming
