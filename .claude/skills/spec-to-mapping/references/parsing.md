# Parsing Reference

How to flatten each input format into the uniform field tree the mapper pass consumes.

## Target shape (uniform)

Every parser in Step 2 emits a list of:

```yaml
- path: "customer.firstName"     # dotted (JSON) or XPath (XML)
  type: "string"                 # JSON Schema primitive or "object" / "array"
  required: true                 # null if unknown
  sample_value: "Sarah"          # null if no payload
  description: "Customer's given name"  # null if no spec
  enum_values: null              # ["new", "used"] if enum
  array_of: null                 # set when type=array (e.g. "string", "object")
```

Keep paths exactly as they appear in the source — don't normalise camelCase vs snake_case. The mapper pass uses raw paths as evidence.

---

## OpenAPI 3.x / JSON Schema

**Detection:** `openapi: 3.` or `$schema:` at the top, or `paths:` / `components:`.

**What to extract:**
- For each request body schema (or named schema under `components.schemas`), recurse into properties.
- Capture: `type`, `format`, `required` (from parent's `required: []`), `description`, `enum`.
- Resolve `$ref` once — don't follow circular refs forever.

**Path convention:** dotted path from the schema root. Arrays use `[]`:
```
deal.vehicles[].make
deal.customer.contactDetails.email
```

**Type mapping:**
| OpenAPI | Emit as |
|---|---|
| `type: string, format: date-time` | `dateTime` |
| `type: string, format: date` | `date` |
| `type: string, format: uuid` | `guid` |
| `type: string, format: email` | `email` |
| `type: integer, format: int64` | `long` |
| `type: number` | `decimal` |
| `type: boolean` | `bool` |
| `type: object` | `object` (recurse) |
| `type: array` | `array` + set `array_of` |

`required` comes from the **parent** object's `required: []` array — not from the property itself.

---

## JSON payload (sample)

**Detection:** `.json` file, parses as JSON object.

**What to extract:**
- Walk the JSON tree, emit every leaf and every object/array node.
- Type is inferred from the JS type (`string`, `number`, `boolean`, `object`, `array`).
- `required` is `null` (unknown without spec).
- `sample_value` is the literal value for primitives; `null` for objects/arrays.

**Type inference cautions:**
- Numbers: don't assume int vs decimal — check for fractional part. Emit `int` if integer-valued, `decimal` otherwise. Note in rationale.
- Strings that look like dates / GUIDs / emails: emit type `string` but record the inferred format as evidence for the mapper pass.
- Empty arrays / null values: emit type `unknown` and skip in confidence math (don't penalise).

**Path convention:** same dotted-path-with-`[]` as OpenAPI.

**Multiple samples:** If the user provides several payload files, merge them. Fields appearing in some but not others get `required: false` and `sample_value` from the first non-null occurrence.

---

## XML / STAR BOD

**Detection:** `.xml` file, root element typically `ProcessSalesLead`, `UpdateSalesLead`, or another OAGIS-style BOD verb. Namespace usually contains `oagis` or `starstandard`.

**What to extract:**
- XPath-style paths from root, including namespace-prefixed elements: `/ProcessSalesLead/DataArea/SalesLead/Customer/PersonName/GivenName`
- Type: from XSD if available; else inferred from element text content.
- `required` is `null` unless XSD is supplied (XSD `minOccurs="1"` → required).

**Common STAR conventions:**
- `*Code` elements often need MasterData lookups (BodyTypeCode, FuelTypeCode, etc.) — flag in evidence.
- `Identifier` elements are usually GUIDs or system IDs — note format.
- `EffectiveDateTime` / `CreationDateTime` are ISO 8601.

**Attributes:** treat `<Element attr="x">value</Element>` as two paths:
- `.../Element` with `sample_value="value"`
- `.../Element/@attr` with `sample_value="x"`

The mapper pass treats `@attr` paths as lower-priority unless the target schema specifically expects them.

---

## XSD (when accompanying STAR)

**Detection:** `.xsd` file alongside the XML payload.

Use it to upgrade the parser output:
- Replace inferred types with declared types (`xs:string`, `xs:dateTime`, etc.)
- Set `required` from `minOccurs`/`maxOccurs`.
- Capture `enumeration` restrictions as `enum_values`.

---

## ADF (legacy hooks — Nissan/Renault)

**Detection:** XML with root element `<adf>` or `<?ADF version="...">`.

ADF is a flat-ish lead format. Treat it like XML/STAR but:
- Common elements: `prospect/customer/contact/name`, `prospect/vehicle/make`, etc.
- Most values are strings; types are mostly inferred.
- Required-ness is not standardised — treat all as `required: null`.

---

## Pulling the UDM target model

This is **target side**, not source — but the same uniform tree shape applies.

Delegate to the `udm-enquiry-model` skill. It returns the canonical target tree pinned to a version. If that skill is unavailable:

1. Locate `Core.UnifiedDataModel` package in the workspace (typically `core-master-data/` or under a `packages/` directory).
2. Find the target entity class (e.g., `Enquiry.cs`, `EnquiryV1_5.cs`).
3. Recurse the C# class hierarchy, emitting one entry per public property:
   - `path` — dotted from the entity root
   - `type` — C# type, mapped to the same primitive set as OpenAPI
   - `required` — `[Required]` attribute or non-nullable reference type
   - `description` — XML doc comment summary if present

Pin the version in the output header — read it from the package manifest, the assembly version, or the directory name.

---

## When parsing fails

Fail loud, not silent:
- Don't emit guesses with `path: "?"` — the mapper pass would propagate them as bogus mappings.
- Report the parse error to the user and ask whether to proceed with partial input.
- A successful parse of *part* of the input (e.g., 80% of OpenAPI fields, the rest blocked by unresolvable `$ref`) is fine — list the skipped items in §9 of the output template.
