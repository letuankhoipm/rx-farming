import { Seafood } from './seafood';

/** Clams, oysters and snails: most filter the water and never need feeding (`feedType: null`); snails crawl slowly. */
export class Shellfish extends Seafood {
  protected override movingShare(): number {
    return 0.2;
  }
}
