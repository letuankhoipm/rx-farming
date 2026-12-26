import { SeafoodSpecies } from '../model/sea-farm.types';
import { Cephalopod } from './cephalopod';
import { Crab } from './crab';
import { Crustacean } from './crustacean';
import { Fish } from './fish';
import { Seafood } from './seafood';
import { SeafoodCatalog } from './seafood-catalog';
import { Shellfish } from './shellfish';
import { Shrimp } from './shrimp';

export type SeafoodClass = new (species: SeafoodSpecies) => Seafood;

/** Model classes by the `model` name of the data. A species without its own behaviour uses its category's class. */
export const DEFAULT_SEAFOOD_MODELS: Readonly<Record<string, SeafoodClass>> = {
  fish: Fish,
  crustacean: Crustacean,
  shrimp: Shrimp,
  crab: Crab,
  cephalopod: Cephalopod,
  shellfish: Shellfish,
};

/**
 * Builds the model of a species from its data: `SeafoodFactory.create('mud_crab')` is a `Crab`. Models hold no state, so
 * each species has one, made on first use. A new species needs only data; one with behaviour of its own adds a subclass
 * and `register`s it under the `model` name its data gives.
 */
export class SeafoodFactory {
  private static _default: SeafoodFactory | null = null;

  private readonly _classes: Map<string, SeafoodClass>;
  private readonly _models = new Map<string, Seafood>();

  constructor(
    private readonly _catalog: SeafoodCatalog = new SeafoodCatalog(),
    classes: Readonly<Record<string, SeafoodClass>> = DEFAULT_SEAFOOD_MODELS,
  ) {
    this._classes = new Map(Object.entries(classes));
  }
  /** The data of a species; `undefined` for an unknown id. */
  public species(id: string | null | undefined): SeafoodSpecies | undefined {
    return this._catalog.get(id);
  }

  /** The data of every species, in catalogue order. */
  public allSpecies(): SeafoodSpecies[] {
    return this._catalog.all();
  }


  /** The factory of the game's own data. */
  public static get default(): SeafoodFactory {
    return (SeafoodFactory._default ??= new SeafoodFactory());
  }

  /** The model of a species of the game's own data; undefined for an unknown id. */
  public static create(speciesId: string): Seafood | undefined {
    return SeafoodFactory.default.create(speciesId);
  }

  public register(model: string, type: SeafoodClass): void {
    this._classes.set(model, type);
    this._models.clear();
  }

  public create(speciesId: string | null | undefined): Seafood | undefined {
    const species = this._catalog.get(speciesId);
    if (!species) return undefined;
    let model = this._models.get(species.id);
    if (!model) {
      const type = this._classes.get(species.model) ?? this._classes.get(species.category) ?? Fish;
      model = new type(species);
      this._models.set(species.id, model);
    }
    return model;
  }

  public all(): Seafood[] {
    return this._catalog.all().map((species) => this.create(species.id) as Seafood);
  }
}
