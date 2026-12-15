# Currency & Exchange Mechanism

> Status: Draft. Open questions are marked `TODO(spec)` in section 9.

## 1. Purpose

The game has two currencies with different roles:

- **Silver coin, named Denarius (`silver`):** the everyday currency, earned steadily from farming and fishing activities.
- **Gold coin, named Aureus (`gold`):** the premium currency, scarce, obtainable only through quests or a conditional exchange.

The exchange mechanism lets players convert farm earnings into premium currency, but it is gated by an **exchange permit** (obtainable only from special quests) so that gold does not inflate.

## 2. Terminology

| Term | Display name | Code | Description |
|---|---|---|---|
| Silver coin | **Denarius** | `silver` | Basic currency. Non-negative integer. |
| Gold coin | **Aureus** | `gold` | Premium currency. Non-negative integer. |
| Exchange permit | n/a | `exchange_permit` | Consumable item required for each exchange. Non-negative integer. |
| Exchange rate | n/a | `rate` | Amount of Denarius needed to exchange for 1 Aureus. Default **1000**. |

### 2.1 Currency names

- **Aureus** (gold): the highest-value coin, used for large transactions and for paying army wages.
- **Denarius** (silver): the main silver coin, used in trade and everyday life.

Naming rules:

- Aureus and Denarius are **display names** shown to players (HUD, exchange screen, quest rewards, tooltips). The code identifiers stay `gold` and `silver`.
- Display names live in a config/localization file, not hardcoded in components, so they can be renamed or translated without code changes.
- Plural forms: Aureus → "Aurei", Denarius → "Denarii" (Latin). `TODO(spec)`: use the Latin plurals in the UI, or keep the singular form with the number (for example "1,250 Denarius")?

## 3. Sources of Income

### 3.1 Silver
Earned from agriculture, livestock and fishing activities:

- Farming (harvesting and other farm jobs that give rewards).
- Selling crops.
- Selling livestock and livestock products.
- Other agriculture/fishing activities (for example fishing, aquaculture).

### 3.2 Gold
There are only **two** valid sources:

1. Completing **quests** that reward gold.
2. **Exchanging** from silver as described in section 4.

Selling crops/livestock and regular farm activities **do not** pay out gold.

### 3.3 Exchange permit
Obtainable only through **special quests**. It is not sold in shops, cannot be crafted, and does not drop from regular activities.

## 4. Exchange Rules

**Formula per exchange:**

```
1000 silver + 1 exchange_permit  →  1 gold
```

- Each exchange consumes exactly **1000 silver** and **1 permit**, and grants **1 gold**.
- Exchanging multiple times (quantity `n`): consumes `n × 1000` silver and `n` permits, grants `n` gold.
- Only a **whole number** of exchanges is allowed. No partial exchange (for example, 1500 silver can be exchanged once; the remaining 500 silver is kept).
- The permit is consumed on a successful exchange and is never refunded.

## 5. Conditions & Error Handling

An exchange request succeeds only when all conditions are met:

| # | Condition | Error code on violation |
|---|---|---|
| 1 | `n` is an integer ≥ 1 | `INVALID_QUANTITY` |
| 2 | `silver ≥ n × 1000` | `NOT_ENOUGH_SILVER` |
| 3 | `exchange_permit ≥ n` | `NOT_ENOUGH_PERMIT` |
| 4 | `gold + n` does not exceed the cap (if any) | `GOLD_CAP_REACHED` |

Principle: **validate everything first, and change state only when every condition passes.** A failed exchange changes nothing (silver, gold and permits stay the same), so the action is atomic.

## 6. Examples

| Silver | Permits | Request | Result |
|---|---|---|---|
| 1000 | 1 | exchange 1 | Success: silver 0, permits 0, gold +1 |
| 2500 | 1 | exchange 1 | Success: silver 1500, permits 0, gold +1 |
| 2500 | 3 | exchange 2 | Success: silver 500, permits 1, gold +2 |
| 999 | 5 | exchange 1 | Error `NOT_ENOUGH_SILVER`, nothing changes |
| 5000 | 0 | exchange 1 | Error `NOT_ENOUGH_PERMIT`, nothing changes |
| 5000 | 3 | exchange 4 | Error `NOT_ENOUGH_PERMIT` (needs 4 permits, has 3) |
| 3000 | 3 | exchange 0 or -1 | Error `INVALID_QUANTITY` |

## 7. Edge Cases to Test

- Exact threshold: exactly 1000 silver + 1 permit can be exchanged; 999 silver cannot.
- Enough silver but not enough permits, and the reverse.
- Multiple exchanges: enough for `n` but not for `n + 1`.
- `n` of 0, negative, decimal, `NaN`, `undefined`: rejected, state unchanged.
- Very large silver balance: no overflow, no rounding errors (integers only).
- A failed exchange changes no balance.
- Two consecutive exchanges: total consumption equals the sum of each one.
- The rate comes from configuration; changing the configuration changes the result (1000 is not hardcoded in logic).

## 8. Design Rules (project conventions)

- **Data-driven:** the rate (`1000`), permits per exchange (`1`) and gold granted per exchange (`1`) live in a config file, not hardcoded in logic.
- **Results, not exceptions:** the action returns a success/failure result with the error codes from section 5.
- **Events:** on a successful exchange, emit an event (for example `CurrencyExchanged { silverSpent, permitsSpent, goldGained }`). The logic never imports UI/audio/quests.
- **Serializable:** silver, gold and permit balances are plain JSON and can be saved and loaded safely.
- **Single source of truth:** the HUD (RXF-002) only **reads** balances; every change goes through the exchange service.

## 9. Open Questions

- `TODO(spec)`: Can gold be exchanged back to silver? (Default: **no**.) -> Yes
- `TODO(spec)`: Is there a maximum cap for silver/gold/permits? If so, how much? Max 100 Aureus
- `TODO(spec)`: Do permits expire? Do they stack in the inventory? -> No expired, allow stack but 1 permit just able to exchange 10 times.
- `TODO(spec)`: Can permits be transferred or gifted to other players? (Default: **no**.) -> Yes
- `TODO(spec)`: Where does the exchange happen (NPC, bank, menu)? Is there an unlock or minimum level requirement? -> In the bank; but build the black market that has 15% rate arrested by governor -> If arrested, lost all of silver; if not can exchange more gold by 800 silver = 1 gold
- `TODO(spec)`: Is there an exchange fee/tax or a daily exchange limit? -> No fee
- `TODO(spec)`: Which special quests grant permits, how many per quest, and can they be repeated? -> define later
- `TODO(spec)`: Are regular quest gold rewards balanced against the 1000 silver = 1 gold rate? -> define later
- Add the popup that explain the rule

## 10. Out of Scope (this document)

Crop/livestock selling price formulas, the specific quest list, the exchange screen UI, sound/effects, overall economy balancing.