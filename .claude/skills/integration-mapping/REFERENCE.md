# Integration Mapping — Reference Catalog

Detailed mapping patterns, file paths, and framework conventions for every integration service in the workspace.

## Repository Index

| Service | Repo Path | Framework | Format | Direction |
|---------|-----------|-----------|--------|-----------|
| AutoTrader UK | `external_autotraderuk_enquiry-service/` | Static C# | JSON | Inbound |
| Genesis UK | `external_genesis_uk-enquiry-service/` | Mapster | JSON | Inbound |
| BMW | `bmw-leads-management-service/` | Static C# | JSON | Inbound |
| JLR | `jlr-lead-adapter/` | Assembler (DI) | JSON | Outbound |
| Nissan ME | `jlr-lead-adapter/external_nissan_nissan-me-activities_activity-adapter/` | Interface mapper (DI) | JSON | Outbound |
| Lead Hub | `lead-hub/` | AutoMapper | JSON | Bidirectional |
| Sales Leads | `sales-leads/` | AutoMapper | JSON | Inbound |
| EnquiryMax Triggr | `sales_enquiry_enquirymax_triggr_server/` | Static helpers + DI service | STAR XML / ADF / JSON | Outbound |
| DIH | `platform-digital-integration-hub-configuration/` | JSONATA | JSON / XML | Inbound |

---

## Pattern 1: Static C# Mappers

**Used by**: AutoTrader UK, BMW, Sales Leads (partial)

### Convention
- Static class with a static `Map()` or `MapXxx()` method
- No DI, no framework — pure C# object construction
- Private static helper methods for sub-object mapping
- `ArgumentNullException.ThrowIfNull()` for input validation

### File Structure
```
src/{Project}.Mappers/
├── Enquiry/
│   └── DealToPutEnquiryMapper.cs
├── SaleableVehicle/
│   └── DealToPutSaleableVehicleMapper.cs
├── InventoryVehicle/
│   └── DealToPutInventoryVehicleMapper.cs
├── VehicleFinance/
│   ├── DealToPutVehicleFinanceCalculationMapper.cs
│   └── DealToPutVehicleFinanceProductMapper.cs
├── Constants/MasterData/
│   ├── IMasterData.cs
│   ├── MasterDataMapper.cs
│   ├── BodyType.cs
│   ├── FuelType.cs
│   └── ... (15+ constant classes)
└── Extensions/
    ├── PartExchangeExtensions.cs
    ├── StockDetailsExtensions.cs
    └── ...
```

### Code Pattern
```csharp
public static class DealToPutEnquiryMapper
{
    public static PutEnquiry Map(Deal? deal)
    {
        ArgumentNullException.ThrowIfNull(deal);
        return new PutEnquiry
        {
            SourceSystemCreated = deal.Created.ToUtc(),
            Lead = new LeadEmbeddedType
            {
                Customer = new ContactEmbeddedType { ... },
                LeadTypeId = GetLeadTypeId(deal),
            },
            VehiclesOfInterest = deal.Stock?.ToVehicleOfInterest() is { } v ? [v] : null,
        };
    }

    private static int? GetLeadTypeId(Deal deal) => deal.Type switch
    {
        "new" => LeadTypeId.New,
        "used" => LeadTypeId.Used,
        _ => null
    };
}
```

### Master Data Pattern (AutoTrader UK)
```csharp
// Interface with static abstract members (C# 11+)
internal interface IMasterData
{
    static abstract IReadOnlySet<string> Values { get; }
    static abstract IReadOnlyDictionary<string, string>? LookUp { get; }
}

// Implementation per domain
internal sealed class FuelType : IMasterData
{
    static IReadOnlySet<string> IMasterData.Values =>
        new HashSet<string> { "petrol", "diesel", "electric", "hybrid" };
    static IReadOnlyDictionary<string, string>? IMasterData.LookUp => null;
}

// Generic lookup
internal static class MasterDataMapper
{
    public static string? MapOrDefault<T>(string? value, string? defaultValue = null)
        where T : IMasterData { ... }
}
```

### Key Files — AutoTrader UK
| File | Path |
|------|------|
| Enquiry mapper | `src/EnquiryService.AutotraderUk.Mappers/Enquiry/DealToPutEnquiryMapper.cs` |
| SaleableVehicle mapper | `src/EnquiryService.AutotraderUk.Mappers/SaleableVehicle/DealToPutSaleableVehicleMapper.cs` |
| InventoryVehicle mapper | `src/EnquiryService.AutotraderUk.Mappers/InventoryVehicle/DealToPutInventoryVehicleMapper.cs` |
| Finance Calculation mapper | `src/EnquiryService.AutotraderUk.Mappers/VehicleFinance/DealToPutVehicleFinanceCalculationMapper.cs` |
| Finance Product mapper | `src/EnquiryService.AutotraderUk.Mappers/VehicleFinance/DealToPutVehicleFinanceProductMapper.cs` |
| Master data interface | `src/EnquiryService.AutotraderUk.Mappers/Constants/MasterData/IMasterData.cs` |
| Master data mapper | `src/EnquiryService.AutotraderUk.Mappers/Constants/MasterData/MasterDataMapper.cs` |
| Source model | `src/EnquiryService.AutotraderUk.Models/Deals/Deal.cs` |

### Key Files — BMW
| File | Path |
|------|------|
| Lead mapper | `src/Elements.Backend.BmwLeadsManagement/Services/LeadCreateRequestMapper.cs` |
| Privacy mapping | `src/Elements.Backend.BmwLeadsManagement/Services/PrivacyPolicyMapping.cs` |
| Source model | `src/Elements.Backend.BmwLeadsManagement/Models/DataModel.cs` |

---

## Pattern 2: Mapster (Config + DI Service)

**Used by**: Genesis UK

### Convention
- Config class implements `IRegister` with `TypeAdapterConfig.NewConfig<S,D>()` chains
- `.Map(dest => ..., src => ...)` for explicit field mappings
- `.Ignore(dest => ...)` for fields not in source
- DI-injected `IMapper` wrapper for runtime mapping
- Multiple `NewConfig<>()` blocks for sub-object mappings

### Code Pattern
```csharp
public class EnquiryMappingConfig : IRegister
{
    public void Register(TypeAdapterConfig config)
    {
        config.NewConfig<EnquiryRequest, PostEnquiry>()
            .Map(dest => dest.StateId, src => Constants.InitialEnquiryStateId)
            .Map(dest => dest.Identifiers, src => new List<IdentifierEmbeddedType> { ... })
            .Map(dest => dest.Lead, src => src.Payload)
            .Map(dest => dest.VehiclesOfInterest, src => src.Payload.OpportunityProduct
                .Select(p => new VehicleOfInterestEmbeddedType { ... }).ToList());

        config.NewConfig<Payload, LeadEmbeddedType>()
            .Map(dest => dest.LeadTypeId, src => MappingHelpers.MapLeadType(src.ContactProfile));
    }
}
```

### Runtime Wrapper
```csharp
public interface IEnquiryMapper
{
    PostEnquiry MapToUDM(EnquiryRequest request);
    EnquiryResponse MapToResponse(EnquiryRequest request, string? id);
}

public class EnquiryMapper : IEnquiryMapper
{
    private readonly IMapper _mapper;
    public PostEnquiry MapToUDM(EnquiryRequest request) => _mapper.Map<PostEnquiry>(request);
}
```

### Key Files — Genesis UK
| File | Path |
|------|------|
| Mapping config | `src/EnquiryService.Genesis.UK.Mapping/Configurations/EnquiryMappingConfig.cs` |
| Mapper service | `src/EnquiryService.Genesis.UK.Mapping/EnquiryMapper.cs` |
| Mapper interface | `src/EnquiryService.Genesis.UK.Mapping/IEnquiryMapper.cs` |
| Helpers | `src/EnquiryService.Genesis.UK.Mapping/Helpers/MappingHelpers.cs` |
| Source model | `src/EnquiryService.Genesis.UK.Models/EnquiryRequest.cs` |

---

## Pattern 3: AutoMapper Profile

**Used by**: Lead Hub, Sales Leads

### Convention
- Class extends `Profile`
- `CreateMap<S,D>()` calls in constructor
- `.ForMember(... opt.Ignore())` for excluded fields
- Convention-based: matching property names map automatically
- Namespace aliases to disambiguate source/target types with same names

### Code Pattern
```csharp
public class MappingProfile : Profile
{
    public MappingProfile()
    {
        // API -> Hub (inbound)
        CreateMap<apiOpen.LeadCreateRequest, hubContract.LeadCreateRequest>()
            .ForMember(r => r.LeadSourceType, opt => opt.Ignore());

        CreateMap<apiOpen.Customer, hubContract.CustomerFull>();
        CreateMap<apiOpen.VehicleOfInterest, hubContract.VehicleOfInterest>();

        // Hub -> API (outbound)
        CreateMap<hubContract.LeadCreateRequest, apiOpen.LeadCreateRequest>()
            .ForMember(r => r.LeadHubId, opt => opt.Ignore())
            .ForMember(r => r.HeatLevel, opt => opt.Ignore());
    }
}
```

### Key Files — Lead Hub
| File | Path |
|------|------|
| Mapping profile | `src/Elements.Backend.LeadHub/Mapping/MappingProfile.cs` |

### Key Files — Sales Leads
| File | Path |
|------|------|
| Mapping profile | `src/Elements.Adapter.SalesLeads/Services/MappingProfile.cs` |

---

## Pattern 4: Assembler (DI + Async)

**Used by**: JLR Lead Adapter

### Convention
- DI-injected class (not static) — requires async dependencies
- Named `*Assembler` rather than `*Mapper`
- `async Task<T> AssembleXxx()` methods — async because it fetches data during assembly (e.g., country code lookup)
- `TryGetValue<T>(obj, expression)` safe navigation helper with `Expression<Func<T,?>>` for nullable chains
- Multiple source objects combined into one target

### Code Pattern
```csharp
public class JlrAssembler
{
    private readonly ICountryCodes _countryCodes;

    public async Task<JlrOemLeadEndpointModel> AssembleJlrOemEndPoint(
        SalesLeadActivityEventRequest source, LeadFull lead, ...)
    {
        return new JlrOemLeadEndpointModel
        {
            BranchCode = TryGetValue(source, s => s.StoreId),
            LeadHubId = TryGetValue(lead, l => l.LeadHubId),
            CountryIsoCode = await _countryCodes.GetCountryCode(...),
            Opportunities = AssembleOpportunities(source, lead),
        };
    }
}
```

### Key Files — JLR
| File | Path |
|------|------|
| Assembler | `src/Elements.Adapter.JlrLeadAdapter/Assemblers/JlrAssembler.cs` |

---

## Pattern 5: Interface Mapper (DI)

**Used by**: Nissan ME Activity Adapter

### Convention
- `IActivityMapper` interface + `ActivityMapper` implementation
- DI-injected
- Maps internal Keyloop Lead Hub data to external OEM payload

### Key Files — Nissan ME
| File | Path |
|------|------|
| Interface | `src/ActivityAdapter/Mappers/IActivityMapper.cs` |
| Implementation | `src/ActivityAdapter/Mappers/ActivityMapper.cs` |

---

## Pattern 6: Static Helpers + DI Service (Legacy)

**Used by**: EnquiryMax Triggr Server

### Convention
- `DataMappingService` (DI class) delegates to `DataMappingHelpers` (static class)
- Individual `ConvertXxx()` methods per field using `switch` statements
- Handles multiple OEM formats: Mercedes, Nissan, Renault, VWG, Rapid
- STAR XML BOD models auto-generated from XSD via `Xsd2Code`

### Code Pattern
```csharp
// DI service
public class DataMappingService
{
    internal LeadUpdateModel ConvertToMercedesQuoteModel(
        int? financeProviderId, GetEnquiryResponse enquiry, GetCustomerResponse customer)
    {
        return new LeadUpdateModel
        {
            Make = DataMappingHelpers.ConvertVehicleBrand(...),
            PurchaseMethod = DataMappingHelpers.ConvertFinanceProvider(financeProviderId),
            FirstName = customer.Forename,
        };
    }
}

// Static helpers
public static class DataMappingHelpers
{
    public static string ConvertFinanceProvider(int? id) => id switch
    {
        1 => "Cash",
        2 => "PCP",
        3 => "HP",
        _ => "Unknown"
    };
}
```

### STAR XML BOD Pattern
```csharp
// Auto-generated from STAR Rev 5.2.4 XSD
[XmlSerializable]
public class UpdateSalesLeadType : BusinessObjectDocumentType
{
    public UpdateSalesLeadDataAreaType UpdateSalesLeadDataArea { get; set; }
}
```

### Key Files — EnquiryMax
| File | Path (relative to `sales_enquiry_enquirymax_triggr_server/`) |
|------|------|
| Mercedes mapper service | `MercedesHooks/MercedesHub/Services/DataMappingService.cs` |
| Mercedes mapping helpers | `MercedesHooks/MercedesHub/Helpers/DataMappingHelpers.cs` |
| Rapid STAR BOD models | `RapidHooks/RapidResponseUpdates/Models/UpdateSalesLeadModels/` |
| Nissan user role mapping | `NissanHooks/UserRoleMapping.cs` |

---

## Pattern 7: JSONATA Expressions

**Used by**: DIH Configuration

### Convention
- One `.jsonata` file per source-system + target-entity combination
- Factory functions defined at top (`$addresses_factory`, `$email_factory`, etc.)
- `$convertToADC()` for platform master data lookups (e.g., `"CONTROLDATA:HEATLEVEL.C1"`)
- `unmapped.notinsourcesystem` / `unmapped.masterdata` placeholders for unavailable fields
- Output is always an array of UDM entities
- Every mapping must have test data (`raw-*.json` → expected `udm-*.json`)

### File Structure
```
mappings/{SourceSystem}/
├── sourceStream.registry.json
└── {TargetEntityType}/
    ├── raw-{entity}-{system}-{version}.jsonata
    ├── registry.json
    └── test-data/
        ├── raw-{testcase}.json
        └── udm-{testcase}.json
```

### Code Pattern
```jsonata
(
    /* Factory functions */
    $addresses_factory := function($line1, $line2, $city, $county, $postCode, $country) {
        [{ "addressLine1": $line1, "addressLine2": $line2, ... }]
    };

    /* Main mapping */
    [
        {
            "enquiryId": SALECASE.SCKEY,
            "lead": {
                "customer": {
                    "firstName": $trim(LEADIMP.FORENAME),
                    "addresses": $addresses_factory(LEADIMP.ADDRESS1, ...)
                },
                "leadTypeId": $convertToADC("CONTROLDATA:LEADTYPE.SALES")
            },
            "vehiclesOfInterest": [{ ... }]
        }
    ]
)
```

### Registered Source Systems
| System | Short Name | Format | Environments |
|--------|-----------|--------|-------------|
| WinDrakkar | WNDRK | Json | Stage, Prod |
| BmwRis | BMWRS | Json | Stage, Prod |
| MazdaEu | MZDEU | Json | Stage, Prod |
| Serti | SERTI | Json | Stage, Prod |
| KeyloopLeads | KLLSD | Json | Stage, Prod |
| AutoMaster | AUTMS | Json | Stage |
| EnquiryMax | ENQMX | Json | Stage |
| Sample2 | SAMPL | Xml | Non-prod |
| *(15+ more)* | | | |

### Key Files — DIH
| File | Path (relative to `platform-digital-integration-hub-configuration/`) |
|------|------|
| Source systems registry | `system/sourceSystems.registry.json` |
| Target entities registry | `system/targetEntities.registry.json` |
| Example JSONATA mapping | `mappings/AutoMaster/VehicleSales.VehicleSales.Enquiry/*.jsonata` |
| Shared mapping functions | `sharedmappings/` |

---

## Data Flow Overview

```
External Sources                    Keyloop Platform
─────────────────                   ─────────────────

AutoTrader UK (JSON) ──┐
Genesis UK (JSON) ─────┤
BMW (JSON) ────────────┤ Static/Mapster/     ┌──→ ADC (Enquiry, Vehicle, Finance)
Sales Partners (JSON) ─┤ AutoMapper          │
                       ├────────────────────→ Lead Hub ──→ ADC / Downstream
JLR (EventHub) ────────┤                     │
                       │                     └──→ OEM Endpoints (JLR, Nissan)
                       │
DMS Systems ───────────┤ JSONATA
(WinDrakkar, Serti,    ├────────────────────→ DIH ──→ UDM (MongoDB)
 AutoMaster, etc.)     │
                       │
EnquiryMax (DB hooks) ─┤ Static helpers
Mercedes/Nissan/       ├────────────────────→ OEM APIs (STAR XML / JSON)
Renault/VWG/Rapid      │
```

## Common Target Models

All services ultimately map to one of these Keyloop platform models:

| Target Domain | Used By | Model Type |
|---------------|---------|------------|
| `PutEnquiry` / `PostEnquiry` | AutoTrader UK, Genesis UK | ADC API client |
| `PutSaleableVehicle` | AutoTrader UK | ADC API client |
| `PutInventoryVehicle` | AutoTrader UK | ADC API client |
| `PutVehicleFinanceCalculation` | AutoTrader UK | ADC API client |
| `LeadCreateRequest` | BMW, Lead Hub, Sales Leads | Lead Hub DataContract |
| `JlrOemLeadEndpointModel` | JLR | OEM-specific |
| `NissanDstMeLeadPayload` | Nissan ME | OEM-specific |
| `LeadUpdateModel` | EnquiryMax (Mercedes) | OEM-specific |
| `UpdateSalesLeadType` | EnquiryMax (Rapid) | STAR XML BOD |
| UDM JSON entities | DIH (all DMS sources) | UDM schema |
