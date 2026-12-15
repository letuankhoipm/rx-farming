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

## 3. Vị trí buồng quả

- Lá mọc ra từ **đỉnh thân**. Đỉnh thân nằm cách đáy texture tán một khoảng bằng `round(trunk.height * max(0.25, fronds.drape))` px.
- Các buồng **chụm đầu vào nhau ở đỉnh thân** rồi toả xuống dưới. Mỗi slot có tham số `tilt` (độ nghiêng của sprite, đơn vị độ, từ -90 đến 90, dương là xoay theo chiều kim đồng hồ quanh tâm sprite):
  - Buồng bên trái `tilt` dương, buồng bên phải `tilt` âm, nên đầu buồng ngả vào thân.
  - Buồng trong nghiêng ít, buồng ngoài nghiêng nhiều hơn và nằm sau buồng trong (sprite có `y` lớn hơn được vẽ đè lên).
  - Buồng vẫn đung đưa quanh góc nghiêng của nó.
- Với chuối (đơn vị `unitPx`, tính từ tâm tán):
  - Buồng trong: `x` khoảng ±0.3, `y` khoảng 0.87, `tilt` ±12.
  - Buồng ngoài: `x` khoảng ±0.55, `y` khoảng 0.73, `tilt` ±35.
- Cách tính slot khi đổi kích thước:
  - Chọn **điểm đầu buồng** T, nằm sát đỉnh thân (cách tâm thân vài px, ngay dưới đỉnh thân).
  - Đỉnh thân nằm dưới tâm tán `canopy.height/2 - round(trunk.height*max(0.25, drape))` px.
  - Với nửa chiều cao buồng `b` (px) và góc θ: tâm buồng = `(T.x - b·sinθ, T.y + b·cosθ)`. Chia cho `unitPx` để ra `x`, `y`.
- `tilt` dùng được cho mọi loại quả, không riêng cây thân thảo.

## 4. Phần vẽ (`render/assets/herbaceous-painter.ts`)

- Đây là module pixel-art riêng cho cây thân thảo. `TreeTextureFactory` gọi sang module này cho thân kiểu `stem`, tán kiểu `fronds`, cây héo kiểu `stem` và quả dạng `bunch`. Bảng màu dùng chung nằm ở `pixel-palette.ts`.
  - `paintPseudostem`: các bẹ lá xếp chồng và nghiêng chéo, mép trên của mỗi bẹ sáng, mép dưới có nếp tối; thân thon dần lên ngọn, gốc hơi loe. Texture thân rộng hơn thân một chút để vẽ gốc loe và cỏ.
  - `paintFronds`: lá dồn về hai bên nên tán rộng hơn cao. Lá phía sau vẽ trước và tối hơn một tông. Mỗi lá gồm cuống, phiến lá có vết xé hai bên mép, gân giữa màu sáng, và viền riêng.
  - `paintBunch`: theo ảnh buồng chuối thật:
    - 4 nải xếp chồng, nải dưới đè lên nải trên và hẹp dần xuống dưới.
    - Mỗi nải có 4 trái chĩa lên, cong hình chữ C, viền tối để tách từng trái.
    - Cuống xanh ngắn ở trên.
    - Trục buồng xanh chạy xuống dưới các nải, mang **bắp chuối tím ở dưới cùng** (`BUNCH_HEART_*`): hình giọt nước tròn trên nhọn dưới, đầu hơi cong, các lớp bẹ vẽ thành vạch hình chữ V tối hơn.
    - Màu trái lấy từ `ripeness`; màu bắp chuối và cuống là hằng số `BUNCH_*`.
  - `paintFallenBunch`: quả rơi là một nải nằm ngang.
- Kiểu dáng nằm trong các hằng số của module (`FROND_*`, `BUNCH_*`, `SHEATH_*`), không nằm trong dữ liệu loài. Chỉnh hằng số sẽ đổi kiểu dáng của **mọi** cây thân thảo.
- Biến thể ±15% (`tree.shapeVariants`) tự áp dụng cho tán. Buồng quả không bám theo cành, nên chỉ co giãn theo tán.

## 5. Kiểm tra và test

- Test dữ liệu nằm trong `crop-prototype.spec.ts` (gồm test cho model `herbaceous_plant` và test cho loài cụ thể).
- Test phần vẽ: `herbaceous-painter.spec.ts` (thân thon dần và có nếp bẹ, tán rộng sang hai bên, buồng quả) và `tree-texture-factory.spec.ts` (kích thước texture, `pixelDetail`).
- Chạy lệnh test headless và giữ coverage như trong fruit-tree.md. Xem cây thật bằng công cụ Dev trên route grassland. Khi có ảnh mẫu, so dáng tán (độ rộng, độ rũ) và màu buồng quả ở cả 4 trạng thái.
