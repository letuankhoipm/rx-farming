---
description: Tạo một cây hoa mới (kiểu tulip, cúc, hồng, oải hương, loa kèn) bằng dữ liệu, theo .claude/rules/flower-plant.md
argument-hint: <loài> [dáng-bông=cup|daisy|rosette|spike|trumpet] [màu=#hex] [màu-khác=#hex,#hex,...] [nhị=#hex] [cánh=3..24] [cỡ-bông=4..32] [cuống=#hex] [cao-cuống=tile] [rộng-cuống=tile] [lá=lanceolate|lyrate] [màu-lá=#hex] [số-lá=sapling,young,mature] [trải=0..0.9] [tán=WxH] [bông=min-max] [mùa-tốt=xuân] [mùa-xấu=hạ,đông] [thời-tiết-tốt=nắng] [thời-tiết-xấu=bão,tuyết] [mùa=...] [ngày=sapling,young] [mọc-lại=N] [cấp=N]
---

Tạo cây hoa mới trong RxFarming với tham số: `$ARGUMENTS`

## 1. Đọc trước khi làm

- `.claude/rules/flower-plant.md`: mô hình `flower_plant`, bông `visual.bloom`, lá `visual.leaf`, vị trí slot, giai đoạn bông, phần vẽ.
- `.claude/rules/tulip-plant.md`: cây mẫu, cách thêm màu, cách xếp 15 slot thành nhiều hàng.
- `.claude/rules/fruit-tree.md` và `.claude/rules/herbaceous-plant.md`: luật chung (chỉ thêm dữ liệu, `fruitSet`, `tilt` của `stalk`, cách kiểm tra).
- `src/app/farming/data/crop-prototypes.json` (`flower_plant`, `tulip_plant`) và `crops.json` (entry `tulip`).
- Nếu người dùng đính kèm ảnh, xem ảnh trước để lấy màu bông, dáng bông, số cánh, màu nhị, màu lá và độ cao cuống.
- Nếu người dùng chỉ muốn **thêm màu cho loài đã có** (ví dụ tulip tím), không tạo loài mới: thêm màu vào `bloom.variantColors` của entry đó, hoặc thêm entry trỏ tới `<loài>_plant` theo mục 2 của rule tulip.

## 2. Đọc tham số

Tham số đầu tiên là **tên loài**, bắt buộc. Đổi sang id tiếng Anh `snake_case` (ví dụ `cúc` → `daisy`, `hồng` → `rose`, `oải hương` → `lavender`, `loa kèn` → `lily`, `hướng dương` → `sunflower`). Nếu thiếu tên loài thì hỏi lại. Thiếu tham số nào thì suy ra từ loài thật và ảnh, nếu không được thì dùng giá trị của `flower_plant` (hoặc tulip nếu ghi rõ). Các tham số có dạng `khoá=giá trị`; mô tả tự do cũng được hiểu theo bảng dưới.

| Tham số | Trường dữ liệu | Mặc định |
|---|---|---|
| `dáng-bông` | `visual.bloom.form`: `cup` (tulip), `daisy` (cúc), `rosette` (hồng), `spike` (oải hương), `trumpet` (loa kèn) | `cup` |
| `màu=#hex` | `bloom.color`, **bắt buộc** (suy ra từ loài thật nếu thiếu). Tông cánh tự suy ra bằng `petalTones`; `fruit.ripeness` không cần khai báo | Màu thật của loài |
| `màu-khác` | `bloom.variantColors` (tối đa 8 hex). Mỗi cây một màu, tung lúc chọn hạt | Không khai báo |
| `nhị=#hex` | `bloom.center` | Không khai báo |
| `cánh` | `bloom.petals` (3..24) | 6 |
| `cỡ-bông` | `bloom.size` (px, 4..32) là bề rộng bông. `fruit.scale` không có tác dụng | 9 |
| `cuống=#hex`, `cao-cuống`, `rộng-cuống` | `visual.trunk.color`, `height`, `width` (tile): số đo của **cuống hoa** | `#5f9a3a` / 0.8 / 0.08 |
| `lá` | `visual.leaf.shape`: `lanceolate` (dải thuôn nhọn) hoặc `lyrate` (lá củ cải) | `lanceolate` |
| `màu-lá=#hex` | `leaf.color` và `canopy.baseColor` (đặt cùng màu) | `#4f9a3a` |
| `số-lá=s,y,m` | `leaf.count.{sapling,young,mature}`, mỗi giá trị 1..12 | 1,2,3 |
| `trải` | `leaf.spread` (0..0.9): khóm lá mọc từ dải đất rộng. Cần ≥ 3 lá; tăng `count` và bề rộng tán theo | Không khai báo |
| `tán=WxH` | `canopy.sizeByState.mature`. Sapling, young và withered chỉnh theo tỉ lệ | 0.9×1.1 |
| `bông=min-max` | `fruitSet.min` / `max`; cũng là `fruit.maxVisible` (≥ max) và số slot. `yield` đặt bằng min..max (`perFruit` 1) | 1-3 |
| `mùa-tốt`, `mùa-xấu` | `fruitSet.season`: tốt +1, xấu −1 (`++`/`--` là ±2). Mùa không nêu là 0 | Tất cả 0 |
| `thời-tiết-tốt`, `thời-tiết-xấu` | `fruitSet.weather` (sunny, cloudy, rainy, stormy, snowy), cùng quy ước | Tất cả 0 |
| `mùa`, `ngày`, `mọc-lại`, `cấp` | `seasons`, `stages`, `regrow.daysToRegrow`, `requiredFarmingLevel` | Kế thừa (4 mùa) |

Bỏ `fruitSet` nếu người dùng muốn sản lượng cố định theo `yield`, ví dụ `bông=không`.

## 3. Thực hiện

1. Chọn cấp dữ liệu:
   - Nếu loài có thể có nhiều giống hoặc nhiều entry màu (tulip, hồng, cúc), tạo prototype `<loài>_plant` trong `crop-prototypes.json` với `"prototype": "flower_plant"`, rồi tạo entry trong `crops.json` tham chiếu tới nó.
   - Nếu không, entry trong `crops.json` dùng thẳng `"prototype": "flower_plant"`.
   - Chỉ ghi những gì khác prototype. `bloom.color` luôn phải có ở đâu đó trong chuỗi.
   - Đặt `id` = `<loài>`, `displayName` = `crop.<id>`, `seedItemId` = `<loài>_seed` (hoặc `_bulb` với cây có củ giống như tulip, loa kèn), `harvestItemId` = `<loài>`, `visual.keyPrefix` = `tree_<loài>`, `visual.fruit.fruitId` = `<loài>`.
2. Đặt slot bông theo mục 2 của rule flower:
   - Tâm texture là **gốc cuống**: `y` ≈ nửa chiều cao tán `mature`; đổi chiều cao tán thì chỉnh lại `y` mọi slot.
   - `tilt` cùng dấu với `x`, cuống ngoài nghiêng nhiều hơn; cuống giữa `tilt` 2.
   - Bông cạnh nhau cách nhau ≥ `size` px (vị trí ngang ≈ `x`·32 + sin(`tilt`)·`trunk.height`·32).
   - Ghi cuống giữa trước, rồi từng cặp trái phải.
   - Hơn khoảng 5 bông: xếp nhiều hàng so le cách nhau ~5 px (hàng trước ở chân cây, hàng sau `y` nhỏ hơn) và dùng `leaf.spread`, như tulip.
   - Dùng ít giá trị `tilt` khác nhau để ít texture.
3. Validation phải qua (`flower-visual-validation.ts` và validation chung):
   - `fruit.shape: "bloom"` phải có `bloom` với `color`.
   - `petals` 3..24, `size` 4..32, `variantColors` ≤ 8 hex, `leaf.count` mỗi giai đoạn 1..12, `spread` 0..0.9.
   - `fruitSet.max` ≤ `fruit.maxVisible`, mỗi độ lệch là số nguyên trong `-3..3`.
4. Loài không khớp hình có sẵn (5 dáng bông, 2 dáng lá):
   - **Hướng dương**: cuống cao (≥ 1.5 tile), bông to (`size` 20+), dùng `daisy` vàng với `nhị` nâu.
   - **Lan, cẩm tú cầu, mào gà**: chưa có dáng phù hợp, cần dáng bông mới.
   - Thêm dáng mới là ngoại lệ code duy nhất được phép. Trước khi làm, nói rõ với người dùng. Cách làm theo mục 4 của rule flower:
     - Dáng bông: thêm giá trị vào `BloomForm` và `BLOOM_FORMS` (`farming/model/tree-visual.ts`), tỉ lệ vào `BLOOM_ASPECT`, hàm vẽ và một `case` trong `paintBloom` (`render/assets/flower-painter.ts`).
     - Dáng lá: thêm giá trị vào `BasalLeafShape` và `BASAL_LEAF_SHAPES`, độ rộng vào `BASAL_HALF_WIDTH`, đường viền ở `_leafWidth`.
     - Giữ bảng màu (`pixel-palette.ts`), tối đa 4 tông mỗi vật liệu, viền tối 1 px, ánh sáng trên trái, `pixelDetail`.
     - Viết test trong `render/tests/assets/flower-painter.spec.ts`, `tree-texture-factory.spec.ts` và `crop-registry.spec.ts`.
     - Sau đó cập nhật `.claude/rules/flower-plant.md`.
5. Icon hạt giống: thêm một mục vào `ICONS` trong `scripts/generate-crop-icons.mjs` (vẽ bông đúng dáng và màu) rồi chạy `node scripts/generate-crop-icons.mjs` để có `src/assets/icons/crops/<id>.png`. Thiếu ảnh thì hộp thoại gieo vẽ quả tròn mặc định.
6. Nếu loài cần bán ở cửa hàng, thêm hạt vào `src/app/modules/shop/shop-catalog.json` theo mẫu của tulip.
7. Cập nhật test:
   - Thêm id vào test `loads the default crops` trong `crop-registry.spec.ts`.
   - Viết test cho loài mới trong `crop-prototype.spec.ts`: cuống, lá (`shape`, `count`, `spread`), tán, `bloom` (form, màu, `variantColors`), `fruitSet`, dấu của `tilt` = `sign(x)`.
8. Chạy `npx tsc -p tsconfig.spec.json --noEmit`, rồi chạy `npx ng test --watch=false --browsers=ChromeHeadless --code-coverage`.
   - Kết quả phải xanh và `src/app/farming/**` phải giữ ≥ 90% coverage.
   - Test `PlantingService plant plants a seed on a tilled tile` đang fail từ trước.
9. Tạo file rule riêng `.claude/rules/<loài>-plant.md` theo mẫu `tulip-plant.md` (bảng thông số tham chiếu, cách thêm màu) nếu loài có prototype riêng.
10. Báo cáo bằng tiếng Việt:
    - Bảng thông số; ghi rõ giá trị nào lấy mặc định, giá trị nào suy ra.
    - Số bông tối thiểu và tối đa theo mùa và thời tiết.
    - Sản lượng mỗi lần thu hoạch và các màu có thể ra.
    - Kết quả test.
    - Cách xem cây thật: `npm start` → route grassland → **Dev: plant mature**; các giai đoạn khác gieo rồi bấm **Next day**.
    - Không commit.
