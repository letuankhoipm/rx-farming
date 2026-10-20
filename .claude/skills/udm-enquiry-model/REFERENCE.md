# UDM Enquiry Model — Reference Catalog

Authoritative field catalog for the Keyloop UDM Enquiry model.
**Built from**: `Core.UnifiedDataModel` v13.0.0 + NSwag-generated client
(`lead_management_keyloopleads-enquiry-service-sdk/src/PlatformClients/obj/KeyloopLeadsEnquiryClient.g.cs`)

---

## Cross-Repo Version Table

| Repository | Core.UnifiedDataModel Version | Notes |
|---|---|---|
| `lead_management_keyloopleads-enquiry-service-sdk` | **13.0.0** | Current SDK, all adapters using SDK v1.17.0 inherit this |
| `jlr-lead-adapter` | **11.0.0** | Direct UDM reference, older version |
| `external_autotraderuk_enquiry-service` | via SDK v1.17.0 → **13.0.0** | No direct UDM pin |
| `external_genesis_uk-enquiry-service` | via SDK v1.12.13 → **13.0.0** | SDK pins UDM 13.0.0 |
| `external_codeweavers_uk-enquiry-service` | via SDK v1.17.0 → **13.0.0** | No direct UDM pin |
| `bmw-leads-management-service` | via Elements.Backend.LeadHub.DataContract v1.13.0 | No direct UDM reference |

NuGet cache contains: **9.0.0, 10.0.0, 10.1.0, 11.0.0, 13.0.0**

---

## DIH targetEntityVersion Values (Enquiry entity)

`targetEntityVersion` in DIH registry.json files identifies which Enquiry schema version a source system's mapping targets.

| Source System | targetEntityVersion | sourceStream |
|---|---|---|
| ADC | 1.49 | Enquiry |
| KeyloopLeads | 1.49 | Enquiry |
| AutoMaster | 1.5 | enquiry |
| Drive | 1.8 | enquiry |
| Rev8 | 1.6 | lead |
| Contact | 1.0 | enquiry |

The version `1.49` (ADC/KeyloopLeads) reflects ~49 minor additive revisions since the Enquiry entity was introduced.

---

## UDM Versioning Rules

| Rule | Detail |
|---|---|
| Format | `MAJOR.MINOR` (e.g. `1.49`) |
| Pre-production | Major version = 0 (e.g. `0.x`) |
| Production | Major version = 1 (e.g. `1.x`) |
| Additive-first | New fields are added, existing fields are never removed |
| Deprecation | Deprecated fields are kept but marked with a description note |
| Breaking changes | Treated as new development; result in a new namespace (e.g. `CustomerV2`) |
| Breaking changes (API) | New API version (v1, v2, v3 can coexist); old versions remain until sunset |
| Approval | Changes committed only after Keyloop Data Council + Lead Architects approval |
| Changelog | Full history in `github.com/keyloop-platform/core-unifieddatamodel` (PlantUML) |
| JSON schemas | `github.com/keyloop-platform/udm-json-schemas` (physical model) |

---

## UDM Namespace Index (Core.UnifiedDataModel v13.0.0)

| Namespace | Contents |
|---|---|
| `UDM.VehicleSales.VehicleSales` | `Enquiry`, `SaleableVehicle`, `SaleableVehicleAggregate` |
| `UDM.VehicleSales.VehicleSales.Events` | Event types for enquiry lifecycle |
| `UDM.VehicleSales.VehicleSales.Extensions` | Base extensions namespace |
| `UDM.VehicleSales.VehicleSales.Extensions.Country.Gb` | GB-specific Enquiry extensions |
| `UDM.VehicleSales.VehicleSales.Extensions.Country.Jp` | JP-specific Enquiry extensions |
| `UDM.VehicleSales.VehicleSales.Extensions.Manufacturer.Bmw` | BMW Enquiry extensions |
| `UDM.VehicleSales.VehicleSales.Extensions.Manufacturer.Omoda` | Omoda Enquiry extensions |
| `UDM.VehicleSales.VehicleSales.Extensions.Manufacturer.Stellantis` | Stellantis Enquiry extensions |
| `UDM.VehicleSales.VehicleSales.Extensions.Manufacturer.Volvo.Vibe` | Volvo VIBE Enquiry extensions |
| `UDM.VehicleSales.VehicleSales.Extensions.SourceSystem.NewVehicleConfigurator` | NVC source system extensions |
| `UDM.Core.Leads` | Core lead types |
| `UDM.Core.Customer` | Customer, contact types |
| `UDM.Core.Customer.Aggregates` | Customer aggregate types |
| `UDM.Core.Customer.Events` | Customer lifecycle events |
| `UDM.Core.Customer.Extensions.Manufacturer.Bmw` | BMW customer extensions |
| `UDM.Core.Customer.Extensions.Manufacturer.DaimlerTruck` | Daimler Truck customer extensions |
| `UDM.Core.Customer.Extensions.SourceSystem.Drive` | Drive source system customer extensions |
| `UDM.Core.Customer.Extensions.SourceSystem.Rev8` | Rev8 source system customer extensions |
| `UDM.Core.Finance` | Finance position types |
| `UDM.Core.Communications.Events` | Communication events |
| `UDM.Core.Communications.Extensions.SourceSystem.Ucp` | UCP source system communication extensions |
| `UDM.VehicleSales.TestDrive` | Test drive types |
| `UDM.VehicleSales.TestDrive.Events` | Test drive events |
| `UDM.Sandbox.CustomerVehicle` | Customer vehicle (sandbox/pre-production) |

---

## Enquiry Model Hierarchy

```
Enquiry (GET response)
├── enquiryGuid                     string
├── enquiryId                       string
├── initialEnquiryId                string
├── initialEnquiryGuid              string
├── stateId                         string
├── statusId                        string
├── departmentId                    string
├── sourceDepartmentId              string
├── sourceStateId                   string
├── sourceStatusId                  string
├── sourceSystemType                string
├── sourceSystemVersion             string
├── sourceSystemCreated             DateTime?
├── sourceSystemCreatedUser         string
├── sourceSystemLastModified        DateTime?
├── sourceSystemLastModifiedUser    string
├── dateConvertedToEnquiry          DateTime?
├── lastCommunicationSentDateTime   DateTime?
├── offerSentToCustomer             bool?
├── targetEntityVersion             string
├── isDeleted                       bool?
├── created                         DateTime?
├── lastModified                    DateTime?
├── changesCreatedAt                DateTime?
├── createdByUser                   string
├── createdByService                string
├── createdByConsumer               string
├── lastModifiedByUser              string
├── lastModifiedByService           string
├── lastModifiedByConsumer          string
├── enterpriseId                    string
├── organisationalUnitCode          string
├── assignedToIds                   ICollection<string>
├── assignedToGuids                 ICollection<string>
├── identifiers[]                   IdentifierEmbeddedType
├── lead                            LeadEmbeddedType
│   ├── customer                    ContactEmbeddedType
│   ├── description                 string
│   ├── heatLevelId                 string
│   ├── sourceHeatLevelId           string
│   ├── leadTypeId                  string
│   ├── sourceLeadTypeId            string
│   ├── leadStatusId                string          (read only — not in EmbeddedType)
│   ├── sourceLeadStatusId          string
│   ├── customerMessage             string
│   ├── respondedDateTime           DateTime?
│   ├── responseDurationInMinutes   int?
│   ├── initialResponseTypeId       string
│   ├── sourceInitialResponseTypeId string
│   ├── leadSubmittedDateTime       DateTime?
│   ├── attribution                 AttributionEmbeddedType
│   ├── source                      SourceEmbeddedType
│   ├── destination                 DestinationEmbeddedType
│   ├── media[]                     MediaEmbeddedType
│   ├── notes[]                     NoteEmbeddedType
│   └── links[]                     LinkEmbeddedType
├── requirements                    CustomerRequirementsEmbeddedType
├── vehiclesOfInterest[]            VehicleOfInterestEmbeddedType
├── configuredVehicles[]            ConfiguredVehicleEmbeddedType
├── customerVehicles[]              CustomerVehicleEmbeddedType
├── testDrive                       TestDriveEmbeddedType
└── lostSale                        LostSaleEmbeddedType
```

> **Write model note**: `PostEnquiry` (POST/PUT) uses `*EmbeddedType` variants for nested objects.
> The read `Enquiry` (GET) adds system-managed fields: `enquiryGuid`, `created`, `lastModified`,
> `isDeleted`, `targetEntityVersion`, `createdByUser/Service/Consumer`, `lastModifiedBy*`,
> `enterpriseId`, `organisationalUnitCode`, `assignedToGuids`, `changesCreatedAt`,
> `sourceSystemType`, `sourceSystemVersion`.

---

## Detailed Type Catalog

### `LeadEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Customer | `customer` | `ContactEmbeddedType` | DisallowNull |
| Description | `description` | `string` | yes |
| HeatLevelId | `heatLevelId` | `string` | yes |
| SourceHeatLevelId | `sourceHeatLevelId` | `string` | yes |
| LeadTypeId | `leadTypeId` | `string` | yes |
| SourceLeadTypeId | `sourceLeadTypeId` | `string` | yes |
| SourceLeadStatusId | `sourceLeadStatusId` | `string` | yes |
| CustomerMessage | `customerMessage` | `string` | yes |
| RespondedDateTime | `respondedDateTime` | `DateTime?` | yes |
| ResponseDurationInMinutes | `responseDurationInMinutes` | `int?` | yes |
| InitialResponseTypeId | `initialResponseTypeId` | `string` | yes |
| SourceInitialResponseTypeId | `sourceInitialResponseTypeId` | `string` | yes |
| LeadSubmittedDateTime | `leadSubmittedDateTime` | `DateTime?` | yes |
| Attribution | `attribution` | `AttributionEmbeddedType` | DisallowNull |
| Source | `source` | `SourceEmbeddedType` | DisallowNull |
| Destination | `destination` | `DestinationEmbeddedType` | DisallowNull |
| Media | `media` | `ICollection<MediaEmbeddedType>` | yes |
| Notes | `notes` | `ICollection<NoteEmbeddedType>` | yes |
| Links | `links` | `ICollection<LinkEmbeddedType>` | yes |

> `leadStatusId` is **not** in `LeadEmbeddedType` (write model). It is system-managed and only
> present in the full `Lead` read object. Use `sourceLeadStatusId` to pass the source system's
> original status value.

---

### `ContactEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Identifier | `identifier` | `IdentifierEmbeddedType` | DisallowNull |
| Contact | `contact` | `CustomerDetailTransactionViewEmbeddedType` | DisallowNull |
| Privacies | `privacies` | `ICollection<PrivacyAgreementEmbeddedType>` | yes |
| Company | `company` | `CompanyEmbeddedType` | DisallowNull |
| TrackingId | `trackingId` | `string` | yes |

---

### `CustomerDetailTransactionViewEmbeddedType` (customer personal details)

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| CustomerId | `customerId` | `string` | yes |
| OnlineProfile | `onlineProfile` | `OnlineProfileViewEmbeddedType` | DisallowNull |
| GivenName | `givenName` | `string` | yes |
| FamilyName | `familyName` | `string` | yes |
| Salutation | `salutation` | `string` | yes |
| PreferredLanguageId | `preferredLanguageId` | `string` | yes |
| SourcePreferredLanguageId | `sourcePreferredLanguageId` | `string` | yes |
| PreferredCommunicationMethodId | `preferredCommunicationMethodId` | `string` | yes |
| SourcePreferredCommunicationMethodId | `sourcePreferredCommunicationMethodId` | `string` | yes |
| Addresses | `addresses` | `ICollection<AddressBasicViewEmbeddedType>` | yes |
| EmailAddresses | `emailAddresses` | `ICollection<EmailAddressViewEmbeddedType>` | yes |
| PhoneNumbers | `phoneNumbers` | `ICollection<PhoneNumberViewEmbeddedType>` | yes |

---

### `AddressBasicViewEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| AddressLine1 | `addressLine1` | `string` | yes |
| AddressLine2 | `addressLine2` | `string` | yes |
| City | `city` | `string` | yes |
| Province | `province` | `string` | yes |
| PostalCode | `postalCode` | `string` | yes |
| CountryId | `countryId` | `string` | yes |

---

### `EmailAddressViewEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Value | `value` | `string` | yes |
| IsPreferred | `isPreferred` | `bool?` | yes |

---

### `PhoneNumberViewEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| PhoneNumberClassificationId | `phoneNumberClassificationId` | `string` | yes |
| SourcePhoneNumberClassificationId | `sourcePhoneNumberClassificationId` | `string` | yes |
| Value | `value` | `string` | yes |
| IsPreferred | `isPreferred` | `bool?` | yes |

---

### `IdentifierEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| AuthorityId | `authorityId` | `string` | yes |
| Value | `value` | `string` | yes |
| ContextId | `contextId` | `string` | yes |
| SourceAuthorityId | `sourceAuthorityId` | `string` | yes |
| SourceContextId | `sourceContextId` | `string` | yes |

---

### `AttributionEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| OrganisationId | `organisationId` | `string` | yes |
| OrganisationGuid | `organisationGuid` | `string` | yes |
| CampaignId | `campaignId` | `string` | yes |
| CampaignGuid | `campaignGuid` | `string` | yes |
| ChannelId | `channelId` | `string` | yes |
| SourceChannelId | `sourceChannelId` | `string` | yes |
| Reference | `reference` | `string` | yes |

> `campaignId` lives at `enquiry.lead.attribution.campaignId`

---

### `SourceEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Name | `name` | `string` | yes |
| OrganisationId | `organisationId` | `string` | yes |
| OrganisationGuid | `organisationGuid` | `string` | yes |
| CategoryId | `categoryId` | `string` | yes |
| SourceCategoryId | `sourceCategoryId` | `string` | yes |
| IsOnline | `isOnline` | `bool?` | yes |
| DateTimeCreated | `dateTimeCreated` | `DateTime?` | yes |
| Identifiers | `identifiers` | `ICollection<IdentifierEmbeddedType>` | yes |
| Events | `events` | `ICollection<EventEmbeddedType>` | yes |
| Appointments | `appointments` | `ICollection<AppointmentEmbeddedType>` | yes |

---

### `DestinationEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Name | `name` | `string` | yes |
| OrganisationId | `organisationId` | `string` | yes |
| OrganisationGuid | `organisationGuid` | `string` | yes |
| DealerCode | `dealerCode` | `DealerCodeEmbeddedType` | DisallowNull |
| Employee | `employee` | `EmployeeBasicInfoViewEmbeddedType` | DisallowNull |

---

### `DealerCodeEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| AuthorityId | `authorityId` | `string` | yes |
| SourceAuthorityId | `sourceAuthorityId` | `string` | yes |
| Code | `code` | `string` | yes |
| Prefix | `prefix` | `string` | yes |
| Suffix | `suffix` | `string` | yes |

---

### `VehicleOfInterestEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Description | `description` | `string` | yes |
| Identity | `identity` | `VehicleIdentityEmbeddedType` | DisallowNull |
| SaleableVehicleId | `saleableVehicleId` | `string` | yes |
| SaleableVehicleGuid | `saleableVehicleGuid` | `string` | yes |
| SaleableVehicleReference | `saleableVehicleReference` | `string` | yes |
| ConfiguratorCode | `configuratorCode` | `string` | yes |
| ConfiguratorUrl | `configuratorUrl` | `string` | yes |

---

### `VehicleIdentityEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| LicencePlate | `licencePlate` | `string` | yes |
| Vin | `vin` | `string` | yes |

---

### `ConfiguredVehicleEmbeddedType` (new vehicle configurator selection)

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Taxonomy | `taxonomy` | `ConfiguredVehicleTaxonomyEmbeddedType` | DisallowNull |
| Manufacturer | `manufacturer` | `string` | yes |
| Make | `make` | `string` | yes |
| ModelRange | `modelRange` | `string` | yes |
| Model | `model` | `string` | yes |
| ModelYear | `modelYear` | `string` | yes |
| Variant | `variant` | `string` | yes |
| SubVariant | `subVariant` | `string` | yes |
| Colour | `colour` | `string` | yes |
| Upholstery | `upholstery` | `string` | yes |
| Trim | `trim` | `string` | yes |
| ServiceModel | `serviceModel` | `string` | yes |
| ExteriorFinishId | `exteriorFinishId` | `string` | yes |
| SourceExteriorFinishId | `sourceExteriorFinishId` | `string` | yes |
| ClassId | `classId` | `string` | yes |
| SourceClassId | `sourceClassId` | `string` | yes |

> Similar to `VehicleSpecificationEmbeddedType` but uses `ConfiguredVehicleTaxonomyEmbeddedType`
> instead of `VehicleSpecificationTaxonomyEmbeddedType`. No Finance or Identity sub-objects.

---

### `CustomerVehicleEmbeddedType` (trade-in / part-exchange vehicle)

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| VehicleId | `vehicleId` | `string` | yes |
| VehicleGuid | `vehicleGuid` | `string` | yes |
| Description | `description` | `string` | yes |
| Identity | `identity` | `VehicleIdentityEmbeddedType` | DisallowNull |
| Production | `production` | `VehicleProductionEmbeddedType` | DisallowNull |
| Registration | `registration` | `VehicleRegistrationEmbeddedType` | DisallowNull |
| Mileage | `mileage` | `VehicleMileageEmbeddedType` | DisallowNull |
| Specification | `specification` | `VehicleSpecificationEmbeddedType` | DisallowNull |
| TradeInOption | `tradeInOption` | `VehiclePurchaseOfferEmbeddedType` | DisallowNull |
| Finance | `finance` | `FinancePositionEmbeddedType` | DisallowNull |

---

### `VehicleSpecificationEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Taxonomy | `taxonomy` | `VehicleSpecificationTaxonomyEmbeddedType` | DisallowNull |
| Options | `options` | `ICollection<OptionBaseEmbeddedType>` | yes |
| Manufacturer | `manufacturer` | `string` | yes |
| Make | `make` | `string` | yes |
| ModelRange | `modelRange` | `string` | yes |
| Model | `model` | `string` | yes |
| ModelYear | `modelYear` | `string` | yes |
| Variant | `variant` | `string` | yes |
| SubVariant | `subVariant` | `string` | yes |
| Colour | `colour` | `string` | yes |
| Upholstery | `upholstery` | `string` | yes |
| Trim | `trim` | `string` | yes |
| ServiceModel | `serviceModel` | `string` | yes |
| ExteriorFinishId | `exteriorFinishId` | `string` | yes |
| SourceExteriorFinishId | `sourceExteriorFinishId` | `string` | yes |
| ClassId | `classId` | `string` | yes |
| SourceClassId | `sourceClassId` | `string` | yes |

---

### `CustomerRequirementsEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Notes | `notes` | `string` | yes |
| NewUsedId | `newUsedId` | `string` | yes |
| SourceNewUsedId | `sourceNewUsedId` | `string` | yes |
| Price | `price` | `CurrencyRangeEmbeddedType` | DisallowNull |
| DownPayment | `downPayment` | `CurrencyAmountEmbeddedType` | DisallowNull |
| MonthlyBudget | `monthlyBudget` | `CurrencyAmountEmbeddedType` | DisallowNull |
| Age | `age` | `AgeRangeEmbeddedType` | DisallowNull |
| Mileage | `mileage` | `MileageRangeEmbeddedType` | DisallowNull |
| FuelTypesIds | `fuelTypesIds` | `ICollection<string>` | yes |
| SourceFuelTypesIds | `sourceFuelTypesIds` | `ICollection<string>` | yes |
| VehicleSpecifications | `vehicleSpecifications` | `ICollection<VehicleSpecificationEmbeddedType>` | yes |
| PaymentPreferencesIds | `paymentPreferencesIds` | `ICollection<string>` | yes |
| SourcePaymentPreferencesIds | `sourcePaymentPreferencesIds` | `ICollection<string>` | yes |
| PurchaseHorizon | `purchaseHorizon` | `PurchaseHorizonEmbeddedType` | DisallowNull |

---

### `PurchaseHorizonEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| EarliestDate | `earliestDate` | `DateTime?` | yes |
| LatestDate | `latestDate` | `DateTime?` | yes |

---

### `CurrencyRangeEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| From | `from` | `double?` | yes |
| To | `to` | `double?` | yes |
| CurrencyCodeId | `currencyCodeId` | `string` | yes |
| SourceCurrencyCodeId | `sourceCurrencyCodeId` | `string` | yes |

---

### `CurrencyAmountEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Value | `value` | `double?` | yes |
| CurrencyCodeId | `currencyCodeId` | `string` | yes |
| SourceCurrencyCodeId | `sourceCurrencyCodeId` | `string` | yes |

---

### `AgeRangeEmbeddedType` / `MileageRangeEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| From | `from` | `double?` | yes |
| To | `to` | `double?` | yes |
| UnitsId | `unitsId` | `string` | yes |
| SourceUnitsId | `sourceUnitsId` | `string` | yes |

---

### `LostSaleEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| ReasonId | `reasonId` | `string` | yes |
| SourceReasonId | `sourceReasonId` | `string` | yes |
| UpdatedDateTime | `updatedDateTime` | `DateTime?` | yes |
| UpdatedById | `updatedById` | `string` | yes |
| UpdatedByGuid | `updatedByGuid` | `string` | yes |

---

### `TestDriveEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| TestDrivesIds | `testDrivesIds` | `ICollection<string>` | yes |
| TestDrivesGuids | `testDrivesGuids` | `ICollection<string>` | yes |
| BookingsIds | `bookingsIds` | `ICollection<string>` | yes |
| BookingsGuids | `bookingsGuids` | `ICollection<string>` | yes |

---

### `EventEmbeddedType` (within Source.Events)

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Identifier | `identifier` | `IdentifierEmbeddedType` | DisallowNull |
| EventType | `eventType` | `string` | yes |
| Description | `description` | `string` | yes |
| DateTime | `dateTime` | `DateTime?` | yes |
| Notes | `notes` | `string` | yes |

---

### `AppointmentEmbeddedType` (within Source.Appointments)

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Identifier | `identifier` | `IdentifierEmbeddedType` | DisallowNull |
| Description | `description` | `string` | yes |
| DateTime | `dateTime` | `DateTime?` | yes |

---

### `MediaEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| MediaTypeId | `mediaTypeId` | `string` | yes |
| SourceMediaTypeId | `sourceMediaTypeId` | `string` | yes |
| MediaFormatId | `mediaFormatId` | `string` | yes |
| SourceMediaFormatId | `sourceMediaFormatId` | `string` | yes |
| Location | `location` | `string` | yes |
| DocumentId | `documentId` | `string` | yes |

---

### `NoteEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| NoteId | `noteId` | `string` | yes |
| Title | `title` | `string` | yes |
| Note | `note` | `string` | yes |
| CreatedBy | `createdBy` | `EmployeeNameViewEmbeddedType` | DisallowNull |
| UpdatedBy | `updatedBy` | `EmployeeNameViewEmbeddedType` | DisallowNull |
| CreatedDateTime | `createdDateTime` | `DateTime?` | yes |
| LastModifiedDateTime | `lastModifiedDateTime` | `DateTime?` | yes |

---

### `LinkEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Name | `name` | `string` | yes |
| Url | `url` | `string` | yes |

---

### `PrivacyAgreementEmbeddedType`

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Description | `description` | `string` | yes |
| OrganisationId | `organisationId` | `string` | yes |
| OrganisationGuid | `organisationGuid` | `string` | yes |
| StatementId | `statementId` | `string` | yes |
| StatementGuid | `statementGuid` | `string` | yes |
| From | `from` | `DateTime?` | yes |
| To | `to` | `DateTime?` | yes |
| CommunicationAgreements | `communicationAgreements` | `ICollection<PrivacyCommunicationAgreementEmbeddedType>` | yes |
| ConsentResponses | `consentResponses` | `ICollection<ConsentResponseEmbeddedType>` | yes |

---

### `FinancePositionEmbeddedType` (within CustomerVehicle.Finance)

| Field | JSON Key | Type | Nullable |
|---|---|---|---|
| Settlement | `settlement` | `PriceEmbeddedType` | DisallowNull |
| RemainingPayments | `remainingPayments` | `int?` | yes |
| ValidFrom | `validFrom` | `DateTime?` | yes |
| ValidTo | `validTo` | `DateTime?` | yes |
| TermDuration | `termDuration` | `DurationEmbeddedType` | DisallowNull |
| ContractLength | `contractLength` | `DurationEmbeddedType` | DisallowNull |
| InstallmentInterval | `installmentInterval` | `DurationEmbeddedType` | DisallowNull |
| AnnualMileage | `annualMileage` | `MileageEmbeddedType` | DisallowNull |
| TotalMileage | `totalMileage` | `MileageEmbeddedType` | DisallowNull |
| DownPayment | `downPayment` | `PriceEmbeddedType` | DisallowNull |
| FirstInstallment | `firstInstallment` | `PriceEmbeddedType` | DisallowNull |
| MonthlyInstallment | `monthlyInstallment` | `PriceEmbeddedType` | DisallowNull |
| LastInstallment | `lastInstallment` | `PriceEmbeddedType` | DisallowNull |
| ResidualValue | `residualValue` | `PriceEmbeddedType` | DisallowNull |
| Fees | `fees` | `ICollection<FeeValueEmbeddedType>` | yes |
| RecurringFees | `recurringFees` | `ICollection<FeeValueEmbeddedType>` | yes |
| InterestRate | `interestRate` | `double?` | yes |
| TotalDeposit | `totalDeposit` | `DepositEmbeddedType` | DisallowNull |
| BalanceToFinance | `balanceToFinance` | `PriceEmbeddedType` | DisallowNull |
| ExcessMileageRate | `excessMileageRate` | `PriceEmbeddedType` | DisallowNull |
| AnnualPercentageRate | `annualPercentageRate` | `double?` | yes |
| TotalAmount | `totalAmount` | `PriceEmbeddedType` | DisallowNull |
| ChargesForCredit | `chargesForCredit` | `PriceEmbeddedType` | DisallowNull |
| FirstInstallmentDueDate | `firstInstallmentDueDate` | `DateTime?` | yes |

---

## Common Field Path Quick Reference

| Question | Answer |
|---|---|
| Customer email | `enquiry.lead.customer.contact.emailAddresses[].value` |
| Customer first name | `enquiry.lead.customer.contact.givenName` |
| Customer last name | `enquiry.lead.customer.contact.familyName` |
| Customer phone | `enquiry.lead.customer.contact.phoneNumbers[].value` |
| Customer address | `enquiry.lead.customer.contact.addresses[].addressLine1` etc. |
| Lead type | `enquiry.lead.leadTypeId` |
| Heat level | `enquiry.lead.heatLevelId` |
| Campaign ID | `enquiry.lead.attribution.campaignId` |
| Channel | `enquiry.lead.attribution.channelId` |
| Source name | `enquiry.lead.source.name` |
| Dealer code | `enquiry.lead.destination.dealerCode.code` |
| Vehicle VIN | `enquiry.vehiclesOfInterest[].identity.vin` |
| Vehicle make | `enquiry.customerVehicles[].specification.make` |
| Trade-in VIN | `enquiry.customerVehicles[].identity.vin` |
| Purchase budget | `enquiry.requirements.price.from / .to` |
| Purchase horizon | `enquiry.requirements.purchaseHorizon.earliestDate / .latestDate` |
| Lost sale reason | `enquiry.lostSale.reasonId` |
| Enquiry status | `enquiry.statusId` |
| Target entity version | `enquiry.targetEntityVersion` |
| Created timestamp | `enquiry.created` (system) / `enquiry.sourceSystemCreated` (source) |
| Privacy consent | `enquiry.lead.customer.privacies[].consentResponses[]` |

---

## Source Fields Convention

Every platform-ID field has a corresponding `source*` counterpart storing the originating
system's raw value before translation:

| Platform Field | Source Field | Purpose |
|---|---|---|
| `heatLevelId` | `sourceHeatLevelId` | Raw heat level from source system |
| `leadTypeId` | `sourceLeadTypeId` | Raw lead type from source system |
| `channelId` | `sourceChannelId` | Raw channel from source system |
| `categoryId` | `sourceCategoryId` | Raw source category |
| `newUsedId` | `sourceNewUsedId` | Raw new/used indicator |
| `fuelTypesIds[]` | `sourceFuelTypesIds[]` | Raw fuel type IDs |
| `paymentPreferencesIds[]` | `sourcePaymentPreferencesIds[]` | Raw payment preference IDs |
| `currencyCodeId` | `sourceCurrencyCodeId` | Raw currency code |
| `mediaTypeId` | `sourceMediaTypeId` | Raw media type |
| `exteriorFinishId` | `sourceExteriorFinishId` | Raw exterior finish |
| `classId` | `sourceClassId` | Raw vehicle class |

---

## Upstream Sources

| Source | Location | Purpose |
|---|---|---|
| NuGet package | `Core.UnifiedDataModel` v13.0.0 | Runtime types |
| NSwag-generated client | `lead_management_keyloopleads-enquiry-service-sdk/src/PlatformClients/obj/KeyloopLeadsEnquiryClient.g.cs` | Most complete field reference (5933 lines) |
| PlantUML conceptual model | `github.com/keyloop-platform/core-unifieddatamodel` | Versioning history, domain model diagrams |
| JSON schemas | `github.com/keyloop-platform/udm-json-schemas` | Physical model, JSON schema validation |
| Confluence — UDM Intro | `keyloop.atlassian.net/wiki/spaces/MCP/pages/1359183941` | Domain overview |
| Confluence — Versioning | `keyloop.atlassian.net/wiki/spaces/DSI/pages/7846853` | Versioning strategy |
| Confluence — Sales UDM | `keyloop.atlassian.net/wiki/spaces/DSI/pages/453477965` | Sales domain, Enquiry presentation (18/07/2024) |
