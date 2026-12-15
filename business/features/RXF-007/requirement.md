# RXF-007: Remove tool

A toolbar tool that clears a plant from its plot.

- The REMOVE toolbar button turns the tool on; pressing it again, or choosing a seed, turns it off. While it is on, the button looks pressed and the hovered plot is red.
- Clicking a withered (dead) plant removes it at once.
- Clicking a plant in any other state (growing or ripe) first asks the player to confirm. Cancel, the close button, the backdrop and Escape keep the plant.
- Clicking a plot without a plant does nothing. No tilling, planting or harvesting happens while the tool is on.
- The plot is left tilled. Removing costs `clearEnergyCost`, gives no produce and no seed back, and emits `CropCleared`.
- `PlantingService.removeCrop` does not ask; the confirmation belongs to the UI. `clearCrop` still accepts withered crops only.
