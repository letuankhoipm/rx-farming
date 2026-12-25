import { Seafood } from './seafood';

/** Squid dart about in short jets; they follow the base rules and rest more than fish. */
export class Cephalopod extends Seafood {
  protected override movingShare(): number {
    return 0.4;
  }
}
