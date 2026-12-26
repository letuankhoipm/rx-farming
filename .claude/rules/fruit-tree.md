---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây ăn trái (mẫu: cây táo)

Cây táo (`apple_tree` trong `src/app/farming/data/crops.json`) là mẫu chuẩn cho mọi cây ăn trái thân gỗ, tán tròn. Khi tạo cây mới tương tự (lê, đào, mận, cam, xoài...), làm theo các quy tắc dưới đây.

## 1. Chỉ thêm dữ liệu, không sửa code

- Cây mới là **một entry trong `crops.json`**, có `"prototype": "fruit_tree"`. Không thêm code, không hardcode crop id, giá hay số ngày trong logic hoặc renderer.
- Chỉ ghi những gì khác prototype. Object được deep-merge, còn mảng (`slots`, `seasons`, `stages`) thì **thay toàn bộ**.
- Bắt buộc phải có:
  - `id` theo dạng `<loài>_tree`, và `displayName` = `crop.<id>`.
  - `seedItemId` = `<loài>_sapling`, `harvestItemId` = `<loài>`.
  - `visual.keyPrefix` = `tree_<loài>`. Prefix này là duy nhất; `spriteKey` các giai đoạn tự sinh thành `<keyPrefix>_<stage>`.
  - `visual.fruit.fruitId` và `visual.fruit.ripeness` gồm `unripe`, `ripening`, `ripe` (màu hex `#rrggbb`).
- Prototype `fruit_tree` (và `tree`) đã có sẵn: các mùa xuân, hạ, thu; giai đoạn sapling 3 ngày → young 5 ngày → mature; `regrow.daysToRegrow` 4; `yield` 3–6; `xpOnHarvest` 20; `requiredFarmingLevel` 4; `maxWitherDays` 5; hiệu ứng theo mùa (hoa mùa xuân, tint mùa thu, trụi lá mùa đông); `preferredSeasons` xuân, hạ. Chỉ ghi đè khi loài thật sự khác.
- Cây rụng lá (táo, lê) đổi màu cả tán vào mùa thu: `"seasonal": { "autumn": { "leafColor": "#rrggbb", "tint": "#ffffff" } }`. Chọn màu khác hẳn màu quả chín để quả vẫn nổi. Cây thường xanh (cam, sầu riêng) không khai báo. Quả chín luôn hiện ở mọi mùa; hoa và cành trụi chỉ thấy giữa hai lần thu hoạch.

## 2. Thông số tham chiếu của cây táo

| Thuộc tính | Giá trị táo | Ghi chú cho cây mới |
|---|---|---|
| `trunk.style` | `woody` (mặc định) | Cây thân gỗ giữ `woody` |
| `trunk.width` / `height` | 0.32 / 0.8 (đơn vị: tile) | Cây to: width 0.35–0.45; thân mảnh như táo: 0.3–0.34 |
| `trunk.smooth` | không khai báo (thân có hốc và mắt gỗ) | `true` cho thân trơn, không có hốc và mắt gỗ (cam). Chỉ áp dụng cho `woody`, gồm cả cây héo |
| `trunk.straight` | không khai báo (thân hơi nghiêng) | `true` cho thân thẳng đứng, không nghiêng (me). Chỉ áp dụng cho `woody` không `twisted` |
| `canopy.shape` | `round` (mặc định) | `oval` cho tán cao và hẹp (lê, bơ) |
| `canopy.sizeByState.mature` | 3.45 × 3.12 | Cây cùng cỡ: width 3.0–3.6, height 2.8–3.3. Prototype là 1.5 × 2 |
| `canopy.hangingBoughs` | `true` | **Chỉ dùng cho cây có cành rũ** (mặc định `false`). Phải đi kèm `woody` + `round`, nếu không thì bị bỏ qua |
| `canopy.broadLeaves` | không khai báo | `true` cho tán thưa gồm các cành con, mỗi cành mang các cặp lá bầu dục mọc đối, có gân giữa và gân bên (ổi). Mỗi chùm quả (các slot cách nhau ≤ 0.45) có sẵn một cành lá phía sau, nên quả không lơ lửng. Chỉ áp dụng cho `round`/`oval`. Hằng số `BROAD_*` trong factory và `broadleaf-painter.ts` |
| `trunk.lowBranches` | không khai báo | `true` cho thân phân cành thấp: cành tách ra dọc thân từ sát gốc lên tới chạc. Chỉ có tác dụng khi có `canopy.broadLeaves`; khi đó texture tán của giai đoạn young và mature kéo xuống tận mặt đất (`crownReachesGround`), nên tâm tán (gốc toạ độ slot) thấp hơn: đặt lại slot |
| `canopy.sparse` / `canopy.longLeaves` | không khai báo (tán dày, chùm lá tròn) | `sparse: true`: tán thưa, các chùm lá rời nhau và lộ cành. `longLeaves: true`: mỗi chùm là một nhúm lá dài nhọn toả ra rồi rủ xuống, áp dụng cho cả tán và cành rũ. Xoài dùng cả hai, kèm lá đậm `#2f6b2c` và thân ốm, cao (0.3 × 1.04) để khác hẳn táo |
| `canopy.twigLeaves` | `true` | `true`: mỗi chùm lá của tán và của cành rũ là một cành con dài, mảnh, mang các lá bầu dục nhỏ mọc so le (có viền và gân giữa), đầu cành có 3 lá xoè; vài cành chính (`TWIG_LEADERS`) lộ ra giữa tán từ chạc lên. Lê (thân 0.3) và cam cũng dùng; cam kèm lá đậm hơn táo (`#2a6b30`) và tán rộng 4.55; tán rộng hơn cao thì số cụm lá tự tăng theo tỉ lệ rộng/cao để viền tán không bị lõm. Chỉ áp dụng cho `round`/`oval`, không dùng chung với `longLeaves` hay `pinnateLeaves`. Hằng số `TWIG_*` trong factory và `twig-leaf-painter.ts` |
| `canopy.taper` | không khai báo | Số 0..1: tán hình giọt nước, nhọn ở đỉnh và bè rộng ở phần dưới, càng lớn càng rõ (lê: `0.6`, cùng tán cao 2.9 × 4.08 và thân cao 0.96). Không khai báo = vòm tròn chỉ hơi thu ở đỉnh. Áp dụng cho tán dày và `twigLeaves` (không cho `sparse`, `cone`). Khi tán nhọn hơn, kéo các slot quả nửa trên vào gần trục giữa |
| `canopy.pinnateLeaves` | không khai báo | `true`: tán gồm các lá kép lông chim, mỗi lá là một cuống mảnh với từng cặp lá chét nhỏ có viền riêng, tán thưa hơn tán thường khoảng 10% (me). Không dùng chung với `longLeaves`. Cành rũ (nếu có) mang cùng kiểu lá kép như tán (nhãn: `sparse` + `pinnateLeaves` + `hangingBoughs`, lá `#3f6f2e`); kiểu lá cành rũ chọn trong `boughLeafForm` của factory |
| `fruit.shape` | `round` (mặc định) | `pear` cho quả thắt eo (lê, ổi dáng lê); `crescent` cho một quả cong đơn lẻ; `beaded` cho quả đậu thắt thành chuỗi 4 múi tròn, treo dọc (me); `mango` cho quả hình thận nằm nghiêng, vai tròn dưới cuống, đầu thon, lá dài rủ bên cuống khi chín (xoài); `hairy` cho quả tròn phủ lông mềm cong cùng chiều, chóp lông nhạt vàng xanh, có các nét cong trên vỏ (chôm chôm); `bunch` (buồng) dành cho cây thân thảo, xem herbaceous-plant.md |
| `fruit.scale` | 1.13 | Quả nhỏ (anh đào) 0.7–0.9, quả to (bưởi, xoài) 1.2–1.4 |
| `fruit.maxVisible` | 14 | Số slot phải ≥ `maxVisible` |

Nếu chỉ đổi kích thước `mature`, hãy kiểm tra lại `sapling`, `young` và `withered` cho tỉ lệ còn hợp lý. Các giai đoạn này kế thừa từ prototype.

## 3. Vị trí quả (`fruit.slots`)

- Mỗi slot là `{x, y}` tính **từ tâm tán**, theo đơn vị `tree.unitPx` (32 px). `x` dương là bên phải, `y` dương là đi xuống. Validation giới hạn trong khoảng **−2..2**.
- Táo có 14 slot: **10 quả trên tán + 4 quả trên cành rũ** (2 bên phải, 2 bên trái).
  - Quả trên tán: rải đều, không trùng nhau (cách nhau ≥ 0.3), nằm trong ~85% bán kính tán. Có 1–2 quả gần đỉnh, nhiều quả hơn ở nửa dưới.
  - Quả trên cành rũ (`y` khoảng 1.0–1.15): phải nằm **trong 10 px tính từ một cành rũ** và ở đoạn `t ≥ 0.3` của cành. Khi đó quả bám theo cành khi hình dạng cây được ngẫu nhiên hoá (`variantSlotPosition` trong `render/util/tree-variant.func.ts`). Nếu nằm xa cành hơn, quả sẽ bị co giãn theo tán và có thể lơ lửng.
- Cây không có cành rũ: tất cả slot đều nằm trên tán và thường có `y` ≤ 0.8.

## 4. Quy tắc vẽ (đã có trong renderer, không sửa khi thêm cây)

- Pixel art sinh trong `render/assets/tree/tree-texture-factory.ts`: viền `PIXEL_OUTLINE` 0x141824, ánh sáng từ trên trái, `pixelDetail` = 2, lá có 5 tông (deep / dark / mid / light / spec) suy ra từ `canopy.baseColor`.
- Đỉnh tán nhọn theo `CROWN_POINT` (0.4). Cành rũ lấy từ `BASE_BOUGHS` trong `tree-variant.func.ts` (táo có 2 cành bên phải, 2 cành bên trái, nằm sau tán và đung đưa cùng tán).
- Kích thước cây tính theo `RenderConfig.tree.unitPx` (32), **không theo `tileSize`** (64).
- Mỗi loài có `tree.shapeVariants` (6) biến thể; tán và cành rũ thay đổi ±`tree.shapeJitter` (15%). Biến thể 0 là hình gốc. Mỗi cây chọn biến thể theo vị trí ô đất và ngày trồng. Quy tắc này tự áp dụng cho mọi loài mới.
- Màu lá theo loài: đổi `canopy.baseColor` khi cần (ví dụ cam: lá đậm hơn). Màu quả chỉ lấy từ `ripeness`.
- **Dáng quả mới** (khi `round`/`hairy`/`pear`/`crescent`/`beaded`/`mango` không khớp hình mẫu) là ngoại lệ duy nhất được thêm code. Cần:
  1. Thêm giá trị vào `FruitShape` và `FRUIT_SHAPES` (`farming/model/tree-visual.ts`).
  2. Thêm hàm vẽ quả treo và quả rơi trong `tree-texture-factory.ts`, dùng chung `_fruitBody` (có thể thêm `neck` cho thuỳ phụ) để giữ cùng kiểu đổ bóng và viền. Thân quả không ghép được từ elip (xoài: thân quét dọc một đường cong) thì tô bằng `_fruitShader` rồi gọi `_fruitRim`, như `_mango`.
  3. Thêm test kích thước quả trong `tree-texture-factory.spec.ts` và test validation trong `crop-registry.spec.ts`.
- Khi người dùng đưa ảnh quả mẫu: lấy màu chín gần màu chủ đạo của ảnh, màu ương và màu xanh nhạt dần về xanh lá. Xem quả phóng to cả 4 trạng thái (unripe, ripening, ripe, fallen) trước khi chốt.

## 5. Kiểm tra và test

1. Thêm entry vào `crops.json`. Thêm id mới vào danh sách ở test `loads the default crops` (`crop-registry.spec.ts`) và viết một test cho loài mới trong `crop-prototype.spec.ts`. Nếu đổi giá trị đã khẳng định trong spec, cập nhật `farming/logic/crop-prototype.spec.ts` (và `crop-registry.spec.ts` nếu đụng tới validation).
   Icon hạt giống (hộp thoại gieo hạt và cửa hàng) là ảnh `src/assets/icons/crops/<id>.png`. Thiếu ảnh thì giao diện vẽ một **quả tròn** mặc định, nên loài mới phải có ảnh này: thêm một mục vào `ICONS` trong `scripts/generate-crop-icons.mjs` (quả chín vẽ theo màu `ripe`, có cuống và lá) rồi chạy `node scripts/generate-crop-icons.mjs`. Không sửa file PNG bằng tay.
2. Nếu đổi prototype hoặc kích thước, cập nhật `render/tests/util/tree-geometry.func.spec.ts` và `render/tests/assets/tree-texture-factory.spec.ts`.
3. Chạy `npx ng test --watch=false --browsers=ChromeHeadless --code-coverage`. Kết quả phải xanh, và `src/app/farming/**` phải giữ ≥ 90% coverage.
4. Kiểm tra hình thật: `npm start`, vào route grassland, bật **Dev: plant mature** rồi kéo chọn vài ô. Nhìn nhiều cây cùng lúc để thấy các biến thể. Quả phải nằm trên lá hoặc cành, không lơ lửng.
5. Không commit `coverage/` hay `dist/`.

## 6. Mẫu entry

Cây lê thật (`pear_tree` trong `crops.json`) là ví dụ cho cây tán cao, không có cành rũ, quả dáng `pear`. Mẫu dưới đây là khung để chép:

```json
{
  "id": "plum_tree",
  "displayName": "crop.plum_tree",
  "prototype": "fruit_tree",
  "seedItemId": "plum_sapling",
  "harvestItemId": "plum",
  "visual": {
    "keyPrefix": "tree_plum",
    "trunk": { "width": 0.38 },
    "canopy": { "shape": "oval", "sizeByState": { "mature": { "width": 3.0, "height": 3.3 } } },
    "fruit": {
      "fruitId": "plum",
      "scale": 0.85,
      "maxVisible": 10,
      "slots": [ "…10 slot trên tán, theo mục 3…" ],
      "ripeness": { "unripe": "#8fbf4a", "ripening": "#b0476a", "ripe": "#6a2a5e" }
    }
  }
}
```

Muốn có cành rũ như táo: thêm `"hangingBoughs": true` vào `canopy`, giữ `shape: "round"`, rồi thêm 4 slot quả nằm trên cành (mục 3).
