import { FruitSlot, isFlowerVisual, isRootVisual, Ripeness, Season, SeasonVisual, TreeStageState, TreeVisualDefinition, TreeVisualState } from '@farming/index';
import { Container, Sprite } from 'pixi.js';
import { rootLeafLift } from '../assets/tree/root-painter';
import { RenderContext } from '../core/render-context';
import { canopyCentre, treeGeometry, TreeGeometry } from '../assets/tree/tree-geometry.func';
import { selectFruitSlots, slotJitter, variantTint } from './fruit-slots.func';
import { hashUnit } from '@core/graphics/seeded-random.func';
import { textureStateOf } from '../assets/tree-state.func';
import { blossomKey, bloomVariantId, fruitKey, KeyLookup, resolveTreeParts, TREE_SHADOW_KEY, treeBoughsKey, treeBoughsSeasonKey, treeCanopyKey, treeFlowerKey, treeCanopySeasonKey, treeFrontKey, treeFrontSeasonKey, treeSupportKey, treeWitheredKey } from '../assets/tree/tree-texture-key.func';
import { hasHangingBoughs, TreeShapeVariant, treeShapeVariant, treeVariantIndex, variantSlotPosition } from '../assets/tree/tree-variant.func';
import { ObjectPool } from '../core/object-pool';
import { FruitSprite } from './fruit-sprite';

const NO_TINT = 0xffffff;
const SHADOW_WIDTH_FRACTION = 0.8;
const BLOSSOM_SPREAD = 0.7;
const BLOSSOM_SALT = 200;
const SWAY_SALT = 100;
const FULL_TURN = Math.PI * 2;
const NO_LOOK: SeasonVisual = {};
/** Buds on a flower plant that is not in bloom yet (young roots of a root crop), over `fruit.maxVisible`. */
const BUD_SHARE = 0.5;

const warnedSlotShortage = new Set<string>();

export type FruitExit = 'pick' | 'fall';

/**
 * One tree: shadow, trunk and a crown (hanging boughs, canopy, blossom, fruits) that sways as a unit around the canopy base.
 * Anchored bottom-centre at its own origin. `setState` always produces the final look; animations are layered on
 * top by `TreeRenderer`.
 */
export class TreeView extends Container {
  public readonly shadow = new Sprite();
  /** Post or trellis of a climbing plant, behind everything; never changes with growth and never withers. */
  public readonly support = new Sprite();
  public readonly trunk = new Sprite();
  /** Rotates around the canopy base for the idle sway. */
  public readonly crown = new Container();
  /** Leafy boughs hanging behind the canopy, when the species has them; tinted like the canopy. */
  public readonly boughs = new Sprite();
  public readonly canopy = new Sprite();
  public readonly blossom = new Container();
  public readonly fruits = new Container();
  /** Foliage in front of the fruit, when the species has it; tinted like the canopy. */
  public readonly front = new Sprite();
  public state: TreeVisualState = 'young';

  private _visual: TreeVisualDefinition | null = null;
  private _x = 0;
  private _y = 0;
  private _variantTint = NO_TINT;
  private _geometry: TreeGeometry | null = null;
  /** This tree's shape variant (canopy size, bough layout), picked when it is planted. */
  private _variant = 0;
  private _active: FruitSprite[] = [];
  private readonly _leaving = new Set<FruitSprite>();
  private readonly _blossoms: Sprite[] = [];
  private readonly _lookup: KeyLookup;

  constructor(
    private readonly _ctx: RenderContext,
    private readonly _fruitPool: ObjectPool<FruitSprite>,
  ) {
    super();
    this.eventMode = 'none';
    this.shadow.anchor.set(0.5);
    this.support.anchor.set(0.5, 1);
    this.trunk.anchor.set(0.5, 1);
    this.boughs.anchor.set(0.5, 1);
    this.canopy.anchor.set(0.5, 1);
    this.front.anchor.set(0.5, 1);
    this.fruits.sortableChildren = true;
    this.crown.addChild(this.boughs, this.canopy, this.fruits, this.front, this.blossom);
    this.addChild(this.shadow, this.support, this.trunk, this.crown);
    this._lookup = { hasAtlas: (key) => _ctx.textures.hasAtlas(key), has: (key) => _ctx.textures.has(key) };
  }

  /** Visible fruit sprites (not counting ones animating out). */
  public get fruitCount(): number {
    return this._active.length;
  }

  public get fruitSprites(): readonly FruitSprite[] {
    return this._active;
  }

  /** Fruit sprites still animating out; they return to the pool when done. */
  public get leavingFruitCount(): number {
    return this._leaving.size;
  }

  public get geometry(): TreeGeometry | null {
    return this._geometry;
  }

  /**
   * Ties the view to a species and tile; the per-tree variation (tint, slots) is seeded from the tile, and the shape
   * variant also from the planting day, so a tree replanted on the same tile can look different.
   */
  /** Bloom colour of the plant (see `CropInstance.colorIndex`); a colour the species lacks falls back to its own. */
  public colorIndex = 0;

  public bind(visual: TreeVisualDefinition, x: number, y: number, plantedOnDay = 0): void {
    this._visual = visual;
    this._x = x;
    this._y = y;
    const { worldSeed, tree } = this._ctx.config;
    this._variant = treeVariantIndex(worldSeed, x, y, plantedOnDay, Math.max(1, Math.round(tree.shapeVariants)));
    this._variantTint = variantTint(visual.canopy.variantColors, this._ctx.config.worldSeed, x, y);
  }

  /**
   * Applies a state's final look: textures, tint, apples (`fruitCount` defaults to `fruit.maxVisible`). A withered
   * climbing plant keeps the height of the growth stage it died at (`diedAt`, default mature).
   */
  public setState(state: TreeVisualState, season?: Season, fruitCount?: number, diedAt: TreeStageState = 'mature'): void {
    const visual = this._visual;
    if (!visual) return;
    const { textures, config } = this._ctx;
    const textureState = textureStateOf(state);
    const look = this._look(visual, state, season);
    const parts = resolveTreeParts(visual.keyPrefix, textureState, look === NO_LOOK ? undefined : season, this._lookup);
    const base = treeGeometry(visual, textureState, config.tree.unitPx);
    const turned = season !== undefined && parts.canopy === treeCanopySeasonKey(visual.keyPrefix, textureState, season);
    const canopyKey = (index: number) => (turned ? treeCanopySeasonKey(visual.keyPrefix, textureState, season, index) : treeCanopyKey(visual.keyPrefix, textureState, index));
    // The variant applies only where its texture exists (placeholder art); an atlas or the seasonal canopy of a climber keeps the base shape.
    const variantKey = canopyKey(this._variant);
    const varied = this._variant > 0 && parts.canopy === canopyKey(0) && this._lookup.has(variantKey);
    const variant = varied ? this._variant : 0;
    const shape = treeShapeVariant(visual.keyPrefix, variant, config.tree.shapeJitter);
    const geometry = varied ? treeGeometry(visual, textureState, config.tree.unitPx, shape) : base;

    this.state = state;
    this._geometry = geometry;
    const supportKey = treeSupportKey(visual.keyPrefix);
    this.support.visible = this._lookup.has(supportKey);
    if (this.support.visible) this.support.texture = textures.get(supportKey);
    const diedKey = treeWitheredKey(visual.keyPrefix, diedAt);
    this.trunk.texture = textures.get(state === 'withered' && this._lookup.has(diedKey) && !this._lookup.hasAtlas(parts.trunk) ? diedKey : parts.trunk);
    this.trunk.tint = NO_TINT;
    this.canopy.visible = parts.canopy !== null && !look.bare;
    if (parts.canopy) this.canopy.texture = textures.get(varied ? variantKey : parts.canopy);
    const seasonBoughs = turned ? treeBoughsSeasonKey(visual.keyPrefix, textureState, season, variant) : null;
    const boughsKey = seasonBoughs && this._lookup.has(seasonBoughs) ? seasonBoughs : treeBoughsKey(visual.keyPrefix, textureState, variant);
    this.boughs.visible = this.canopy.visible && this._lookup.has(boughsKey);
    if (this.boughs.visible) this.boughs.texture = textures.get(boughsKey);
    const frontKey = turned ? treeFrontSeasonKey(visual.keyPrefix, textureState, season) : treeFrontKey(visual.keyPrefix, textureState, variant);
    this.front.visible = this.canopy.visible && this._lookup.has(frontKey);
    if (this.front.visible) this.front.texture = textures.get(frontKey);
    // The bough texture stands on the ground; the crown origin is the canopy base.
    this.boughs.position.set(-geometry.canopyBase.x, -geometry.canopyBase.y);
    this.setFoliageTint(look.tint ?? this._variantTint);
    this.setSway(0);
    this._placeShadow(geometry);
    if (visual.flower) this._layoutFlowers(visual, geometry, state === 'young' || state === 'mature');
    else this._layoutBlossoms(geometry, look.blossom === true);

    // A root crop shows its root still small until it can be pulled, as a flower shows buds.
    const budding = (isFlowerVisual(visual) || isRootVisual(visual)) && (state === 'young' || state === 'mature');
    if (budding) {
      this._layoutFruits(visual, { base, geometry, shape, boughs: false }, Math.ceil(visual.fruit!.maxVisible * BUD_SHARE), 'unripe');
      this._raiseLeaves(visual, 'unripe');
      return;
    }
    const wanted = state === 'fruiting' && visual.fruit ? (fruitCount ?? visual.fruit.maxVisible) : 0;
    this._layoutFruits(visual, { base, geometry, shape, boughs: textureState === 'mature' && hasHangingBoughs(visual) }, wanted);
    this._raiseLeaves(visual, 'ripe');
  }

  /** Size and fade of the growing part: the whole tree, or the plant alone where it stands on a support. */
  public setPulse(scale: number, alpha: number): void {
    const parts = this.support.visible ? [this.trunk, this.crown] : [this];
    parts.forEach((part) => {
      part.scale.set(scale);
      part.alpha = alpha;
    });
  }

  /** Brings the shadow in line with the light of the season. */
  public refreshShadow(): void {
    const { config, light } = this._ctx;
    this.shadow.alpha = Math.min(1, config.tree.shadowAlpha * (light?.shadow ?? 1));
  }

  /** Tints every leafy part (canopy, its front part and hanging boughs) together. */
  public setFoliageTint(tint: number): void {
    this.canopy.tint = tint;
    this.boughs.tint = tint;
    this.front.tint = tint;
  }

  /** Staggered scale-in of every visible apple. */
  public popInFruits(staggerMs: number): void {
    this._active.forEach((fruit, i) => {
      fruit.scale.set(0);
      void fruit.playPopIn(i * staggerMs);
    });
  }

  /** Detaches the current apples and animates them out (picked or dropped); they return to the pool when done. */
  public detachFruits(exit: FruitExit, staggerMs: number): void {
    const groundY = -this.crown.y;
    this._active.splice(0).forEach((fruit, i) => {
      this._leaving.add(fruit);
      const done = () => {
        this._leaving.delete(fruit);
        this._fruitPool.release(fruit);
      };
      if (exit === 'fall') void fruit.playFall(groundY, i * staggerMs, done);
      else void fruit.playPick(i * staggerMs, done);
    });
  }

  /**
   * Sway of the whole crown (boughs, canopy, apples); `angle` in radians. `bend` tilts the trunk around its foot, and the
   * crown stays on top of it.
   */
  public setSway(angle: number, bend = 0): void {
    this.crown.rotation = angle;
    this.trunk.rotation = bend;
    if (!this._geometry) return;
    const { x, y } = this._geometry.canopyBase;
    this.crown.position.set(x * Math.cos(bend) - y * Math.sin(bend), x * Math.sin(bend) + y * Math.cos(bend));
  }

  /** Completes every running apple animation so the next event starts from a clean state. */
  public settle(): void {
    [...this._active, ...this._leaving].forEach((fruit) => fruit.settle());
  }

  /** Back to a neutral state for the pool; all apples return to their pool. */
  public reset(): void {
    this.settle();
    this._active.splice(0).forEach((fruit) => this._fruitPool.release(fruit));
    this._leaving.forEach((fruit) => this._fruitPool.release(fruit));
    this._leaving.clear();
    this.blossom.visible = false;
    this.setSway(0);
    [this, this.trunk, this.crown].forEach((part) => {
      part.alpha = 1;
      part.scale.set(1);
    });
    this.visible = true;
    this._visual = null;
    this._geometry = null;
    this.removeFromParent();
  }

  /**
   * The leaf rosette of a root crop grows from the crown of the root it stands on, so it rises with the visible root
   * (none for a seedling, a little for a young root, the whole crown once ripe). Other plants keep it on the canopy base.
   */
  private _raiseLeaves(visual: TreeVisualDefinition, ripeness: Ripeness): void {
    const onRoot = isRootVisual(visual) && visual.canopy.shape === 'basal_leaves' && this._active.length > 0;
    const lift = onRoot ? rootLeafLift(this._ctx.textures.get(fruitKey(visual.fruit!.fruitId, ripeness)).height) : 0;
    this.canopy.y = -lift;
    this.front.y = -lift;
  }

  private _look(visual: TreeVisualDefinition, state: TreeVisualState, season: Season | undefined): SeasonVisual {
    if (!this._ctx.config.tree.enableSeasonalVisuals || !season) return NO_LOOK;
    if (state !== 'mature' && state !== 'fruiting') return NO_LOOK;
    const look = visual.seasonal?.[season] ?? NO_LOOK;
    // Ripe fruit is what the player looks for: it never hides behind blossom or on a bare tree.
    return state === 'fruiting' && look !== NO_LOOK ? { tint: look.tint, leafColor: look.leafColor } : look;
  }

  private _placeShadow(geometry: TreeGeometry): void {
    const { textures, config } = this._ctx;
    this.shadow.texture = textures.get(TREE_SHADOW_KEY);
    this.refreshShadow();
    this.shadow.scale.set((geometry.box.width * SHADOW_WIDTH_FRACTION) / config.tileSize);
  }

  private _layoutBlossoms(geometry: TreeGeometry, show: boolean): void {
    this.blossom.visible = show;
    if (!show) return;
    const { config, textures } = this._ctx;
    const centre = canopyCentre(geometry);
    this._showBlossoms(config.tree.blossomCount);
    for (let i = 0; i < config.tree.blossomCount; i++) {
      const sprite = this._blossoms[i];
      sprite.texture = textures.get(blossomKey(i % config.tree.blossomVariants));
      sprite.position.set(
        centre.x + (hashUnit(config.worldSeed, this._x, this._y, BLOSSOM_SALT + i * 2) - 0.5) * geometry.canopy.width * BLOSSOM_SPREAD,
        centre.y + (hashUnit(config.worldSeed, this._x, this._y, BLOSSOM_SALT + i * 2 + 1) - 0.5) * geometry.canopy.height * BLOSSOM_SPREAD,
      );
    }
  }

  /** The species' own flowers, one on each stem end where fruit will hang; the slots shrink with the crown of a younger plant. */
  private _layoutFlowers(visual: TreeVisualDefinition, geometry: TreeGeometry, show: boolean): void {
    const slots = visual.fruit?.slots ?? [];
    this.blossom.visible = show;
    if (!show) return;
    const { config, textures } = this._ctx;
    const mature = treeGeometry(visual, 'mature', config.tree.unitPx).canopy;
    const centre = canopyCentre(geometry);
    const fruitTop = visual.fruit ? textures.get(fruitKey(visual.fruit.fruitId, 'ripe')).height / 2 : 0;
    this._showBlossoms(slots.length);
    slots.forEach((slot, i) => {
      const sprite = this._blossoms[i];
      sprite.texture = textures.get(treeFlowerKey(visual.keyPrefix));
      sprite.position.set(
        centre.x + (slot.x * config.tree.unitPx * geometry.canopy.width) / mature.width,
        centre.y + ((slot.y * config.tree.unitPx - fruitTop) * geometry.canopy.height) / mature.height,
      );
    });
  }

  /** Makes exactly `count` blossom sprites visible, creating the missing ones (views are pooled across species). */
  private _showBlossoms(count: number): void {
    while (this._blossoms.length < count) {
      const sprite = new Sprite();
      sprite.anchor.set(0.5);
      this._blossoms.push(sprite);
      this.blossom.addChild(sprite);
    }
    this._blossoms.forEach((sprite, i) => (sprite.visible = i < count));
  }

  /** `base` is the species' own shape, `geometry` this tree's variant; fruit on a hanging bough follows that bough. */
  private _layoutFruits(
    visual: TreeVisualDefinition,
    layout: { base: TreeGeometry; geometry: TreeGeometry; shape: TreeShapeVariant; boughs: boolean },
    wanted: number,
    ripeness: Ripeness = 'ripe',
  ): void {
    const fruit = visual.fruit;
    const { config } = this._ctx;
    const slots: readonly FruitSlot[] = fruit && fruit.slots.length > 0 ? fruit.slots : config.tree.defaultFruitSlots;
    const shown = fruit ? Math.min(wanted, fruit.maxVisible, slots.length) : 0;
    // Grain stalks, flowers, roots and climbers fill their slots in data order, which keeps the plant even for any count; other fruit picks at random.
    const chosen = fruit?.shape === 'stalk' || fruit?.shape === 'bloom' || fruit?.shape === 'root' || visual.canopy.shape === 'vines' ? Array.from({ length: shown }, (_, i) => i) : selectFruitSlots(slots.length, shown, config.worldSeed, this._x, this._y);
    if (fruit && fruit.maxVisible > slots.length && !warnedSlotShortage.has(visual.keyPrefix)) {
      warnedSlotShortage.add(visual.keyPrefix);
      console.warn(`[render] "${visual.keyPrefix}" wants ${fruit.maxVisible} visible fruit but has ${slots.length} slots; using ${slots.length}`);
    }

    // Slots are authored for the mature plant; the buds of a younger one keep their roots on the ground of its smaller crown.
    const grown = treeGeometry(visual, 'mature', config.tree.unitPx).canopy;
    const fit = ripeness === 'unripe' ? { x: layout.base.canopy.width / grown.width, y: layout.base.canopy.height / grown.height } : { x: 1, y: 1 };
    while (this._active.length > chosen.length) this._fruitPool.release(this._active.pop()!);
    chosen.forEach((slotIndex, i) => {
      let sprite = this._active[i];
      if (!sprite) {
        sprite = this._fruitPool.acquire();
        this._active.push(sprite);
        this.fruits.addChild(sprite);
      }
      const slot = slots[slotIndex];
      const jitter = slotJitter(config.worldSeed, this._x, this._y, slotIndex, config.tree.slotJitter);
      // A slot tilt uses the fruit drawn leaning at that angle, where the species has one (else it hangs upright).
      const tilt = Math.round(slot.tilt ?? 0);
      // All blooms of a plant share the colour it was planted with.
      const looked = bloomVariantId(fruit!.fruitId, this.colorIndex);
      const fruitId = this._lookup.has(fruitKey(looked, ripeness)) ? looked : fruit!.fruitId;
      sprite.configure(fruitId, ripeness, tilt !== 0 && this._lookup.has(fruitKey(fruitId, ripeness, tilt)) ? tilt : 0);
      const at = variantSlotPosition({ x: slot.x * fit.x + jitter.x, y: slot.y * fit.y + jitter.y }, config.tree.unitPx, layout.base, layout.geometry, layout.shape, layout.boughs);
      sprite.position.set(at.x, at.y);
      sprite.zIndex = sprite.y;
      sprite.swayPhase = hashUnit(config.worldSeed, this._x, this._y, SWAY_SALT + slotIndex) * FULL_TURN;
    });
  }
}
