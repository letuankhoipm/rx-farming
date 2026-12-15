export interface CurrencyConfig {
  id: 'gold' | 'silver';
  /** Name shown to players. */
  name: string;
  icon: string;
}

/** In display order. */
// TODO(spec): use the Latin plurals (Aurei, Denarii)? The singular is used for every amount.
// TODO(spec): gold is capped at 100 (money-exchange.md §9); should the HUD show the cap?
export const CURRENCIES: readonly CurrencyConfig[] = [
  { id: 'gold', name: 'Aureus', icon: '/assets/icons/currency/gold.png' },
  { id: 'silver', name: 'Denarius', icon: '/assets/icons/currency/silver.png' },
];
