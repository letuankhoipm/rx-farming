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
  - Thân màu nâu `#8a5a30`, lá `#3e9a3a`.
  - Ra quả quanh năm (4 mùa), không ra hoa mùa xuân, không đổi màu mùa thu, không trụi lá mùa đông.
- Loài mới chỉ ghi phần khác: chiều cao thân, kích thước tán theo giai đoạn, `fronds.count` và `fronds.droop`, và phần `fruit`.
- Nếu nhiều cây cùng một loài (ví dụ chuối tiêu, chuối sứ), tạo prototype `<loài>_plant` rồi cho các entry trong `crops.json` tham chiếu tới nó. Đây là cách `banana_tree` dùng `banana_plant`.

## 2. Thông số tham chiếu của cây chuối

| Thuộc tính | Giá trị chuối | Ghi chú |
|---|---|---|
| `trunk.width` / `height` | 0.3 / 2.2 tile | Thân cao khoảng 60% tổng chiều cao. Thân cao ≥ 3 lần thân rộng |
| `canopy.sizeByState.mature` | 2.6 × 3.6 | Tán rộng khoảng 0.7 lần tổng chiều cao |
| `fronds.count` | 9 (tối đa 16) | Theo giai đoạn: sapling 3 lá, young 5 lá, mature đủ số lá |
| `fronds.droop` | 0.75 | 0 thì lá dựng thẳng; 1 thì đầu lá rũ xuống tận đáy tán |
| `fruit.shape` | `bunch` | Mỗi quả hiển thị là một buồng 2 nải. `crescent` (một quả cong đơn lẻ) vẫn dùng được |
| `fruit.scale` | 2 | Buồng chuối to gấp khoảng 2 lần quả táo |
| `fruit.maxVisible` | 4 | Hai buồng mỗi bên thân |

## 3. Vị trí buồng quả

- Lá mọc ra từ **đỉnh thân**. Đỉnh thân nằm cách đáy texture tán một khoảng bằng 25% chiều cao thân (`TRUNK_OVERLAP`). Tâm tán thường nằm cao hơn đỉnh thân khoảng 0.4 đơn vị.
- Buồng quả treo dưới gốc lá, sát hai bên thân:
  - Hàng trên: `x` khoảng ±0.37, `y` khoảng 0.6.
  - Hàng dưới: lệch ra ngoài một chút, `x` khoảng ±0.45, `y` khoảng 1.1.
  - Đơn vị là `unitPx`, tính từ tâm tán.
- Nếu đổi chiều cao thân hoặc chiều cao tán, phải tính lại `y`: đỉnh thân nằm ở `canopy.height/2 - round(trunk.height*0.25)` px dưới tâm tán; buồng trên nằm thấp hơn đỉnh thân khoảng nửa chiều cao buồng.

## 4. Phần vẽ (`render/assets/herbaceous-painter.ts`)

- Đây là module pixel-art riêng cho cây thân thảo. `TreeTextureFactory` gọi sang module này cho thân kiểu `stem`, tán kiểu `fronds`, cây héo kiểu `stem` và quả dạng `bunch`. Bảng màu dùng chung nằm ở `pixel-palette.ts`.
  - `paintPseudostem`: các bẹ lá xếp chồng và nghiêng chéo, mép trên của mỗi bẹ sáng, mép dưới có nếp tối; thân thon dần lên ngọn, gốc hơi loe. Texture thân rộng hơn thân một chút để vẽ gốc loe và cỏ.
  - `paintFronds`: lá dồn về hai bên nên tán rộng hơn cao. Lá phía sau vẽ trước và tối hơn một tông. Mỗi lá gồm cuống, phiến lá có vết xé hai bên mép, gân giữa màu sáng, và viền riêng.
  - `paintBunch` / `paintFallenBunch`: buồng gồm 2 nải, mỗi nải 4 trái cong, đầu trái màu tối; quả rơi là một nải nằm ngang.
- Kiểu dáng nằm trong các hằng số của module (`FROND_*`, `BUNCH_*`, `SHEATH_*`), không nằm trong dữ liệu loài. Chỉnh hằng số sẽ đổi kiểu dáng của **mọi** cây thân thảo.
- Biến thể ±15% (`tree.shapeVariants`) tự áp dụng cho tán. Buồng quả không bám theo cành, nên chỉ co giãn theo tán.

## 5. Kiểm tra và test

- Test dữ liệu nằm trong `crop-prototype.spec.ts` (gồm test cho model `herbaceous_plant` và test cho loài cụ thể).
- Test phần vẽ: `herbaceous-painter.spec.ts` (thân thon dần và có nếp bẹ, tán rộng sang hai bên, buồng quả) và `tree-texture-factory.spec.ts` (kích thước texture, `pixelDetail`).
- Chạy lệnh test headless và giữ coverage như trong fruit-tree.md. Xem cây thật bằng công cụ Dev trên route grassland. Khi có ảnh mẫu, so dáng tán (độ rộng, độ rũ) và màu buồng quả ở cả 4 trạng thái.
