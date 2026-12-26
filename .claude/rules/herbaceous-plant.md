---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây thân thảo (mẫu: cây chuối)

Cây thân thảo có thân mềm là thân giả gồm nhiều lớp bẹ lá, tán là các lá lớn bị xé, và quả mọc thành buồng. Mô hình chung là prototype `herbaceous_plant`. Cây chuối (`banana_plant` → `banana_tree`) là mẫu chuẩn. Rule [fruit-tree.md](fruit-tree.md) vẫn áp dụng (chỉ thêm dữ liệu, cách đặt slot, cách kiểm tra); file này chỉ ghi phần khác.

## 1. Mô hình dữ liệu

- Chuỗi prototype: `tree` → `fruit_tree` → `herbaceous_plant` → `<loài>_plant` (tuỳ chọn) → entry trong `crops.json`.
- `herbaceous_plant` đã có sẵn:
  - `trunk.style: "stem"` (thân giả).
  - `canopy.shape: "fronds"` (tán lá xé).
  - Thân xanh lá `#6e9e3a`, lá `#3e9a3a`.
  - Ra quả quanh năm (4 mùa), không ra hoa mùa xuân, không đổi màu mùa thu, không trụi lá mùa đông.
- **Hai tham số định hình loài:**
  - **Màu thân `trunk.color`**: toàn bộ tông thân giả (sáng, giữa, bóng, nếp bẹ) được suy ra từ một màu này bằng `stemTones` trong `pixel-palette.ts`. Thân xanh (chuối, gừng, môn) giữ màu mặc định; thân nâu hoặc vàng chỉ cần đổi mã màu. Không thêm màu nào vào code.
  - **Độ rộng tán `canopy.sizeByState.<giai đoạn>.width`**: lá trải tới sát mép tán, nên muốn tán xoè rộng hơn thì tăng `width`; phiến lá cũng to ra theo. Khi nới tán, nhân cùng một hệ số cho sapling, young và mature (không đổi withered), giữ nguyên `height`.
  - **Độ phủ của tán về phía gốc `fronds.drape`** (0..0.9, mặc định 0.25): phần thân mà tán phủ xuống, tính theo tỉ lệ chiều cao thân. Tăng `drape` thì texture tán kéo dài xuống dưới đỉnh thân, nên lá rũ xuống gần gốc hơn mà tổng chiều cao cây không đổi. Muốn lá **dài hơn** thì tăng thêm `height` (để lá có chỗ vươn lên) và tăng `drape` cùng `droop` (để lá rũ dài xuống).
- Loài mới chỉ ghi phần khác: chiều cao thân, kích thước tán theo giai đoạn, `fronds.count`, `fronds.droop`, `fronds.drape`, và phần `fruit`.
- Nếu nhiều cây cùng một loài (ví dụ chuối tiêu, chuối sứ), tạo prototype `<loài>_plant` rồi cho các entry trong `crops.json` tham chiếu tới nó. Đây là cách `banana_tree` dùng `banana_plant`.

## 2. Thông số tham chiếu của cây chuối

| Thuộc tính | Giá trị chuối | Ghi chú |
|---|---|---|
| `trunk.width` / `height` | 0.3 / 1.76 tile | Thân cao khoảng một nửa tổng chiều cao. Thân cao ≥ 3 lần thân rộng |
| `trunk.color` | `#6e9e3a` (kế thừa từ model) | Màu chủ đạo của thân; các tông khác tự suy ra |
| `canopy.sizeByState` | sapling 0.91 × 1.06, young 1.95 × 2.23, mature 3.38 × 3.5, withered 1.4 × 1.95 | Tán rộng gần bằng chiều cao cây |
| `fronds.count` | 9 (tối đa 16) | Theo giai đoạn: sapling 3 lá, young 5 lá, mature đủ số lá |
| `fronds.droop` | 0.85 | 0 thì lá dựng thẳng; 1 thì đầu lá rũ xuống tận đáy tán |
| `fronds.drape` | 0.62 | Tán phủ xuống khoảng 60% thân; lá chuối dài khoảng 1.3 lần so với mặc định 0.25 |
| `fruit.shape` | `bunch` | Mỗi quả hiển thị là một buồng có bắp chuối tím ở đáy. `crescent` (một quả cong đơn lẻ) vẫn dùng được |
| `fruit.scale` | 1.7 | Buồng rộng 1.2 lần và cao 2.3 lần cỡ quả, gồm cả bắp chuối (`BUNCH_WIDTH`, `BUNCH_HEIGHT` trong factory) |
| `fruit.maxVisible` | 4 | Hai buồng mỗi bên thân: buồng trong sát thân, buồng ngoài thấp hơn và lệch ra ngoài để không che bắp chuối của buồng trong |
| `fruit.bend` | 0.1 | Độ cong của buồng (0..0.5, theo tỉ lệ chiều cao buồng). Giữa buồng phình ra xa thân, hai đầu cong vào trong. Chỉ áp dụng cho buồng nghiêng |
| `fruitSet` | min 1, max 4, perFruit 10 | Số buồng ngẫu nhiên và số trái mỗi buồng, xem mục 4 |
| `yield` | 10–40 | Chỉ để tham khảo (= min·perFruit .. max·perFruit). Khi có `fruitSet`, thu hoạch không dùng `yield` |

## 3. Vị trí buồng quả

- Lá mọc ra từ **đỉnh thân**. Đỉnh thân nằm cách đáy texture tán một khoảng bằng `round(trunk.height * max(0.25, fronds.drape))` px.
- Các buồng **chụm đầu vào nhau ở đỉnh thân** rồi toả xuống dưới. Mỗi slot có tham số `tilt` (đơn vị độ, từ -180 đến 180, dương là nghiêng theo chiều kim đồng hồ quanh tâm buồng; gần ±180 thì quả treo bị lộn ngược thành dựng đứng trên cuống, như bông cờ mía):
  - Góc nghiêng **được vẽ sẵn trong texture**, sprite không bị xoay. Với quả `bunch`, factory sinh thêm một texture cho mỗi giá trị `tilt` khác 0 (làm tròn), khoá `fruitKey(fruitId, ripeness, tilt)` = `fruit_<id>_<ripeness>_t<tilt>`. Texture nghiêng rộng hơn texture thẳng để chứa trọn buồng (`bunchExtent`). Nếu thiếu texture nghiêng (ví dụ atlas không có), sprite dùng texture thẳng.
  - Buồng bên trái `tilt` dương, buồng bên phải `tilt` âm, nên đầu buồng ngả vào thân.
  - Buồng trong nghiêng ít, buồng ngoài nghiêng nhiều hơn và nằm sau buồng trong (sprite có `y` lớn hơn được vẽ đè lên).
  - Buồng nghiêng còn cong theo `fruit.bend`: đường cong parabol trong khung buồng thẳng, phình về phía ngược chiều nghiêng (xa thân), rồi mới xoay.
  - Buồng vẫn đung đưa (xoay sprite quanh góc 0).
- Với chuối (đơn vị `unitPx`, tính từ tâm tán):
  - Buồng trong: `x` khoảng ±0.3, `y` khoảng 0.87, `tilt` ±12.
  - Buồng ngoài: `x` khoảng ±0.55, `y` khoảng 0.73, `tilt` ±35.
- Cách tính slot khi đổi kích thước:
  - Chọn **điểm đầu buồng** T, nằm sát đỉnh thân (cách tâm thân vài px, ngay dưới đỉnh thân).
  - Đỉnh thân nằm dưới tâm tán `canopy.height/2 - round(trunk.height*max(0.25, drape))` px.
  - Với nửa chiều cao buồng `b` (px) và góc θ: tâm buồng = `(T.x - b·sinθ, T.y + b·cosθ)`. Chia cho `unitPx` để ra `x`, `y`.
- `tilt` chỉ được vẽ nghiêng sẵn cho quả `bunch`, `panicle` và `stalk`. Các dáng quả khác bỏ qua `tilt`.

## 4. Số buồng mỗi cây (`fruitSet`)

- `fruitSet` nằm ở cấp crop (không nằm trong `visual`). Mọi loài thuộc `banana_plant` đều kế thừa:
  ```json
  "fruitSet": {
    "min": 1, "max": 4, "perFruit": 10,
    "season": { "spring": 0, "summer": 1, "autumn": 0, "winter": -1 },
    "weather": { "sunny": 0, "cloudy": 0, "rainy": 1, "stormy": -1, "snowy": -1 }
  }
  ```
- Khi cây vào giai đoạn cuối (chín), `GrowthService` gieo số buồng bằng `rollFruitSet` (`crops/fruit-set.ts`):
  - Bốc ngẫu nhiên đều trong `[min, max]`.
  - Cộng độ lệch của mùa hiện tại và của thời tiết lúc đó (`WeatherSource`, do `EnvironmentService` cung cấp).
  - Kẹp lại vào `[min, max]`.
  - Kết quả lưu vào `CropInstance.fruitCount`. Renderer hiển thị đúng số buồng này.
- Thu hoạch cho `fruitCount × perFruit` đơn vị (chuối: 10 trái mỗi buồng), sau đó mới áp `YieldModifier`. Nếu cây chín mà chưa có `fruitCount` (ví dụ không có generator), số buồng được gieo lúc thu hoạch. Khi cây mọc lại sau thu hoạch, `fruitCount` bị xoá và được gieo lại ở lần chín sau.
- Code nhảy thẳng tới giai đoạn cuối (công cụ Dev, cây demo) phải gọi `growth.setFruit(crop)`.
- Validation: `min` ≥ 1, `min` ≤ `max` ≤ `visual.fruit.maxVisible`, `perFruit` ≥ 1. Độ lệch là số nguyên trong `-3..3`, chỉ dùng tên mùa và tên thời tiết hợp lệ.
- Save: `fruitCount` sai kiểu bị bỏ đi (cây được giữ lại) và sẽ được gieo lại.

## 5. Phần vẽ (`render/assets/plant/herbaceous-painter.ts`)

- Đây là module pixel-art riêng cho cây thân thảo. `TreeTextureFactory` gọi sang module này cho thân kiểu `stem`, tán kiểu `fronds`, cây héo kiểu `stem` và quả dạng `bunch`. Bảng màu dùng chung nằm ở `pixel-palette.ts`.
  - `paintPseudostem`: các bẹ lá xếp chồng và nghiêng chéo, mép trên của mỗi bẹ sáng, mép dưới có nếp tối; thân thon dần lên ngọn, gốc hơi loe. Texture thân rộng hơn thân một chút để vẽ gốc loe và cỏ.
  - `paintFronds`: các lá chia đều góc quanh đỉnh thân và xoè thành **hình tròn**. Đầu lá nằm trên một elip lấp đầy tán: lên tới đỉnh và hai mép tán, xuống phía thân theo `drape`.
    - `droop` mở rộng quạt lá xuống phía dưới (`FROND_DROOP_SPREAD`), đầu lá vẫn nằm trên đường tròn.
    - Mỗi lá vồng lên (`FROND_ARCH`) rồi mới rủ xuống đầu lá.
    - Lá phía sau vẽ trước và tối hơn một tông.
    - Mỗi lá gồm cuống, phiến lá có vết xé hai bên mép, gân giữa màu sáng, và viền riêng.
    - **Đuôi lá bầu tròn**: phiến thu hẹp còn khoảng một nửa (`FROND_TIP_WIDTH`) rồi khép lại thành chóp tròn (`FROND_TIP_ROUND`). Đoạn cuối của lá không có vết xé (`FROND_TIP_CLEAN`).
  - `paintBunch`: theo ảnh buồng chuối thật:
    - 4 nải xếp chồng, nải dưới đè lên nải trên và hẹp dần xuống dưới.
    - Mỗi nải có 4 trái chĩa lên, cong hình chữ C, viền tối để tách từng trái.
    - Cuống xanh ngắn ở trên.
    - Nhận `BunchPose` `{tilt, bend}`: vẽ trong khung buồng thẳng rồi ánh xạ từng điểm qua phép uốn cong và xoay, nên viền pixel vẫn sắc nét.
    - Trục buồng xanh chạy xuống dưới các nải, mang **bắp chuối tím ở dưới cùng** (`BUNCH_HEART_*`): hình giọt nước tròn trên nhọn dưới, đầu hơi cong, các lớp bẹ vẽ thành vạch hình chữ V tối hơn.
    - Màu trái lấy từ `ripeness`; màu bắp chuối và cuống là hằng số `BUNCH_*`.
  - `fronds.blade` và `fronds.torn` (chỉ mía dùng, cả hai là tuỳ chọn và chỉ có trong định nghĩa khi dữ liệu ghi ra):
    - `blade` (0.2..2, mặc định 1): độ rộng phiến lá so với lá chuối. Lá mía dùng 0.35.
    - `torn: false`: phiến lá nguyên, không có vết xé, thon đều tới đầu lá nhọn thay vì đầu bầu.
  - `paintCanes` (kiểu thân `trunk.style: "cane"`, dùng cho `sugarcane_plant`): bụi `CANE_COUNT` (5) thân có đốt mọc từ một gốc hẹp rồi toả nhẹ lên trên. Thân ngoài thấp hơn và nằm sau.
    - Mỗi thân sáng ở bên trái. Mỗi đốt có một vòng tối, ngay dưới là một dải phấn sáng; một vài đốt có bẹ lá khô.
    - Mỗi thân có viền riêng để đọc được từng thân. Mọi tông màu suy ra từ `trunk.color` qua `stemTones` (mía tím `#6a2f4f`, mía xanh hoặc vàng chỉ cần đổi mã màu).
    - Độ rộng mỗi thân, khoảng cách đốt và độ toả nằm trong các hằng số `CANE_*`. Texture thân rộng bằng `trunk.width` cộng phần cỏ ở gốc.
    - Cây héo là bụi thân khô cùng vài lá khô mảnh (`_witheredHerb(box, rand, true)`).
  - Mía dùng lại `paintPanicle` làm **bông cờ** **dựng đứng** (màu trắng tím nhạt, `scale` 0.8, `bend` 0.05). `tilt` ±172 cho cặp bông giữa và ±160 cho cặp bông ngoài, nên cổ bông ở dưới và đầu bông chĩa lên, hơi ngả ra ngoài. Bông nhô lên khỏi tán lá (`y` khoảng -0.54..-0.8). Bông cờ báo cây đã thu hoạch được: sau khi chặt, cây mọc lại không có bông cho tới lần chín sau.
  - `fronds.leaflets: true` (chỉ dừa dùng): lá xẻ lông chim, vẽ bằng `_paintFeather` thay cho phiến lá xé.
    - Hai hàng lá con nhọn, tách rời nhau dọc gân giữa; khe giữa các lá con là màu viền tối. Lá con nghiêng dần về đầu lá và hơi rủ xuống.
    - Đầu lá nhọn hơn lá xé 10% (`LEAFLET_TIP`). Khoảng cách, độ dày, góc và độ rủ nằm trong các hằng số `LEAFLET_*`.
    - Áp dụng cho mọi giai đoạn, cả cây héo. Khi bật thì bỏ qua `torn`.
  - `paintCoconut` (dáng quả `coconut`, dùng cho `coconut_plant`): trái dừa nguyên, rộng hơn cao, đỉnh vỏ sáng, có các sợi xơ ngang. Mọi tông màu suy ra từ `ripeness`. Dáng này bỏ qua `tilt` và `bend`; quả rơi dùng cùng hình.
  - `paintBlades` (dáng tán `blades`, dùng cho `rice_plant`): khóm lá mảnh, nhọn, mọc từ **gốc** (đáy texture tán), không có thân cao.
    - Dùng lại `fronds.count` (sapling tối đa 4 lá, young 8) và `fronds.droop` (đầu lá ngoài rủ thấp hơn). Đặt `fronds.drape` = 0.9 để khóm lá che gần hết thân ngắn.
    - `fronds.spread` (0..0.9, tuỳ chọn): khóm mọc từ một **mảng đất tròn** rộng bằng `spread` lần bề rộng tán, gồm 3 hàng lá trước sau, mỗi hàng `count` lá. Lúa dùng 0.68. Không ghi thì khóm mọc từ một gốc hẹp. Nên đi kèm `fronds.blade` (lúa 0.5) để lá không to bè ra theo tán. Hàng trước nằm thấp hơn gốc cây (`tuftDepth` trong `tree-geometry.func.ts`).
    - Lá giữa đứng và cao, lá ngoài cong ra hai bên, xen kẽ lá ngắn ở phía trước. Nửa trái lá sáng, nửa phải tối.
    - Cây héo của tán `blades` là khóm lá khô xẹp xuống (`_witheredTuft`), không có thân giả khô.
  - `paintPanicle` (dáng quả `panicle`, dùng cho bông cờ mía và bông lúa rơi): cuống ngắn và hạt xếp hai bên. Nhận `BunchPose` như buồng chuối.
  - `paintGrainStalk` (dáng quả `stalk`, dùng cho `rice_plant`): mỗi "quả" là **cả một cây lúa**, gồm thân và bông, mọc từ gốc.
    - Độ dài đo theo đường cong, chia thân : bông = `STALK_RATIO` : `PANICLE_RATIO` (0.335 : 0.665, khoảng 1 : 2), tính bằng số nguyên px. Chỉnh tổng chiều dài bằng `STALK_LENGTH_SCALE` (1.4). Bông dài hơn thì thêm hàng hạt (`STALK_ROW_SPACING`), hạt không to ra.
    - Đường cong là một cung parabol: gần gốc đứng, càng gần ngọn bông càng cong. Thân càng nghiêng thì bông càng cúi (`STALK_NOD*`), nên cả khóm tạo thành hình vòm. Độ dài và góc của mỗi thân lệch ngẫu nhiên ±6% (`STALK_JITTER`).
    - **Tâm texture là gốc thân**: mọi slot đặt trong mảng gốc của khóm (tâm mảng có `y` = 0.66 với lúa; `x` trong khoảng ±0.75, `y` trong khoảng 0.5..1.03), `tilt` là góc nghiêng ở gốc và **cùng dấu với `x`** (ngược với buồng chuối). Thân càng ở ngoài thì nghiêng càng nhiều (lúa từ 2 đến 13).
    - Số thân là `fruitSet.min`/`max` (lúa 17 đến 29, mỗi vụ 102 đến 174 hạt). Slot được lấy **theo thứ tự trong dữ liệu** (không ngẫu nhiên): ghi thân giữa trước, rồi từng cặp trái phải, để khóm luôn cân.
  - **Ô đất ngập nước** (`visual.flooded: true`, chỉ lúa dùng): khi cây còn sống, ô đất ngập nước có hoạt ảnh gợn sóng. Không khai báo thì đất khô như thường.
    - Phần **diện tích** ô bị ngập nằm ở `RenderConfig.flood.cover`: `growing` 75% khi cây đang lớn, `ripe` 10% (vũng quanh gốc) khi thu hoạch được. Phần còn lại là bờ đất.
    - Nước lan ra khi gieo, rút về vũng nhỏ khi cây chín, và cạn khi cây héo, bị dọn hoặc gặt xong.
    - Các ô ngập cùng mức **nằm cạnh nhau** hoà thành một mặt nước (`FloodJoints`, vẽ bằng `paintFloodJoint`), sóng chạy liền và cùng nhịp; chỉ còn bờ đất ở viền ngoài ruộng. Vũng `ripe` không bao giờ nối.
    - Vẽ bằng `paintFloodTile` (`ground-painter.ts`) thành `flood.frames` khung lặp cho mỗi mức nước, hiển thị bằng `FloodRenderer` (`render/layers/`) nằm giữa lớp đất và lớp cây. Khi tắt hoạt ảnh, nước đứng yên.
  - `paintFallenBunch`: quả rơi là một nải nằm ngang.
  - `paintLeafyStems` (dáng tán `stems`, dùng cho `potato_plant`): cây thân thảo đứng như cây rau, gồm vài **thân mềm mảnh** mọc từ một gốc ở đáy texture, toả nhẹ và cong dần ra ngoài về phía ngọn. Đoạn dưới thân trơ; **lá kép** mọc so le từ khoảng 1/3 thân trở lên, mỗi ngọn có một lá.
    - Lá dùng khối `visual.leaf` của cây leo (`shape`, `size`, `count`, `lobes`, `serrated`, `veins`, `color`) và vẽ bằng `paintVineLeaf`, nhưng **không cần cột chống**. Khoai tây dùng `pinnate`, 5 lá chét, `size` 0.5, 20 lá; lá `rib` bị từ chối.
    - Số thân theo giai đoạn: 1 / 3 / 4 (`HERB_STEMS` trong factory); số lá: 20% / 60% / 100% của `leaf.count` (`HERB_LEAF_SHARE`). Cứ ba lá thì một lá nằm sau thân và tối hơn một tông.
    - Tán đứng trên mặt đất như `basal_leaves` (`tree-geometry.func.ts`), sprite thân chỉ là cỏ quanh gốc. Củ đặt ở `y` = nửa chiều cao tán `mature`.
    - Độ toả, độ dày thân, chỗ bắt đầu có lá và góc lá nằm trong các hằng số `HERB_*` của `herbaceous-painter.ts`.
- Kiểu dáng nằm trong các hằng số của module (`FROND_*`, `BUNCH_*`, `SHEATH_*`), không nằm trong dữ liệu loài. Chỉnh hằng số sẽ đổi kiểu dáng của **mọi** cây thân thảo.
- Biến thể ±15% (`tree.shapeVariants`) tự áp dụng cho tán. Buồng quả không bám theo cành, nên chỉ co giãn theo tán.

## 6. Kiểm tra và test

- Test dữ liệu nằm trong `crop-prototype.spec.ts` (gồm test cho model `herbaceous_plant` và test cho loài cụ thể).
- Test phần vẽ: `herbaceous-painter.spec.ts` (thân thon dần và có nếp bẹ, tán rộng sang hai bên, buồng quả) và `tree-texture-factory.spec.ts` (kích thước texture, `pixelDetail`).
- Chạy lệnh test headless và giữ coverage như trong fruit-tree.md. Xem cây thật bằng công cụ Dev trên route grassland. Khi có ảnh mẫu, so dáng tán (độ rộng, độ rũ) và màu buồng quả ở cả 4 trạng thái.
