---
description: Tạo một cây ăn trái thân gỗ mới (kiểu táo, lê, cam) bằng dữ liệu, theo .claude/rules/fruit-tree.md
argument-hint: <loài> [quả=#hex] [dáng-quả=round|hairy|pear|crescent|beaded|mango] [tán=round|oval] [cỡ=nhỏ|vừa|to|WxH] [lá=#hex] [thân=#hex] [lá-dài=có|không] [thưa=có|không] [cành-rũ=có|không] [số-quả=N] [cỡ-quả=0.7..1.4] [mùa=xuân,hạ,thu,đông] [sản-lượng=min-max] [ngày=sapling,young] [mọc-lại=N] [cấp=N]
---

Tạo cây ăn trái thân gỗ mới trong RxFarming với tham số: `$ARGUMENTS`

## 1. Đọc trước khi làm

- `.claude/rules/fruit-tree.md`: luật bắt buộc (chỉ thêm dữ liệu, cách đặt slot, cách kiểm tra).
- `src/app/farming/data/crops.json` và `src/app/farming/data/crop-prototypes.json` (prototype `tree`, `fruit_tree`).
- Mẫu chuẩn: `apple_tree` (tán tròn, có cành rũ) và `pear_tree` (tán `oval`, quả `pear`, không cành rũ).
- Nếu người dùng đính kèm ảnh quả hoặc ảnh cây, xem ảnh trước để lấy màu và dáng.

## 2. Đọc tham số

Tham số đầu tiên là **tên loài**, bắt buộc. Nhận cả tiếng Việt lẫn tiếng Anh, đổi sang id tiếng Anh `snake_case` (ví dụ `cam` → `orange`, `xoài` → `mango`). Nếu thiếu tên loài thì hỏi lại, còn các tham số khác không hỏi: thiếu thì dùng mặc định bên dưới, hoặc suy ra từ loài thật và ảnh đính kèm.

Các tham số còn lại có dạng `khoá=giá trị`, thứ tự tuỳ ý. Mô tả tự do (ví dụ "quả to, tán cao") cũng được hiểu theo bảng này.

| Tham số | Trường dữ liệu | Mặc định |
|---|---|---|
| `quả=#hex` | `visual.fruit.ripeness.ripe`. Hai màu `unripe` và `ripening` tự suy ra, nhạt dần về xanh lá | Màu chín thật của loài |
| `dáng-quả` | `visual.fruit.shape`: `round` \| `hairy` (quả tròn phủ lông, như chôm chôm) \| `pear` \| `crescent` \| `beaded` (quả đậu thắt thành chuỗi múi, như me) \| `mango` (quả hình thận nằm nghiêng, như xoài) | `round` |
| `tán` | `visual.canopy.shape`: `round` \| `oval` (tán cao, hẹp) | `round` |
| `cỡ` | `canopy.sizeByState.mature`: `nhỏ` ≈ 2.6×2.6, `vừa` ≈ 3.2×3.0, `to` ≈ 3.5×3.3, hoặc `WxH` | `vừa` |
| `lá=#hex` | `canopy.baseColor` | Kế thừa từ prototype |
| `thân=#hex` | `trunk.color` | Kế thừa từ prototype |
| `lá-dài` | `canopy.longLeaves`: chùm lá dài nhọn, rủ xuống (xoài) | `không` |
| `lá-kép` | `canopy.pinnateLeaves`: lá kép lông chim với nhiều lá chét nhỏ (me) | `không` |
| `thân-thẳng` | `trunk.straight`: thân thẳng đứng, không nghiêng | `không` |
| `thưa` | `canopy.sparse`: tán thưa, lộ cành | `không` |
| `cành-rũ` | `canopy.hangingBoughs`. Chỉ dùng được với `tán=round` | `không` |
| `số-quả=N` | `fruit.maxVisible`; số slot phải bằng N | 10, hoặc 14 nếu có cành rũ |
| `cỡ-quả` | `fruit.scale` | 1.0. Quả nhỏ 0.7–0.9, quả to 1.2–1.4 |
| `mùa` | `seasons` (spring/summer/autumn/winter) | Kế thừa: xuân, hạ, thu |
| `sản-lượng=min-max` | `yield` | Kế thừa 3–6 |
| `ngày=a,b` | `daysRequired` của sapling và young (thay cả mảng `stages`) | Kế thừa 3 và 5 |
| `mọc-lại=N` | `regrow.daysToRegrow` | Kế thừa 4 |
| `cấp=N` | `requiredFarmingLevel` | Kế thừa 4 |

Khi đổi `cỡ`, phải chỉnh `sapling`, `young` và `withered` theo cùng tỉ lệ.

## 3. Thực hiện

1. Thêm entry vào `crops.json` với `"prototype": "fruit_tree"`.
   - Đặt `id` = `<loài>_tree`, `displayName` = `crop.<id>`, `seedItemId` = `<loài>_sapling`, `harvestItemId` = `<loài>`.
   - Đặt `visual.keyPrefix` = `tree_<loài>`, `visual.fruit.fruitId` = `<loài>`.
   - Chỉ ghi những gì khác prototype. Mảng được thay toàn bộ.
   - Kiểm tra id, seed và keyPrefix chưa bị trùng.
2. Đặt `fruit.slots` theo mục 3 của rule:
   - Slot tính từ tâm tán, trong khoảng ±2, cách nhau ≥ 0.3, nằm trong khoảng 85% bán kính tán.
   - Nếu có cành rũ: 4 slot nằm trên cành rũ.
3. Cấm thêm code, trừ khi cần **dáng quả mới**, tức là `round`, `hairy`, `pear`, `crescent`, `beaded` và `mango` đều không khớp ảnh mẫu. Khi đó:
   - Nói rõ với người dùng.
   - Làm đủ 3 bước ở mục 4 của rule: thêm vào `FruitShape`, viết hàm vẽ trong `tree-texture-factory.ts`, viết test.
4. Thêm icon hạt giống: một mục `<loài>_tree` trong `ICONS` của `scripts/generate-crop-icons.mjs`, rồi chạy `node scripts/generate-crop-icons.mjs`. Thiếu icon thì hộp thoại gieo hạt và cửa hàng hiện quả tròn mặc định.
5. Cập nhật test:
   - Thêm id vào test `loads the default crops` trong `crop-registry.spec.ts`.
   - Viết một test cho loài mới trong `crop-prototype.spec.ts`.
6. Chạy `npx tsc -p tsconfig.spec.json --noEmit`, rồi chạy `npx ng test --watch=false --browsers=ChromeHeadless --code-coverage`.
   - Kết quả phải xanh và `src/app/farming/**` phải giữ ≥ 90% coverage.
   - Test `PlantingService plant plants a seed on a tilled tile` đang fail từ trước.
7. Báo cáo bằng tiếng Việt:
   - Bảng thông số đã dùng; ghi rõ giá trị nào lấy mặc định, giá trị nào suy ra.
   - Kết quả test.
   - Cách xem cây thật: `npm start` → route grassland → bật **Dev: plant mature** → chọn hạt `<loài>_sapling` → kéo chọn vài ô.
   - Không commit.
