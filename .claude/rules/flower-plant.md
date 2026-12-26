---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây hoa (model chung: `flower_plant`)

Cây hoa **thu hoạch bông** thay vì quả. Cây thấp, lá mọc từ gốc, mỗi bông đứng trên một cuống riêng. Cơ chế quả được dùng lại nguyên vẹn: mỗi "quả" hiển thị là **cả một cuống kèm bông**. Cây mẫu là tulip, xem [tulip-plant.md](tulip-plant.md). Rule [fruit-tree.md](fruit-tree.md) và [herbaceous-plant.md](herbaceous-plant.md) vẫn áp dụng (cách thêm dữ liệu, `fruitSet`, `tilt` của `stalk`, cách kiểm tra); file này chỉ ghi phần khác.

## 1. Mô hình dữ liệu

- Chuỗi prototype: `tree` → `fruit_tree` → `flower_plant` → `<loài>_plant` (tuỳ chọn) → entry trong `crops.json`.
- `flower_plant` đã có sẵn:
  - `trunk.style: "stem"`, cao 0.8 tile, rộng 0.08 tile, màu `#5f9a3a`.
  - `canopy.shape: "basal_leaves"` (khóm lá mọc từ gốc), lá `#4f9a3a`.
  - `fruit.shape: "bloom"`, `maxVisible` 5 và 5 slot.
  - `fruitSet` 1–3 bông, `perFruit` 1, mọi độ lệch mùa và thời tiết bằng 0.
  - Trồng được cả 4 mùa, không ra hoa mùa xuân kiểu cây thân gỗ, không đổi màu mùa thu, không trụi lá mùa đông.
  - `bloom` có sẵn `form`, `petals`, `size` nhưng **không có `color`**: loài bắt buộc phải khai báo màu hoa.
- Loài mới chỉ ghi phần khác. Nhiều màu của cùng một loài là nhiều entry trỏ tới cùng một `<loài>_plant` và chỉ đổi `bloom.color`.
- `trunk` ở cây hoa là **số đo của cuống hoa** (chiều cao, độ dày, màu). Cây không có thân riêng: sprite thân chỉ là ít cỏ quanh gốc.

### Bông `visual.bloom`

| Tham số | Giới hạn | Mặc định |
|---|---|---|
| `form` | `cup` (tulip), `daisy` (cúc), `rosette` (hồng), `spike` (oải hương), `trumpet` (loa kèn) | `cup` |
| `color` | hex, **bắt buộc** | |
| `petals` | 3..24 | 6 |
| `size` (px) | 4..32, là **bề rộng** bông khi nở | 9 |
| `center` | hex, màu nhị | không khai báo |
| `variantColors` | tối đa 8 màu hex | không khai báo |

- `variantColors`: màu khác của cùng một loài. Màu là của **cả cây**, không phải từng bông: `CropInstance.colorIndex` (0 = `color`, i = `variantColors[i-1]`, không có = `color`), chọn lúc gieo. `PlantingService.plant(x, y, seed, colorIndex?)` nhận màu; không truyền (hoặc sai) thì tung bằng `Rng` của domain. Giao diện tung ngẫu nhiên **mỗi lần chọn hạt** trong hộp thoại gieo (`FarmUiStore.seedColor`), nên kéo gieo nhiều ô trong một lượt cho cùng một màu. Mỗi màu thêm sinh một bộ texture riêng, khoá `fruit_<fruitId>~c<i>_<mức chín>` (`bloomVariantId`). Cây héo luôn dùng `color`. Save có `colorIndex` sai thì bị bỏ và cây lấy màu gốc.
- Chiều cao bông = `size` × `BLOOM_ASPECT[form]`. `fruit.scale` không có tác dụng với `bloom`; muốn đổi cỡ bông thì đổi `size`.
- Mọi tông cánh (sáng, giữa, bóng, viền) suy ra từ `bloom.color` bằng `petalTones` trong `pixel-palette.ts`. Không thêm màu vào code vẽ.
- `fruit.ripeness` không cần khai báo: cả ba mức lấy theo `bloom.color`.
- `fruit.shape: "bloom"` mà thiếu `bloom` thì validation báo lỗi.

### Lá `visual.leaf`

- `shape`: `lanceolate` (dải rộng, thuôn nhọn) hoặc `lyrate` (lá củ cải, xem [root-plant.md](root-plant.md)). Loài có dáng lá khác thì thêm dáng mới (mục 4).
- `count`: số lá **theo từng giai đoạn** `{sapling, young, mature}`, mỗi giá trị 1..12 (mặc định 1 / 2 / 3). Khác với dây leo, nơi `count` là một số.
- `color`: không khai báo thì lấy `canopy.baseColor`. Nên đặt hai màu này giống nhau.
- Từ 3 lá trở lên, lá giữa thấp hơn và vẽ **đè lên cuống hoa** (texture `treeFrontKey`), nên che chỗ cuống chạm đất.
- `spread` (0..0.9, tuỳ chọn): lá mọc từ một **dải đất** rộng bằng `spread` lần bề rộng tán, thay vì từ một gốc. Cứ hai lá thì một lá thấp hơn và nằm trước cuống. Dùng cho khóm nhiều bông; nhớ tăng `count` và `canopy.sizeByState.<giai đoạn>.width` theo. Cây héo cũng trải rộng thành vài gốc gục. Cần từ 3 lá trở lên mới có tác dụng.

## 2. Vị trí bông (`fruit.slots`)

- Theo chuẩn `stalk` của lúa: **tâm texture là gốc cuống**, nên slot là chỗ cuống cắm xuống đất, không phải chỗ của bông.
- `y` ≈ **nửa chiều cao tán `mature`** (tile). Tán mọc từ mặt đất, nên đổi `canopy.sizeByState.mature.height` thì phải chỉnh lại `y` của mọi slot.
- `x` chỉ lệch vài px (±0.06, ±0.12 tile). `tilt` **cùng dấu với `x`**: âm là ngả trái, dương là ngả phải. Cuống càng ở ngoài càng nghiêng nhiều, và tự ngắn lại một chút (`BLOOM_LEAN_SHORT`).
- Cuống giữa dùng `tilt` nhỏ khác 0 (2) để không thẳng đơ.
- Bông cạnh nhau phải cách nhau ít nhất một `size`. Bông to lên thì phải tăng `tilt`. Vị trí bông theo chiều ngang ≈ `x`·32 + sin(`tilt`)·`trunk.height`·32 px.
- **Nhiều hơn khoảng 5 bông** thì một hàng không đủ chỗ: xếp thành nhiều hàng trước sau so le nhau, mỗi hàng cách nhau khoảng 5 px. Hàng trước đặt ở nửa chiều cao tán (chân cây), các hàng sau có `y` nhỏ hơn. Khi đó dùng `leaf.spread`.
- Slot được lấy **theo thứ tự trong dữ liệu** (không ngẫu nhiên): ghi cuống giữa trước, rồi từng cặp trái phải, để khóm cân với mọi số bông.
- Slot ghi cho cây `mature`. Cây `young` tự co slot theo tán nhỏ hơn.
- Mỗi giá trị `tilt` khác nhau sinh thêm một texture cho mỗi mức chín, nên dùng ít giá trị.

## 3. Giai đoạn bông

| Trạng thái cây | Hiển thị |
|---|---|
| `sapling` | Chỉ có lá |
| `young`, hoặc `mature` đang mọc lại | Nụ `unripe`: ngắn hơn, đầu hơi gục, đài xanh và chóp màu hoa. Số nụ = nửa `maxVisible`, làm tròn lên (`BUD_SHARE` trong `tree-view.ts`) |
| Chín (thu hoạch được) | `fruitCount` bông `ripe` nở đủ |
| `withered` | Lá vàng xẹp xuống, cuống khô gập, bông nâu treo ngược |

- `ripening` có texture nhưng game chưa hiển thị (giống các cây khác).
- Số nụ chỉ để nhìn. Số bông thật được gieo bằng `fruitSet` khi cây chín.
- Thu hoạch, `fruitSet` và validation giống [herbaceous-plant.md](herbaceous-plant.md) mục 4. Code nhảy thẳng tới giai đoạn cuối phải gọi `growth.setFruit(crop)`.

## 4. Phần vẽ

| File | Nội dung |
|---|---|
| `render/assets/plant/flower-painter.ts` | Toàn bộ hình: `paintBasalLeaves`, `paintFlowerStem` (cuống và bông), `paintBloom` (nụ hoặc bông theo `form`), `paintFallenBloom`, `paintWitheredFlower` |
| `render/assets/tree/tree-texture-factory.ts` | Đăng ký cho `basal_leaves` và `bloom` |
| `render/assets/pixel-palette.ts` | `petalTones`; `FADED_LEAF` cho lá héo |
| `render/util/tree-geometry.func.ts` | Tán `basal_leaves` đứng trên mặt đất |
| `farming/logic/flower-visual-validation.ts` | Kiểm tra `bloom`, `leaf` và điền mặc định |

- Pixel-art: tối đa 4 tông mỗi vật liệu, ánh sáng từ trên trái, viền tối 1 px, không khử răng cưa, không trong suốt một phần. Bông và lá nghiêng được tính từng pixel theo công thức, không xoay ảnh có sẵn.
- Mỗi cánh có viền riêng để tách khỏi cánh bên cạnh. Khi `pixelDetail` = 1, cuống bỏ viền (nếu không thì chỉ còn màu viền).
- Kiểu dáng nằm trong hằng số của module (`BLOOM_*`, `PETAL_*`, `BASAL_*`, `WITHERED_*`). Đổi hằng số sẽ đổi **mọi** cây hoa.
- Thêm dáng bông: thêm giá trị vào `BloomForm` và `BLOOM_FORMS` (`farming/model/tree-visual.ts`), thêm tỉ lệ vào `BLOOM_ASPECT`, thêm hàm vẽ và một `case` trong `paintBloom`, rồi thêm test.
- Thêm dáng lá: thêm giá trị vào `BasalLeafShape` và `BASAL_LEAF_SHAPES`, thêm độ rộng vào `BASAL_HALF_WIDTH`; đường viền lá nằm ở `_leafWidth`.
- Biến thể ±15% (`tree.shapeVariants`) chỉ áp dụng cho khóm lá.
- Icon hạt giống dùng ảnh `src/assets/icons/crops/<id>.png`. Thiếu ảnh thì hộp thoại gieo hạt vẽ hình **quả tròn** mặc định, không giống hoa, nên loài mới cần có ảnh này: thêm một mục vào `ICONS` trong `scripts/generate-crop-icons.mjs` rồi chạy script.

## 5. Kiểm tra và test

- Dữ liệu: `crop-prototype.spec.ts` (model và từng loài), `crop-registry.spec.ts` (danh sách id, validation).
- Phần vẽ: `flower-painter.spec.ts`, `tree-texture-factory.spec.ts` (kích thước texture), `tree-view.spec.ts` (nụ và thứ tự slot).
- Chạy lệnh test headless và giữ coverage như trong fruit-tree.md.
- Xem cây thật trên route grassland ở cả 4 giai đoạn, cả lúc mọc lại sau thu hoạch. Công cụ **Dev: plant mature** chỉ cho cây chín; các giai đoạn khác xem bằng cách gieo rồi bấm **Next day**.
