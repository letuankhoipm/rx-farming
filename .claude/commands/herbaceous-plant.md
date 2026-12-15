---
description: Tạo một cây thân thảo/thân giả mới (kiểu chuối, lúa, dừa) bằng dữ liệu, theo .claude/rules/herbaceous-plant.md
argument-hint: <loài> [thân=#hex] [cao-thân=tile] [rộng-thân=tile] [tán=WxH] [lá=#hex] [số-lá=N] [rũ=0..1] [phủ=0..0.9] [kiểu-thân=stem|cane] [kiểu-lá=xé|nguyên|lông-chim|khóm] [lá-mảnh=0.2..2] [dáng-quả=bunch|crescent|round|pear|coconut|panicle] [quả=#hex] [cỡ-quả=N] [buồng=min-max] [trái-mỗi-buồng=N] [mùa-tốt=hạ] [mùa-xấu=đông] [thời-tiết-tốt=mưa] [thời-tiết-xấu=bão,tuyết] [nghiêng=trong,ngoài] [cong=0..0.5] [mùa=...] [ngày=sapling,young] [mọc-lại=N] [cấp=N]
---

Tạo cây thân thảo mới trong RxFarming với tham số: `$ARGUMENTS`

## 1. Đọc trước khi làm

- `.claude/rules/herbaceous-plant.md`: mô hình `herbaceous_plant`, cách đặt buồng có `tilt`, cơ chế `fruitSet`, phần vẽ.
- `.claude/rules/fruit-tree.md`: luật chung (chỉ thêm dữ liệu, slot, kiểm tra).
- `src/app/farming/data/crop-prototypes.json` (`herbaceous_plant`, `banana_plant`) và `crops.json` (`banana_tree`).
- Nếu người dùng đính kèm ảnh, xem ảnh trước để lấy màu thân, màu lá, độ rộng tán, độ rũ của lá và dáng quả.

## 2. Đọc tham số

Tham số đầu tiên là **tên loài**, bắt buộc. Đổi sang id tiếng Anh `snake_case` (ví dụ `chuối` → `banana`, `dừa` → `coconut`, `lúa` → `rice`). Nếu thiếu tên loài thì hỏi lại. Thiếu tham số nào thì suy ra từ loài thật và ảnh, nếu không được thì dùng giá trị của chuối. Các tham số có dạng `khoá=giá trị`; mô tả tự do cũng được hiểu theo bảng dưới.

| Tham số | Trường dữ liệu | Mặc định (chuối) |
|---|---|---|
| `thân=#hex` | `visual.trunk.color`. Các tông thân tự suy ra bằng `stemTones` | `#6e9e3a` |
| `cao-thân`, `rộng-thân` | `trunk.height`, `trunk.width` (tile). Thân cao ≥ 3 lần thân rộng | 1.76 / 0.3 |
| `tán=WxH` | `canopy.sizeByState.mature`. Sapling, young và withered chỉnh theo tỉ lệ | 3.38×3.5 |
| `lá=#hex` | `canopy.baseColor` | `#3e9a3a` |
| `số-lá` | `canopy.fronds.count` (tối đa 16) | 9 |
| `rũ` | `fronds.droop` (0 là dựng thẳng, 1 là rũ tận đáy) | 0.85 |
| `phủ` | `fronds.drape` (phần thân bị tán che, 0..0.9) | 0.62 |
| `kiểu-thân` | `trunk.style`: `stem` (một thân giả) hoặc `cane` (bụi nhiều thân có đốt, như mía, tre) | `stem` |
| `kiểu-lá` | `xé` = lá chuối; `nguyên` = `fronds.torn: false` (lá liền, đầu nhọn); `lông-chim` = `fronds.leaflets: true` (dừa); `khóm` = `canopy.shape: "blades"` (lá mọc từ gốc như lúa) | `xé` |
| `lá-mảnh` | `fronds.blade` (độ rộng phiến lá so với lá chuối) | 1 (mía 0.35) |
| `dáng-quả` | `visual.fruit.shape` | `bunch` |
| `quả=#hex` | `fruit.ripeness.ripe`. `unripe` và `ripening` tự suy ra | Màu chín thật |
| `cỡ-quả` | `fruit.scale` | 1.7 |
| `buồng=min-max` | `fruitSet.min` / `max`; cũng là `fruit.maxVisible` (= max) và số slot | 1-4 |
| `trái-mỗi-buồng` | `fruitSet.perFruit`. Đặt `yield` = min·perFruit .. max·perFruit | 10 |
| `mùa-tốt`, `mùa-xấu` | `fruitSet.season`: tốt +1, xấu −1 (`++`/`--` là ±2). Mùa không nêu là 0 | hạ +1, đông −1 |
| `thời-tiết-tốt`, `thời-tiết-xấu` | `fruitSet.weather` (sunny, cloudy, rainy, stormy, snowy), cùng quy ước | mưa +1, bão −1, tuyết −1 |
| `nghiêng=trong,ngoài` | `tilt` (độ) của buồng trong và buồng ngoài. Bên trái dương, bên phải âm | 12,35 |
| `cong` | `fruit.bend` | 0.1 |
| `mùa`, `ngày`, `mọc-lại`, `cấp` | `seasons`, `stages`, `regrow.daysToRegrow`, `requiredFarmingLevel` | Kế thừa |

Bỏ `fruitSet` nếu người dùng muốn sản lượng cố định theo `yield`, ví dụ `buồng=không`.

## 3. Thực hiện

1. Chọn cấp dữ liệu:
   - Nếu loài có thể có nhiều giống (chuối tiêu, chuối sứ; dừa xiêm, dừa ta), tạo prototype `<loài>_plant` trong `crop-prototypes.json` với `"prototype": "herbaceous_plant"`, rồi tạo entry trong `crops.json` tham chiếu tới nó.
   - Nếu không, entry trong `crops.json` dùng thẳng `"prototype": "herbaceous_plant"`.
   - Chỉ ghi những gì khác prototype.
   - Đặt `id` = `<loài>_tree` (hoặc `<loài>_plant` nếu loài không phải là cây), `displayName` = `crop.<id>`, `seedItemId` = `<loài>_sapling` (hoặc `_seed`), `harvestItemId` = `<loài>`, `visual.keyPrefix` = `tree_<loài>`.
2. Đặt slot buồng theo mục 3 của rule herbaceous:
   - Tính đỉnh thân, điểm đầu buồng T, rồi tâm buồng `(T.x - b·sinθ, T.y + b·cosθ)`.
   - Buồng chụm đầu vào thân. Mỗi bên chia đều số buồng; buồng ngoài thấp hơn, lệch ra ngoài và nghiêng nhiều hơn buồng trong.
3. Validation phải qua:
   - `fruitSet.max` ≤ `fruit.maxVisible`.
   - Mỗi độ lệch là số nguyên trong `-3..3`.
   - `tilt` trong khoảng ±180 (gần ±180 là quả dựng đứng), `bend` trong khoảng 0..0.5, `drape` trong khoảng 0..0.9.
4. Loài không khớp hình có sẵn (`stem` + `fronds` + quả `bunch`/`crescent`/`round`/`pear`):
   - **Dừa**: thân cao, mảnh và hơi nâu (`thân=#8a7a4a`). Lá xẻ lông chim, xoè đều. Quả là chùm quả tròn lớn: dùng `dáng-quả=round` với nhiều slot sát đỉnh thân, hoặc thêm dáng chùm dừa.
   - **Lúa**: cây bụi thấp, lá mảnh, quả là bông lúa rủ. Đã có: tán `blades`, quả `panicle` (xem `rice_plant`).
   - **Mía**: đã có, xem `sugarcane_plant`. Dùng `kiểu-thân=cane`, `kiểu-lá=nguyên`, `lá-mảnh=0.35`. Bông cờ dựng đứng: `panicle` màu trắng tím, `tilt` ±160..±172. Mỗi cây ra 1–4 cây mía trổ cờ, mỗi cây mía cho 3 đơn vị.
   - Thêm dáng mới là ngoại lệ code duy nhất được phép. Trước khi làm, nói rõ với người dùng. Cách làm:
     - Thêm giá trị vào `FruitShape`/`FRUIT_SHAPES` hoặc `CanopyShape` (`farming/model/tree-visual.ts`).
     - Thêm hàm vẽ vào `render/assets/herbaceous-painter.ts` và nối vào `tree-texture-factory.ts`. Giữ cùng bảng màu (`pixel-palette.ts`), viền `PIXEL_OUTLINE` và `pixelDetail`.
     - Viết test trong `herbaceous-painter.spec.ts`, `tree-texture-factory.spec.ts` và `crop-registry.spec.ts`.
     - Sau đó cập nhật `.claude/rules/herbaceous-plant.md`.
5. Cập nhật test:
   - Thêm id vào test `loads the default crops` trong `crop-registry.spec.ts`.
   - Viết test cho loài mới trong `crop-prototype.spec.ts`: thân, tán, lá, `fruitSet`, dấu của `tilt` = `-sign(x)`.
6. Chạy `npx tsc -p tsconfig.spec.json --noEmit`, rồi chạy `npx ng test --watch=false --browsers=ChromeHeadless --code-coverage`.
   - Kết quả phải xanh và `src/app/farming/**` phải giữ ≥ 90% coverage.
   - Test `PlantingService plant plants a seed on a tilled tile` đang fail từ trước.
7. Báo cáo bằng tiếng Việt:
   - Bảng thông số; ghi rõ giá trị nào lấy mặc định, giá trị nào suy ra.
   - Số buồng tối thiểu và tối đa theo mùa và thời tiết.
   - Sản lượng mỗi lần thu hoạch.
   - Kết quả test.
   - Cách xem cây thật: `npm start` → route grassland → **Dev: plant mature**.
   - Không commit.
