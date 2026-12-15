import { PlayerHudState } from './player-hud-state';

/** Where the HUD reads the player from. Provide an implementation for this token; the HUD never writes to it. */
export abstract class PlayerHudService {
  abstract readonly state: PlayerHudState;
}
