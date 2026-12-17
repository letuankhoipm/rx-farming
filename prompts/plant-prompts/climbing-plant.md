---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây dây leo (model chung: `climbing_plant`)

Cây dây leo có thân mềm mảnh, không tự đứng được nên **luôn mọc cùng một cây cột chống thẳng đứng** (`visual.support`). Dây quấn hoặc bám lên cột, lá mọc xen kẽ dọc dây, quả treo lủng lẳng trên dây hoặc giàn. Rule [fruit-tree.md](fruit-tree.md) và [herbaceous-plant.md](herbaceous-plant.md) vẫn áp dụng (cách thêm dữ liệu, `fruitSet`, slot quả, `tilt`, cách kiểm tra); file này chỉ ghi phần khác. Mỗi loài có một file riêng (`watermelon-plant.md`, `grape-vine.md`, ...) chỉ ghi phần khác của loài đó so với file này.

## 1. Mô hình dữ liệu

- Chuỗi prototype: `tree` → `fruit_tree` → `climbing_plant` → `<loài>_plant` (tuỳ chọn) → entry trong `crops.json`.
- `climbing_plant` đã có sẵn:
  - `trunk.style: "vine"`, màu dây `#5f8f2e`, dây mảnh (`trunk.width` ≈ 0.08 tile).
  - `canopy.shape: "vines"` (kiểu tán mới: lá mọc dọc dây leo, xem mục 5).
  - `support` mặc định: cột tre đơn, cao 2.0 tile, rộng 0.16 tile.
  - Lá xanh `#3f8f3a`, ra quả quanh năm, không đổi màu mùa thu, không trụi lá mùa đông.
- **Cột chống là bắt buộc** với mọi loài. Cột là một sprite riêng, vẽ một lần, **không đổi theo giai đoạn** và **không héo**. Cây chỉ đổi phần dây, lá, hoa, quả.
- **Các tham số định hình loài** (loài mới chỉ ghi những phần khác):
  - `support`: `kind`, `height`, `width`, `material`, `color`, `crossbars`, `ties`, `net`.
  - `vine`: `coils`, `coilDirection`, `thickness`, `tendrils`, `tendrilColor`, `climb`.
  - `leaf`: `shape`, `size`, `count`, `lobes`, `serrated`, `veins`, `color`, `frontRatio`.
  - `flower`: `shape`, `color`, `size`.
  - `fruit`: `shape`, `scale`, `maxVisible`, `hang`, `sling`, `stalk`, `pattern`, `slots`.
  - `canopy.sizeByState.<giai đoạn>.width/height`.
- Nếu nhiều cây cùng một loài (bí đỏ, bí đao), tạo prototype `<loài>_plant` rồi cho các entry trong `crops.json` tham chiếu tới nó.
- Không hardcode id cây, giá, số ngày trong code vẽ. Thêm loài mới chỉ thêm dữ liệu; chỉ khi có **dáng lá, dáng quả hoặc kiểu cột mới** mới thêm hàm vẽ trong painter.
- `// TODO(spec):` nếu `tomato_plant` đã tồn tại trong `crop-prototypes.json`, đổi prototype của nó thành `climbing_plant` và giữ nguyên id cây cũ; không đổi id đang có trong save.

### Cột chống `visual.support`

| `kind` | Hình dáng | Dùng cho |
|---|---|---|
| `pole` | Một cột đứng, có vòng buộc dây (`ties`) cách đều | cà chua |
| `tripod` | Ba cột chụm đầu ở đỉnh (chữ A), cột giữa thẳng đứng làm cột chính | đậu rồng, đậu đũa |
| `trellis` | Hai cột đứng + xà ngang trên và dưới + dây/lưới căng giữa | dưa hấu, dưa leo, dưa lưới, bí đỏ, chanh dây |
| `arbor` | Cột đứng + xà ngang nhô ra trên đỉnh (giàn mái); quả buông xuống từ xà | nho, bầu, mướp |
| `post_ring` | Cột đứng to + vòng đỡ ở đỉnh để thân rủ ra | thanh long |

- Mọi `kind` đều có **ít nhất một cột thẳng đứng** cao `support.height` tile. Cột cao ≥ 0.9 lần chiều cao tán lúc chín.
- `material`: `bamboo` (đốt tre, có mắt), `wood` (thớ gỗ dọc), `concrete` (xám, có vết nứt), `metal`. Mọi tông (sáng, giữa, bóng, nứt) suy ra từ `support.color` bằng `woodTones` trong `pixel-palette.ts`. Không thêm màu nào vào code.
- Cột đặt giữa ô, gốc cột cùng vị trí gốc cây. Sprite cột vẽ **sau** dây và lá (z thấp nhất).
- `// TODO(spec):` khi dọn ô hoặc thu hoạch xong, cột còn hay mất? Mặc định: cột còn cho tới khi dọn ô; cây mọc lại dùng lại cột.

### Dây leo `visual.vine`

- Dây quấn quanh cột theo hình xoắn ốc: `coils` vòng (mặc định 4), `coilDirection` `ccw` hoặc `cw` (đậu quấn ngược chiều kim đồng hồ, nho dùng tua cuốn nên không quấn chặt).
- `climb` là tỉ lệ chiều cao cột mà dây đã leo tới theo giai đoạn (mặc định `sapling 0.3`, `young 0.65`, `mature 1`, `withered` giữ như lúc chết).
- `tendrils`: số tua cuốn (sợi xoắn lò xo nhỏ) vẽ ở các mắt dây; `0` với cây không có tua (đậu, cà chua).
- Dây vẽ bằng `paintVine`: dây là đường cong lượn nhẹ, 2 px dày, có điểm sáng bên trái, viền tối 1 px; mỗi mắt dây hơi phình.

## 2. Hình dáng lá `visual.leaf`

Lá phải **nhận ra được loài** ngay cả ở cỡ nhỏ. `leaf.shape`:

| `shape` | Mô tả | Dùng cho |
|---|---|---|
| `heart` | Hình tim, đầu nhọn, mép nguyên hoặc lượn nhẹ | bầu, bí, dưa leo |
| `lobed` | Chia thuỳ sâu kiểu lông chim | dưa hấu |
| `palmate` | Chia thuỳ hình bàn tay (3 đến 5 thuỳ), mép răng cưa | nho, mướp, dưa lưới, chanh dây (3 thuỳ) |
| `pinnate` | Lá kép lông chim, các lá chét răng cưa | cà chua |
| `trifoliate` | Lá kép 3 lá chét, lá giữa lớn hơn | đậu rồng, đậu đũa |
| `rib` | Không có lá; thân dẹt 3 cạnh có gai đóng vai trò lá | thanh long |

- `size` tính theo tỉ lệ so với ô (0.2 đến 0.7); `count` là số lá ở giai đoạn chín, giai đoạn trước theo tỉ lệ `climb`.
- Lá mọc **xen kẽ hai bên dây** từ gốc tới ngọn, đầu dây có lá non nhỏ và sáng hơn.
- `serrated`: mép răng cưa bằng pixel so le; `veins`: gân giữa sáng và gân phụ toả ra; `lobes`: số thuỳ.
- Lá phía sau vẽ trước và tối hơn một tông; `frontRatio` (0..0.4, mặc định 0.2) là tỉ lệ lá vẽ **đè lên quả** để quả không trơ ra.
- Cây héo: lá nâu khô, cuộn mép, rụng bớt còn ~40%, dây khô màu nâu xám; cột giữ nguyên.

## 3. Quả và hoa

- Quả mọc từ nách lá, **treo xuống** (`hang: "down"`) bằng cuống ngắn (`fruit.stalk`, px). Quả nặng (dưa hấu, bí, dưa lưới) có **địu lưới/vải** (`fruit.sling: "net" | "cloth"`) buộc vào xà để thấy cây được đỡ; địu vẽ chung vào texture quả.
- Hoa (`visual.flower`) xuất hiện ở giai đoạn young và mature, mỗi quả sắp ra có một hoa nhỏ ở gần slot. Hoa mất khi quả chín. `// TODO(spec):` dùng cơ chế hoa của `fruit_tree` hay một sprite hoa riêng; mặc định dùng lại cơ chế cũ, chỉ đổi màu và dáng.
- Quả có màu theo `ripeness` (xanh → chín, tông suy ra từ một màu chính). Dáng quả mới (`melon`, `gourd`, `cylinder`, `pod`, `cluster`, `dragon`, `passion`, `round`) xem file từng loài.
- `tilt` được vẽ sẵn cho `pod`, `cylinder`, `gourd`, `cluster` (giống `bunch`); các dáng còn lại bỏ qua `tilt`. Quả vẫn đung đưa quanh điểm treo (xoay sprite quanh góc 0).

## 4. Vị trí quả (slot)

- Toạ độ slot tính theo `unitPx` từ **tâm tán**, `y` dương là xuống. Tâm tán nằm giữa vùng lá, thường ở nửa trên của cột.
- Chọn **điểm treo** T (nơi cuống bám vào dây hoặc xà), rồi tâm quả = `(T.x, T.y + h/2)` với `h` là chiều cao quả (px). Quả treo thẳng nên `tilt` ≈ 0; chỉ nghiêng nhẹ ±(5..15) để tự nhiên.
- Các slot ghi **theo thứ tự trong dữ liệu**, xen kẽ trái - phải, từ **trên xuống dưới** để cây luôn cân. Quả phía sau (y lớn hơn một chút) vẽ đè lên quả phía trước.
- Quả không được chồng lên cột; chừa khoảng cách ≥ `support.width / 2 + nửa bề rộng quả`.

## 5. Phần vẽ (`render/assets/vine-painter.ts`)

Đây là module pixel-art riêng cho dây leo. `TreeTextureFactory` gọi sang đây cho `trunk.style: "vine"`, `canopy.shape: "vines"` và các dáng quả mới. Bảng màu nằm ở `pixel-palette.ts` (thêm `woodTones`, `leafTones`, tái dùng `stemTones`).

- **Quy tắc pixel-art chung:**
  - Mỗi vật liệu tối đa **4 tông** (sáng, giữa, bóng, viền) suy ra từ một màu chính. Ánh sáng đến từ **trên-trái**: nửa trái sáng, nửa phải tối.
  - Viền tối **1 px** quanh từng lá, từng quả, từng đoạn cột. Không khử răng cưa, không dùng alpha nửa trong suốt, không làm mờ.
  - Lá và quả vẽ từ **mẫu pixel (mask)** nhỏ theo `shape`, rồi co giãn nguyên số lần; xoay bằng ánh xạ từng điểm (như `BunchPose`) để viền vẫn sắc nét.
  - Tôn trọng `pixelDetail` của factory; khi detail thấp, bỏ gân phụ và răng cưa nhỏ nhưng **giữ hình dáng nhận diện** (thuỳ, đầu nhọn, thắt eo).
- `paintSupport`: vẽ cột theo `kind`, `material`; tre có mắt và đốt, gỗ có thớ dọc, bê tông có vết nứt. Có dây buộc (`ties`) là vòng 1 px màu rơm; `crossbars` là thanh ngang; `net` là lưới ô vuông 1 px thưa.
- `paintVine`: dây quấn cột (xoắn ốc, đoạn sau cột vẽ tối hơn), tua cuốn lò xo.
- `paintVineLeaves`: rải lá theo `leaf.shape`, `leaf.count`, xen kẽ hai bên, có cuống lá ngắn.
- `paintSling`: lưới/vải đỡ quả.
- Hằng số kiểu dáng nằm trong module (`VINE_*`, `LEAF_*`, `SUPPORT_*`, `TENDRIL_*`, `SLING_*`), không nằm trong dữ liệu loài. Chỉnh hằng số đổi kiểu dáng của **mọi** dây leo.
- Biến thể ±15% (`tree.shapeVariants`) áp dụng cho tán; cột không biến thể.

## 6. `fruitSet` và thu hoạch

- Cấu trúc như [herbaceous-plant.md](herbaceous-plant.md) mục 4 (`min`, `max`, `perFruit`, `season`, `weather`). Khác nhau theo loài, xem từng file.
- Validation: `min` ≥ 1, `min` ≤ `max` ≤ `visual.fruit.maxVisible`, `perFruit` ≥ 1, `maxVisible` ≤ số slot. Độ lệch là số nguyên trong `-3..3`.
- Code nhảy tới giai đoạn cuối (công cụ Dev, cây demo) phải gọi `growth.setFruit(crop)`.

## 7. Kiểm tra và test

- Test dữ liệu trong `crop-prototype.spec.ts`: model `climbing_plant` (có `support`, mọi `kind` hợp lệ, `height` ≥ 0.9 lần tán chín) và từng loài.
- Test vẽ trong `vine-painter.spec.ts`: cột có gốc và đỉnh đúng kích thước; dây quấn đúng `coils`; số lá tăng theo giai đoạn; quả không chồng lên cột; cây héo giữ nguyên cột; `pixelDetail` thấp vẫn giữ hình. `tree-texture-factory.spec.ts` kiểm tra kích thước texture.
- Chạy lệnh test headless và giữ coverage như trong fruit-tree.md. Xem cây thật bằng công cụ Dev trên route grassland, so dáng lá và quả ở cả 4 giai đoạn.
