---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây dây leo (model chung: `climbing_plant`)

Cây dây leo có thân mềm mảnh, không tự đứng được nên **luôn mọc cùng một cột chống** (`visual.support`). Dây quấn hoặc tựa vào cột, lá mọc dọc dây, quả treo trên dây hoặc giàn. Cây mẫu là cà chua (`tomato_plant`). Rule [fruit-tree.md](fruit-tree.md) và [herbaceous-plant.md](herbaceous-plant.md) vẫn áp dụng (cách thêm dữ liệu, `fruitSet`, `tilt`, cách kiểm tra); file này chỉ ghi phần khác. Mô tả từng loài nằm trong `prompts/files/<loài>.md`.

## 1. Mô hình dữ liệu

- Chuỗi prototype: `tree` → `fruit_tree` → `climbing_plant` → `<loài>_plant` hoặc `<loài>_vine` (tuỳ chọn) → entry trong `crops.json`.
- Entry và prototype mà nó tham chiếu phải được thêm **cùng một lần sửa**. Entry trỏ tới prototype chưa có làm game hỏng ngay khi khởi động.
- `climbing_plant` đã có sẵn:
  - `trunk.style: "vine"` và `canopy.shape: "vines"`. Hai giá trị này đi cùng nhau và bắt buộc có `support`.
  - Cột tre đơn cao 2 tile, rộng 0.16 tile. Dây xanh `#5f8f2e`, lá hình tim `#3f8f3a`.
  - Ra quả cả 4 mùa, không ra hoa mùa xuân kiểu cây thân gỗ, không đổi màu mùa thu, không trụi lá mùa đông.
- Loài mới chỉ ghi phần khác. Nếu nhiều cây cùng một loài (bí đỏ, bí đao), tạo prototype chung rồi cho các entry tham chiếu tới nó.
- Không hardcode id cây, giá hay số ngày trong code. Chỉ thêm hàm vẽ khi cần **dáng lá, dáng quả, dáng hoa hoặc kiểu cột chưa có** (mục 6).
- Không đổi `id` hay `keyPrefix` của cây đã có trong save.

### Cột chống `visual.support`

| `kind` | Hình dáng | Dùng cho |
|---|---|---|
| `pole` | Một cột đứng, dây buộc (`ties`) cách đều | cà chua |
| `tripod` | Ba cột chụm đầu ở đỉnh, cột giữa thẳng đứng là cột chính | đậu rồng, đậu đũa |
| `trellis` | Hai cột đứng, các xà ngang (`crossbars`), có thể có lưới (`net`) | dưa hấu, dưa leo, dưa lưới, bí, chanh dây |
| `arbor` | Cột đứng và xà ngang nhô ra hai bên ở đỉnh; quả buông xuống từ xà | nho, bầu, mướp |
| `post_ring` | Cột to và vòng đỡ (`ring`) gần đỉnh để thân rủ ra | thanh long |

| Tham số | Giới hạn | Mặc định |
|---|---|---|
| `height` (tile) | > 0, ≤ 4 và **≥ 0.9 × chiều cao tán `mature`** | 2 (từ prototype) |
| `width` (tile) | > 0, ≤ 1 | 0.16 (từ prototype) |
| `material` | `bamboo`, `wood`, `concrete`, `metal` | `bamboo` |
| `crossbars` (`trellis`, `arbor`) | 1..5 | 2 |
| `ties` | 0..8 | 0 |
| `net` (`trellis`) | `true`/`false` | `false` |
| `ring.radius` (tile), `ring.color` (`post_ring`) | > 0, ≤ 2 | 0.5, màu của cột |

- Mọi tông màu của cột suy ra từ `support.color` (`woodTones` trong `pixel-palette.ts`).
- Cột là một sprite riêng (`<keyPrefix>_support`), vẽ một lần cho mỗi loài, nằm sau dây, lá và quả. Cột **không đổi theo giai đoạn, không héo, không có biến thể**, và còn đó cho tới khi ô đất được dọn. Cây mọc lại dùng lại cột.
- Cột nằm giữa ô đất. Riêng `trellis`: cả giàn nằm giữa ô, cây mọc từ gốc **cột trái**.

### Dây leo `visual.vine`

- `coils` (0..12, mặc định 4): số vòng quấn quanh cột, đoạn phía sau cột tối hơn và bị cột che. `0` thì dây tựa vào bên phải cột (cà chua).
- `coilDirection`: `ccw` (mặc định) hoặc `cw`.
- `thickness` (px, 1..8): không khai báo thì lấy từ `trunk.width`.
- `woody: true`: dây thân gỗ có vỏ bong (nho). Không khai báo thì là dây xanh mềm.
- `tendrils` (0..12, mặc định 0) và `tendrilColor`: tua cuốn ở các mắt dây.
- `climb` (mặc định `sapling` 0.3, `young` 0.65, `mature` 1): dây leo tới đâu trên cột. Số lá ở mỗi giai đoạn cũng theo tỉ lệ này. Cây héo giữ chiều cao của giai đoạn lúc chết.

## 2. Lá `visual.leaf`

Lá phải **nhận ra được loài** ngay cả ở cỡ nhỏ.

| `shape` | Mô tả | Dùng cho |
|---|---|---|
| `heart` | Hình tim, đầu nhọn | bầu, bí |
| `lobed` | Chia thuỳ sâu kiểu lông chim | dưa hấu |
| `palmate` | Chia thuỳ hình bàn tay, số thuỳ theo `lobes` | nho, mướp, dưa lưới, chanh dây (3 thuỳ) |
| `pinnate` | Lá kép lông chim, số lá chét theo `lobes` | cà chua |
| `trifoliate` | Lá kép 3 lá chét, lá giữa lớn hơn | đậu rồng, đậu đũa |
| `rib` | Không có lá; thân dẹt có gai, khía và đốt rủ xuống. `size` là chiều dài một đốt, `count` là số thân rủ | thanh long |

- `size`: chiều dài lá theo tile (≤ 1, mặc định 0.4; nên giữ 0.2..0.7). `count`: số lá của cây chín (1..40, mặc định 12). `lobes`: 1..9.
- `serrated`: mép răng cưa. `veins`: gân lá. `color`: mặc định lấy `canopy.baseColor`, nên đặt hai màu này giống nhau.
- `frontRatio` (0..0.4, mặc định 0.2): tỉ lệ lá vẽ **đè lên quả**, chỉ có ở cây chín. Mỗi lá này che phần đỉnh của một quả.
- Cách rải lá theo kiểu cột: xen kẽ hai bên (`pole`, `tripod`), trải đều trên giàn (`trellis`), phần lớn dọc theo xà khi dây đã leo tới xà (`arbor`). Hai lá gần ngọn dây nhỏ và sáng hơn; một phần lá nằm sau cùng và tối hơn một tông.
- `visual.autumnColor: true` (nho): lá của cây chín đổi sang vàng, cam, đỏ vào mùa thu, mỗi lá một màu (`AUTUMN_LEAF_COLORS`), vẽ thành texture riêng (`<keyPrefix>_canopy_mature_autumn`, `<keyPrefix>_front_mature_autumn`). Chỉ thấy khi bật `tree.enableSeasonalVisuals`.
- Cây héo còn khoảng 40% số lá, khô quắt và rủ thẳng xuống, dây màu nâu xám.

## 3. Hoa `visual.flower`

- `shape`: `star`, `trumpet`, `pea`, `cluster`, `bloom` (hoa lớn nhiều cánh), `corona` (chanh dây). `size` là chiều dài cánh, tức **một nửa** bề rộng hoa (tile, mặc định 0.1).
- Mỗi loài có một sprite hoa riêng (`<keyPrefix>_flower`), hiện ở đúng vị trí các slot quả khi cây ở giai đoạn `young`, hoặc `mature` nhưng chưa có quả (đang mọc lại). Hoa nằm trên cả lớp lá trước, và mất khi có quả.
- Không khai báo `flower` thì cây không có hoa riêng.

## 4. Quả `visual.fruit`

| `shape` | Mô tả | Tham số riêng |
|---|---|---|
| `round` | Quả tròn có đài lá (cà chua) | |
| `melon` | Quả tròn nặng | `pattern`: `stripes`, `netted`, `ribs`; `sling`: `net`, `cloth` |
| `gourd` | Hai bầu và một eo (`gourd-painter.ts`) | |
| `cylinder` | Quả dài | `pattern`: `bumps` (dưa leo), `ribbed` (mướp, dài hơn) |
| `pod` | Quả đậu dẹt | `winged: true` (đậu rồng); `length` (> 0, ≤ 5): hệ số chiều dài (đậu đũa) |
| `cluster` | Chùm quả tròn (nho) | |
| `dragon` | Quả có vảy xanh (thanh long) | |
| `passion` | Quả tròn có chấm, chín thì nhăn (chanh dây) | |

- `hang` chỉ nhận `"down"`. `stalk` là độ dài cuống tính bằng px (mặc định 2).
- `sling` chỉ có ở `melon`, được vẽ chung vào texture quả; quả rơi không có địu. Nút buộc nằm trong phần cuống, nên tăng `stalk` để địu lộ rõ hơn.
- `pod` rất dài: giảm `scale` và tăng `length`. Nếu chỉ tăng `scale` thì quả cũng to bề ngang.
- Mọi dáng trừ `round` cần có `support`.
- `tilt` được vẽ sẵn cho `pod`, `cylinder`, `gourd`, `cluster`. Các dáng còn lại bỏ qua `tilt`.

### Vị trí quả (`slots`)

- Toạ độ tính theo `unitPx` (32 px) từ **tâm tán**, `y` dương là đi xuống; điểm đặt là **tâm quả**. Số slot phải ≥ `maxVisible`.
- Đỉnh tán treo ở đầu dây, và tán buông xuống tới phần gốc để trống. Phần gốc trống cao theo `trunk.height`. Muốn tán gọn lên phía trên (giàn `arbor`), tăng `trunk.height`. Làm vậy tâm tán cũng dời lên, nên phải xem lại slot.
- Mỗi quả có sẵn một **nhánh nhỏ** nối tới dây: thẳng xuống từ xà ngay phía trên, hoặc xiên ra từ cột. Vì vậy quả không lơ lửng và slot không cần nằm trên lá.
- Không để quả chồng lên cột: khoảng cách từ tâm quả tới tâm cột ≥ `support.width / 2` + nửa bề rộng quả (cùng đơn vị).
- Slot được lấy **theo thứ tự trong dữ liệu** (không ngẫu nhiên). Ghi từ **trên xuống dưới**, xen kẽ trái phải, để cây cân khi chỉ có vài quả. Slot có `y` lớn hơn được vẽ đè lên.
- `tilt` chỉ nên nhẹ (±5..15).

## 5. `fruitSet` và thu hoạch

Giống [herbaceous-plant.md](herbaceous-plant.md) mục 4. Code nhảy thẳng tới giai đoạn cuối phải gọi `growth.setFruit(crop)`.

## 6. Phần vẽ

| File | Nội dung |
|---|---|
| `render/util/climbing-geometry.func.ts` | Bố cục, không vẽ: khung cột (`supportFrame`), chiều cao dây, vị trí lá (`vineLeaves`, `frontLeaves`), nhánh quả (`fruitShoots`) |
| `render/assets/plant/vine-painter.ts` | Cột (`paintSupport`), dây, tua, dây buộc (`paintVine`), rải lá (`paintVineLeaves`), lá héo |
| `render/assets/plant/vine-leaf-painter.ts` | Hình từng lá (`paintVineLeaf`) |
| `render/assets/plant/vine-fruit-painter.ts` | Quả, địu (`paintSling`), hoa (`paintVineFlower`) |
| `render/assets/plant/cactus-painter.ts` | Riêng cho thanh long: thân leo, thân `rib`, quả `dragon`, hoa `bloom` |
| `render/assets/plant/gourd-painter.ts` | Quả `gourd` |
| `farming/logic/climbing-visual-validation.ts` | Kiểm tra `support`, `vine`, `leaf`, `flower` và điền mặc định |

- Pixel-art: ánh sáng từ trên trái, mỗi lá, quả và đoạn cột có viền tối riêng, không khử răng cưa, không trong suốt, không làm mờ.
- Lá và quả nghiêng được tính từng pixel theo công thức rồi mới tô, **không xoay hay co giãn ảnh có sẵn**, nên viền luôn sắc nét. Khi `pixelDetail` = 1, bỏ răng cưa và gân phụ nhưng giữ hình dáng nhận diện.
- Kiểu dáng nằm trong hằng số của module (`SUPPORT_*`, `VINE_*`, `TENDRIL_*`, `LEAF_*`, `MELON_*`, `POD_*`...). Đổi hằng số sẽ đổi **mọi** cây dây leo dùng nó, nên phải xem lại các loài khác.
- Biến thể ±15% (`tree.shapeVariants`) chỉ áp dụng cho tán.
- Thêm dáng mới: thêm giá trị vào type và mảng tương ứng trong `farming/model/tree-visual.ts`, thêm hàm vẽ vào đúng file ở bảng trên (không tạo painter song song cho một loài), rồi thêm test. Dáng quả mới thêm vào `VINE_FRUIT_SHAPES`.

## 7. Kiểm tra và test

- Dữ liệu: `crop-prototype.spec.ts` (model và từng loài), danh sách id trong `crop-registry.spec.ts`.
- Phần vẽ: spec cạnh từng painter và `climbing-geometry.func.spec.ts`; dùng `climberVisual`, `countPixels`, `spanOf` trong `render/tests/kits/climbing-test-kit.ts`. Kích thước texture kiểm tra trong `tree-texture-factory.spec.ts`.
- Chạy lệnh test headless và giữ coverage như trong fruit-tree.md.
- Xem cây thật trên route grassland ở mọi giai đoạn, cả cây héo và nhiều biến thể: dáng lá và quả nhận ra được loài, quả không che cột, địu và hoa nhìn thấy được.
