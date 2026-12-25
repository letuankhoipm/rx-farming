import { AnimalSpecies } from '../model/livestock.types';
import { Animal } from './animal';
import { AnimalCatalog } from './animal-catalog';
import { Cattle } from './cattle';
import { Poultry } from './poultry';
import { Swine } from './swine';
import { WoolAnimal } from './wool-animal';

export type AnimalClass = new (species: AnimalSpecies) => Animal;

/** Model classes by the `model` name of the data. A species without its own behaviour uses its category's class. */
export const DEFAULT_ANIMAL_MODELS: Readonly<Record<string, AnimalClass>> = {
  poultry: Poultry,
  cattle: Cattle,
  swine: Swine,
  wool: WoolAnimal,
};

/**
 * Builds the model of a species from its data: `AnimalFactory.create('pig')` is a `Swine`. Models hold no state, so each
 * species has one, made on first use. A new species needs only data; one with behaviour of its own adds a subclass and
 * `register`s it under the `model` name its data gives.
 */
export class AnimalFactory {
  private static _default: AnimalFactory | null = null;

  private readonly _classes: Map<string, AnimalClass>;
  private readonly _models = new Map<string, Animal>();

  constructor(
    public readonly catalog: AnimalCatalog = new AnimalCatalog(),
    classes: Readonly<Record<string, AnimalClass>> = DEFAULT_ANIMAL_MODELS,
  ) {
    this._classes = new Map(Object.entries(classes));
  }

  /** The factory of the game's own data. */
  public static get default(): AnimalFactory {
    return (AnimalFactory._default ??= new AnimalFactory());
  }

  /** The model of a species of the game's own data; undefined for an unknown id. */
  public static create(speciesId: string): Animal | undefined {
    return AnimalFactory.default.create(speciesId);
  }

  public register(model: string, type: AnimalClass): void {
    this._classes.set(model, type);
    this._models.clear();
  }

  public create(speciesId: string | null | undefined): Animal | undefined {
    const species = this.catalog.get(speciesId);
    if (!species) return undefined;
    let model = this._models.get(species.id);
    if (!model) {
      const type = this._classes.get(species.model) ?? this._classes.get(species.category) ?? Poultry;
      model = new type(species);
      this._models.set(species.id, model);
    }
    return model;
  }

  public all(): Animal[] {
    return this.catalog.all().map((species) => this.create(species.id) as Animal);
  }
}
