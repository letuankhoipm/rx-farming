---
description: Tạo một cây dây leo mới (kiểu cà chua, dưa leo, nho, đậu, bầu) bằng dữ liệu, theo .claude/rules/climbing-plant.md
argument-hint: <loài> [cột=pole|tripod|trellis|arbor|post_ring] [cao-cột=tile] [chất-liệu=bamboo|wood|concrete|metal] [màu-cột=#hex] [xà=N] [lưới=có|không] [buộc=N] [dây=#hex] [quấn=N] [chiều-quấn=cw|ccw] [tua=N] [dây-gỗ=có|không] [lá=hình] [màu-lá=#hex] [cỡ-lá=0.2..0.7] [số-lá=N] [thuỳ=N] [răng-cưa=có|không] [hoa=hình] [màu-hoa=#hex] [dáng-quả=round|melon|gourd|cylinder|pod|cluster|dragon|passion] [da-quả=stripes|netted|ribs|bumps|ribbed] [địu=net|cloth] [quả=#hex] [cỡ-quả=N] [số-quả=N] [cuống=N] [tán=WxH] [trái-mỗi-lần=N] [mùa-tốt=hạ] [mùa-xấu=đông] [thời-tiết-tốt=mưa] [thời-tiết-xấu=bão,tuyết] [mùa=...] [ngày=sapling,young] [mọc-lại=N] [cấp=N]
---

Tạo cây dây leo mới trong RxFarming với tham số: `$ARGUMENTS`

## 1. Đọc trước khi làm

- `.claude/rules/climbing-plant.md`: mô hình `climbing_plant`, cột chống, dây, lá, hoa, quả, slot, `fruitSet`, phần vẽ.
- `.claude/rules/fruit-tree.md` và `.claude/rules/herbaceous-plant.md`: luật chung (chỉ thêm dữ liệu, `fruitSet`, `tilt`, cách kiểm tra).
- `src/app/farming/data/crop-prototypes.json` (`climbing_plant` và các prototype con) và `crops.json` (các entry dây leo).
- Mẫu chuẩn theo kiểu cột, chọn loài gần nhất để sao chép cấu trúc:

| Kiểu cột | Mẫu | Quả |
|---|---|---|
| `pole` | `tomato_plant` | `round` |
| `tripod` | `winged_bean_vine`, `yardlong_bean_vine` | `pod` |
| `trellis` | `cucumber_vine` (lưới, quả `cylinder`), `watermelon_plant` (`melon` sọc), `cantaloupe_vine` (`melon` lưới, địu `net`), `squash_plant` (`melon`/`cylinder`, địu `cloth`), `passion_fruit_vine` | |
| `arbor` | `grape_vine` (`cluster`, dây gỗ, lá đổi màu thu), `bottle_gourd_vine` (`gourd`), `luffa_vine` (`cylinder` `ribbed`) | |
| `post_ring` | `dragon_fruit_plant` (lá `rib`, quả `dragon`) | |

- Nếu có file mô tả `prompts/files/<loài>.md` thì đọc nó. Nếu người dùng đính kèm ảnh, xem ảnh trước để lấy màu lá, màu quả, dáng lá và dáng quả.

## 2. Đọc tham số

Tham số đầu tiên là **tên loài**, bắt buộc. Nhận cả tiếng Việt lẫn tiếng Anh, đổi sang id tiếng Anh `snake_case` (ví dụ `dưa leo` → `cucumber`, `mướp` → `luffa`, `nho` → `grape`). Nếu thiếu tên loài thì hỏi lại. Các tham số khác không hỏi: thiếu thì suy ra từ loài thật và ảnh, nếu không được thì lấy từ cây mẫu gần nhất ở bảng trên. Dạng `khoá=giá trị`, thứ tự tuỳ ý; mô tả tự do cũng được hiểu theo bảng dưới.

| Tham số | Trường dữ liệu | Mặc định (`climbing_plant`) |
|---|---|---|
| `cột` | `support.kind` | `pole` |
| `cao-cột` | `support.height` (tile, ≤ 4, **≥ 0.9 × chiều cao tán `mature`**) | 2 |
| `chất-liệu`, `màu-cột` | `support.material`, `support.color` (mọi tông cột suy ra từ màu này) | `bamboo`, `#b08d4f` |
| `xà` | `support.crossbars` (1..5, chỉ `trellis`/`arbor`) | 2 |
| `lưới` | `support.net` (chỉ `trellis`) | không |
| `buộc` | `support.ties` (0..8) | 0 |
| `dây=#hex` | `trunk.color` (và `trunk.width` ≈ 0.08..0.14) | `#5f8f2e` |
| `quấn`, `chiều-quấn` | `vine.coils` (0..12; 0 là tựa vào cột), `vine.coilDirection` | 4, `ccw` |
| `tua` | `vine.tendrils` (0..12) | 0 |
| `dây-gỗ` | `vine.woody` (vỏ bong, như nho) | không |
| `lá` | `leaf.shape`: `heart`, `lobed`, `palmate`, `pinnate`, `trifoliate`, `rib` | `heart` |
| `màu-lá` | `leaf.color` và `canopy.baseColor` (đặt giống nhau) | `#3f8f3a` |
| `cỡ-lá`, `số-lá`, `thuỳ` | `leaf.size` (≤ 1, nên 0.2..0.7), `leaf.count` (1..40), `leaf.lobes` (1..9) | 0.4, 12, 1 |
| `răng-cưa` | `leaf.serrated` | không |
| `phủ-quả` | `leaf.frontRatio` (0..0.4); đặt 0 nếu quả không được phép bị lá che | 0.2 |
| `hoa`, `màu-hoa`, `cỡ-hoa` | `flower.shape` (`star`, `trumpet`, `pea`, `cluster`, `bloom`, `corona`), `flower.color`, `flower.size` (nửa bề rộng hoa, tile) | không có hoa |
| `dáng-quả` | `fruit.shape` | `round` |
| `da-quả` | `fruit.pattern`: `melon` nhận `stripes`/`netted`/`ribs`; `cylinder` nhận `bumps`/`ribbed` | không |
| `địu` | `fruit.sling` (`net`/`cloth`, chỉ `melon`) | không |
| `quả=#hex` | `fruit.ripeness.ripe`. Hai màu `unripe` và `ripening` suy ra theo mẫu gần nhất | Màu chín thật |
| `cỡ-quả` | `fruit.scale` | 1 |
| `số-quả=N` | `fruit.maxVisible`; số slot phải ≥ N | 4 |
| `cuống` | `fruit.stalk` (px) | 2 |
| `tán=WxH` | `canopy.sizeByState.mature`. Sapling, young và withered chỉnh theo tỉ lệ (≈ 0.4, 0.8, 0.65) | 1.6×2 |
| `trái-mỗi-lần=N` | `fruitSet.perFruit`; `yield` = `min·perFruit`..`max·perFruit` | |
| `mùa-tốt`, `mùa-xấu`, `thời-tiết-tốt`, `thời-tiết-xấu` | `fruitSet.season` và `fruitSet.weather` (tốt +1, xấu −1, `++`/`--` là ±2; mùa hoặc thời tiết không nêu là 0) | |
| `mùa`, `ngày`, `mọc-lại`, `cấp` | `seasons`, `stages`, `regrow.daysToRegrow`, `requiredFarmingLevel` | Kế thừa |

Mặc định `fruitSet`: `min` 1, `max` = `maxVisible`; cây thường ra quả mùa hè (+1), mùa đông −2, bão −1, tuyết −2.

## 3. Thực hiện

1. Chọn cấp dữ liệu:
   - Nếu loài có nhiều giống dùng chung dáng (nho tím và nho xanh, bí đỏ và bí đao), tạo prototype `<loài>_vine` hoặc `<loài>_plant` trong `crop-prototypes.json` với `"prototype": "climbing_plant"`, rồi tạo mỗi giống một entry trong `crops.json` chỉ khác id, hạt, màu quả.
   - Nếu không, entry trong `crops.json` dùng thẳng `"prototype": "climbing_plant"`.
   - Prototype và entry phải được thêm **trong cùng một lần sửa**, vì entry trỏ tới prototype chưa có sẽ làm game hỏng khi khởi động.
   - Chỉ ghi phần khác prototype; mảng được thay cả khối.
   - Đặt `id` = `<loài>_vine` (hoặc `<loài>_plant`; cây mà tên thường gọi đã rõ như `watermelon` thì giữ), `displayName` = `crop.<id>`, `seedItemId` theo loài (`<loài>_seed`, hoặc `_seedling` / `_sapling` cho cây giống), `harvestItemId` = `<loài>`, `visual.keyPrefix` = `tree_<loài>`, `visual.fruit.fruitId` = `<loài>`.
   - Kiểm tra id, seed, harvest và keyPrefix chưa trùng. Không đổi `id` hay `keyPrefix` của cây đã có.
2. Cột và tán:
   - `support.height` ≥ 0.9 × `canopy.sizeByState.mature.height`.
   - `trellis` thì cây mọc từ gốc cột trái; `arbor` muốn tán gọn lên trên thì tăng `trunk.height` (tâm tán dời lên, phải xem lại slot).
   - `canopy.sizeByState` đủ 4 giai đoạn `sapling`, `young`, `mature`, `withered`.
3. Đặt `fruit.slots` theo mục 4 của rule:
   - Toạ độ tính theo tile từ **tâm tán**, `y` dương là đi xuống, điểm đặt là **tâm quả**.
   - Ghi **từ trên xuống dưới**, xen kẽ trái và phải, để cây cân khi chỉ có vài quả.
   - Số slot ≥ `maxVisible`, và `fruitSet.max` ≤ `maxVisible`.
   - Quả không chồng lên cột: khoảng cách từ tâm quả tới tâm cột ≥ `support.width / 2` + nửa bề rộng quả.
   - `tilt` chỉ nhẹ (±3..15), dấu của `tilt` = −dấu của `x`. Chỉ `pod`, `cylinder`, `gourd`, `cluster` vẽ theo `tilt`; các dáng khác bỏ qua.
   - `pod` rất dài: giảm `scale`, tăng `fruit.length`; không chỉ tăng `scale`.
4. Chỉ thêm code khi **không có dáng nào có sẵn khớp**: dáng lá, dáng quả, dáng hoa hoặc kiểu cột mới.
   - Nói rõ với người dùng trước khi làm.
   - Thêm giá trị vào type và mảng trong `farming/model/tree-visual.ts` (`VINE_FRUIT_SHAPES`, `LEAF_SHAPES`, `FLOWER_SHAPES`, `SUPPORT_KINDS`, ...). Nếu cần, cập nhật thêm `RawTreeVisualDefinition` và `climbing-visual-validation.ts`.
   - Thêm hàm vẽ vào **đúng file** có sẵn, không tạo painter song song cho một loài: lá ở `vine-leaf-painter.ts`, quả và hoa ở `vine-fruit-painter.ts`, cột và dây ở `vine-painter.ts`, bố cục ở `render/util/climbing-geometry.func.ts`.
   - Pixel-art: sáng từ trên trái, viền tối riêng, không khử răng cưa, không xoay hay co giãn ảnh có sẵn; khi `pixelDetail` = 1 bỏ răng cưa và gân phụ nhưng giữ dáng nhận diện.
   - Không đổi hằng số dùng chung (`SUPPORT_*`, `VINE_*`, `LEAF_*`, `MELON_*`, `POD_*`) nếu chưa xem lại mọi loài khác dùng nó.
   - Viết test cạnh painter đó (dùng `climberVisual`, `countPixels`, `spanOf` trong `render/tests/kits/climbing-test-kit.ts`), cập nhật `tree-texture-factory.spec.ts`, rồi cập nhật `.claude/rules/climbing-plant.md`.
5. Cập nhật test (thêm trước khi chạy test):
   - Thêm id vào test `loads the default crops` trong `src/app/farming/logic/crop-registry.spec.ts`.
   - Viết test cho loài mới trong `src/app/farming/logic/crop-prototype.spec.ts`: cột, dây, lá, hoa, quả, `fruitSet`, `yield`, và dấu `tilt` = −dấu `x`.
   - Thêm id vào danh sách test `matches the fruit set of these vines to what they show and yield`.
6. Ảnh icon hạt `src/assets/icons/crops/<id>.png` là tuỳ chọn: thiếu thì game vẽ hình thay thế từ dữ liệu. Không tự tạo ảnh; ghi chú trong báo cáo nếu chưa có.
7. Kiểm tra:
   - `npx tsc -p tsconfig.spec.json --noEmit`.
   - `npx ng test --watch=false --browsers=ChromeHeadless --code-coverage`. Phải xanh và `src/app/farming/**` giữ ≥ 90% coverage.
   - Nếu lệnh test bị kill (exit 137, hết bộ nhớ hoặc quá thời gian), chạy lại một lần; vẫn bị thì nói rõ là chưa kiểm tra được, đừng báo là đã xanh.
   - Test `PlantingService plant plants a seed on a tilled tile` đang fail từ trước.
8. Báo cáo bằng tiếng Việt:
   - Bảng thông số; ghi rõ giá trị nào lấy mặc định, giá trị nào suy ra, giá trị nào sao chép từ cây mẫu nào.
   - Số quả tối thiểu và tối đa theo mùa và thời tiết, sản lượng mỗi lần thu hoạch.
   - Có thêm code vẽ không (nếu có, nói rõ vì sao).
   - Kết quả test.
   - Cách xem cây thật: `npm start` → route grassland → bật **Dev: plant mature** (phím H) → chọn hạt `<seedItemId>` → kéo chọn vài ô. Xem đủ các giai đoạn, cả cây héo và nhiều biến thể: dáng lá và dáng quả nhận ra được loài, quả không che cột, địu và hoa nhìn thấy được.
   - Không commit.
