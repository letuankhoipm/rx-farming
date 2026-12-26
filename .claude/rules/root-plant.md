---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây lấy củ (model chung: `root_plant`)

Cây lấy củ **thu hoạch củ** nằm dưới đất thay vì quả. Cơ chế quả được dùng lại nguyên vẹn: mỗi "quả" hiển thị là **một củ đứng ở gốc cây, một phần nhô khỏi mặt đất**. Cây mẫu là củ cải trắng (`white_radish`); khoai tây dùng chung dáng củ này. Rule [fruit-tree.md](fruit-tree.md), [herbaceous-plant.md](herbaceous-plant.md) (`fruitSet`) và [flower-plant.md](flower-plant.md) (lá `basal_leaves`) vẫn áp dụng; file này chỉ ghi phần khác.

## 1. Mô hình dữ liệu

- Chuỗi prototype: `tree` → `fruit_tree` → `root_plant` → (tuỳ chọn) `<loài>_plant` → entry trong `crops.json`.
- `root_plant` đã có sẵn:
  - Mùa xuân, thu, đông; ưa xuân và thu. sapling 2 ngày → young 3 ngày → mature.
  - Thu hoạch **một lần** (`regrow.maxHarvests` 1), `yield` 1–1, `xpOnHarvest` 6, cấp 1, `maxWitherDays` 3.
  - `canopy.shape: "basal_leaves"`, lá `lyrate` (lá củ cải: cuống trơn, các thuỳ bên rồi thuỳ cuối tròn lớn), 2 / 4 / 6 lá, màu `#5aa83e`. Tán: sapling 0.65 × 0.6, young 1.3 × 1.1, mature 1.9 × 1.6, withered 1.1 × 0.6.
  - `fruit.shape: "root"`, `maxVisible` 1, `scale` 1.4, một slot ở gốc (`y` = nửa chiều cao tán `mature`).
  - Không ra hoa mùa xuân, không đổi màu mùa thu, không trụi lá mùa đông.
- Loài mới chỉ ghi phần khác: id, `keyPrefix`, `fruit.fruitId` và `fruit.ripeness` (màu củ).

### Dáng củ `visual.root`

| `form` | Hình dáng | Dùng cho |
|---|---|---|
| `taproot` (mặc định) | Củ dài đứng thẳng, đỉnh tròn, **vai** ngả theo màu lá, vài vạch ngang mờ | củ cải, cà rốt |
| `tuber` | Củ tròn hoặc bầu dục, rộng hơn cao, nằm nhô nửa khỏi đất, có mắt củ tối | khoai tây |

- `root` chỉ được khai báo khi `fruit.shape` là `root`. `fruit.shape: "root"` cần `canopy.shape` là `basal_leaves`, `bush` hoặc `stems` (khoai tây, xem [herbaceous-plant.md](herbaceous-plant.md) mục 5).
- Màu thân củ lấy từ `fruit.ripeness`. Vai củ (`taproot`) pha 45% màu `canopy.baseColor` (`ROOT_SHOULDER_TINT`). Đất vun ở gốc là `ROOT_SOIL` trong `pixel-palette.ts`. Không thêm màu vào code vẽ.
- Cỡ củ chín: rộng `d` = `unitPx` × `appleSizeByRipeness.ripe` × `fruit.scale` px. `taproot` cao 1.3·`d` trên mặt đất, `tuber` cao 0.5·`d`.

## 2. Vị trí củ (`fruit.slots`)

- **Tâm texture là gốc củ trên mặt đất** (giống `stalk`, `bloom`), nên slot là chỗ củ cắm xuống đất.
- Tán `basal_leaves` và `stems`: `y` = nửa chiều cao tán `mature`. Tán `bush` đứng trên thân, nên mặt đất thấp hơn: tính lại bằng `treeGeometry`.
- Nhiều củ mỗi cây: tăng `maxVisible`, thêm slot và dùng `fruitSet` (max ≤ `maxVisible`). Slot được lấy **theo thứ tự trong dữ liệu**: ghi củ giữa trước, rồi từng cặp trái phải.
- Củ không nghiêng: `tilt` bị bỏ qua.

## 3. Giai đoạn củ

| Trạng thái cây | Hiển thị |
|---|---|
| `sapling` | Chỉ có lá |
| `young`, hoặc `mature` chưa thu hoạch được | Củ non `unripe`: nhỏ và nhô ít khỏi đất. Số củ = nửa `maxVisible`, làm tròn lên (`BUD_SHARE`) |
| Chín (thu hoạch được) | `fruitCount` củ `ripe` |
| `withered` | Lá vàng gục xuống đất quanh một củ nhỏ khô |

- Lá của cây lấy củ **không có phần trước** (`treeFrontKey`): mọi lá nằm sau củ, nên củ luôn thấy rõ.
- Với tán `basal_leaves`, **lá mọc từ đỉnh củ**: `TreeView` nâng sprite tán lên bằng chiều cao phần củ nhô khỏi đất, trừ `ROOT_LEAF_SINK` (3 px) để chân lá khuất sau đỉnh củ (`rootLeafLift` trong `root-painter.ts`). Cây con chưa có củ thì lá mọc từ mặt đất; củ non nâng lá một ít, củ chín nâng lá cao nhất. Tán `bush` và các tán khác không bị nâng.
- Củ nhổ lên (texture `fallen`): `taproot` nằm ngang, đỉnh bên trái, thon dần thành đuôi; `tuber` là cả củ bầu dục.

## 4. Phần vẽ

| File | Nội dung |
|---|---|
| `render/assets/tree/root-painter.ts` | `paintRoot` (củ đứng và đất vun), `paintPulledRoot`, cỡ củ `rootSize` / `rootExtent` / `pulledRootSize`; hằng số `ROOT_STAGE`, `ROOT_FORM`, `TUBER_*`, `SOIL_*` |
| `render/assets/plant/flower-painter.ts` | Lá `lyrate` (`_lyrateWidth`, `LYRATE_*`) |
| `render/assets/tree/tree-texture-factory.ts` | `case 'root'`, `_root`, `_pulledRoot`, `_witheredRootCrop` |
| `render/trees/tree-view.ts` | Củ non khi cây còn `young`; nâng lá lên đỉnh củ (`_raiseLeaves`) |
| `farming/logic/flower-visual-validation.ts` | Kiểm tra `root` và tán đi kèm |

- Thêm dáng củ: thêm giá trị vào `RootForm` và `ROOT_FORMS` (`farming/model/tree-visual.ts`), thêm tỉ lệ vào `ROOT_FORM`, vẽ thân củ trong `paintRoot` và `paintPulledRoot`, rồi thêm test.
- Icon hạt giống: thêm mục vào `ICONS` trong `scripts/generate-crop-icons.mjs` rồi chạy script.

## 5. Kiểm tra và test

- Dữ liệu: `crop-prototype.spec.ts` (`root_plant`, `white_radish`), `crop-registry.spec.ts` (danh sách id, validation `root crop`).
- Phần vẽ: `render/tests/assets/root-painter.spec.ts`, `flower-painter.spec.ts` (lá `lyrate`), `tree-texture-factory.spec.ts`, `tree-view.spec.ts`.
- `// TODO(spec): cân bằng số ngày lớn, XP, giá và sản lượng của củ cải?` Đang là giá trị khởi điểm cho cây nhanh, rẻ.
