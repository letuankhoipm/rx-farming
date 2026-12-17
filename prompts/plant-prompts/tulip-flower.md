# Prompt: tạo category hoa (`flower_plant`) và instance hoa tulip

Bạn là kỹ sư game 2D pixel-art trong dự án farming này. Hãy làm **hai việc theo thứ tự**:

1. Tạo **abstract (prototype) mới cho category hoa**: `flower_plant`.
2. Tạo **instance hoa tulip** dựa trên abstract đó: `tulip_plant` (prototype loài) → `tulip` (entry trong `crops.json`).

## 0. Việc phải làm trước khi viết bất cứ thứ gì

- Đọc các rule hiện có trong thư mục rules: `fruit-tree.md`, `herbaceous-plant.md`, `climbing-plant.md` (nếu có). Chúng là chuẩn về cách thêm dữ liệu, `fruitSet`, slot quả, `tilt`, validation, test. **Làm theo đúng cách đó**, không tự đặt quy ước khác.
- Đọc `crop-prototypes.json`, `crops.json`, `render/assets/` (`tree-texture-factory`, `pixel-palette.ts`, các painter hiện có) để biết tên trường, đơn vị (`unitPx`, tile) và chuỗi kế thừa thật. Nếu rule và code mâu thuẫn, **code là đúng**; ghi chú lại sự khác biệt.
- Không đoán tên file, tên hàm hay tên trường. Chỗ nào không chắc, ghi `// TODO(spec):` kèm câu hỏi cụ thể rồi chọn phương án an toàn nhất.
- Chỉ thêm dữ liệu khi có thể. Chỉ viết code mới cho **dáng cây, dáng lá, dáng hoa chưa có**.

## 1. Việc 1: abstract `flower_plant`

### Ý nghĩa
Hoa là cây trồng **thu hoạch bông** thay vì quả. Cây thấp, thân mảnh, lá mọc sát gốc hoặc dọc thân, bông ở đỉnh thân. Ta tái dùng cơ chế quả của `fruit_tree`: **mỗi "quả" hiển thị là một bông hoa trên cuống riêng**, `fruitSet` quyết định số bông, thu hoạch cho `fruitCount × perFruit` đơn vị hoa.

### Yêu cầu dữ liệu
- Chuỗi: `tree` → `fruit_tree` → `flower_plant` → `<loài>_plant` (tuỳ chọn) → entry trong `crops.json`.
- `flower_plant` có sẵn mặc định:
  - `trunk.style: "stem"`, thân mảnh xanh `#5f9a3a`, `trunk.width` ≈ 0.08 tile.
  - `canopy.shape: "basal_leaves"` (kiểu tán mới: khóm lá mọc từ gốc).
  - `fruit.shape: "bloom"`, `fruit.maxVisible` mặc định 5.
  - Không rụng lá mùa đông, không đổi màu mùa thu.
  - `fruitSet` mặc định: `min 1, max 3, perFruit 1`, độ lệch mùa/thời tiết để 0 (loài tự ghi đè).
- Các tham số định hình loài (loài chỉ ghi phần khác):
  - `bloom.form`: `cup` (tulip), `daisy`, `rosette` (hồng), `spike`, `trumpet`.
  - `bloom.color`: **một màu chính**, mọi tông cánh (sáng, giữa, bóng, viền) suy ra bằng hàm trong `pixel-palette.ts` (thêm `petalTones` nếu chưa có). Không thêm màu nào vào code vẽ.
  - `bloom.petals`, `bloom.size` (px), `bloom.center` (màu nhị/nhuỵ, tuỳ chọn).
  - `leaf.shape`, `leaf.count` theo giai đoạn, `leaf.color`.
  - `canopy.sizeByState` cho sapling, young, mature, withered.
- Cách đặt slot (theo chuẩn `stalk` của lúa): mỗi bông là cả một cuống mọc từ **gốc khóm**; `x` lệch tối đa vài px, `tilt` cùng dấu với `x`; slot ghi **theo thứ tự trong dữ liệu**, thân giữa trước rồi từng cặp trái - phải để khóm luôn cân.

### Yêu cầu hình ảnh (pixel-art, bắt buộc)
- Module vẽ mới: `render/assets/flower-painter.ts`, gồm tối thiểu `paintBasalLeaves`, `paintFlowerStem` (cuống + bông), `paintBloom(form, ripeness)`, `_witheredFlower`. `TreeTextureFactory` gọi sang module này cho `canopy.shape: "basal_leaves"` và `fruit.shape: "bloom"`.
- Mỗi vật liệu tối đa **4 tông** (sáng, giữa, bóng, viền); ánh sáng đến từ **trên-trái**; viền tối **1 px**; **không** khử răng cưa, không alpha nửa trong suốt; xoay bằng ánh xạ từng điểm như `BunchPose`; tôn trọng `pixelDetail`.
- Giai đoạn bông theo `ripeness`: `unripe` là nụ khép (chỉ thấy đài và chóp cánh), `ripe` là bông nở. Cây héo: thân gục, cánh nâu khô rũ, lá vàng.
- Hằng số kiểu dáng nằm trong module (`BLOOM_*`, `PETAL_*`, `BASAL_*`), không nằm trong dữ liệu loài.

## 2. Việc 2: instance hoa tulip

Tạo `tulip_plant` (prototype loài, kế thừa `flower_plant`) và entry `tulip` trong `crops.json` tham chiếu tới nó. Các màu tulip khác (đỏ, vàng, hồng, tím, trắng) sau này chỉ là entry khác trỏ cùng `tulip_plant` và đổi `bloom.color`; vì vậy **không hardcode màu trong `tulip_plant`**, chỉ đặt màu mặc định là đỏ `#d8283c`.

### Thông số tham chiếu của tulip
| Thuộc tính | Giá trị | Ghi chú |
|---|---|---|
| `trunk` | xanh lục hơi lam `#5b9a52`, cao 0.9 tile, rộng 0.08, **thẳng, không phân nhánh** | Cuống nhẵn, đỉnh hơi cong khi nụ |
| `leaf.shape` | `lanceolate` (dải rộng, thuôn nhọn) | 2 đến 3 lá bản to mọc sát gốc, ôm thân, xanh lam phủ sáp `#4f9a62`, gân giữa nhạt, đầu lá cong nhẹ ra ngoài. Theo giai đoạn: sapling 1 lá, young 2 lá, mature 3 lá |
| `bloom.form` | `cup` | Bông hình **ly/chén**: 6 cánh (3 ngoài, 3 trong) khép thành hình trứng, đỉnh cánh nhọn nhẹ, bông cao hơn rộng ~1.3 lần |
| `bloom.size` | ~9 × 11 px khi nở | |
| Màu bông | `unripe` nụ xanh ngả sang màu hoa ở chóp; `ripe` nở đủ, cánh trong sáng hơn cánh ngoài 1 tông; **đáy bông có đốm tối** | |
| `canopy.sizeByState` | sapling 0.4 × 0.5, young 0.7 × 0.9, mature 0.9 × 1.2, withered 0.7 × 0.8 | Tán hẹp: chỉ là khóm lá gốc, bông nằm trên đỉnh cuống |
| `fruit.maxVisible` | 5 | |
| `fruitSet` | `min 3, max 5, perFruit 1` | Khởi điểm; mỗi cuống một bông |
| `season` | spring +1, summer -1, autumn 0, winter -1 | Tulip nở rộ vào xuân, sợ nóng |
| `weather` | sunny 0, cloudy 0, rainy 0, stormy -1, snowy -1 | |

### Slot bông (ví dụ, hiệu chỉnh theo texture thật)
Gốc khóm ở `y` ≈ nửa chiều cao tán; ghi theo thứ tự: giữa, rồi từng cặp trái - phải.
`{x: 0, y: 0.5, tilt: 2}`, `{x: -2px, y: 0.5, tilt: -10}`... (tilt cùng dấu x theo chuẩn `stalk`; hãy đối chiếu quy ước dấu trong code trước khi chốt).

## 3. Sản phẩm cần bàn giao

1. `crop-prototypes.json`: thêm `flower_plant` và `tulip_plant`.
2. `crops.json`: thêm entry `tulip` (đủ trường bắt buộc giống các cây khác: tên hiển thị, giá, số ngày, thu hoạch; **không bịa giá trị kinh tế**, lấy từ cây có sẵn gần nhất rồi ghi `// TODO(spec)` để cân bằng sau).
3. `render/assets/flower-painter.ts` và chỗ đăng ký trong `TreeTextureFactory`.
4. `pixel-palette.ts`: thêm `petalTones` (và `leafTones` nếu chưa có), tái dùng `stemTones`.
5. Rule mới cho các lần sau, cùng format và frontmatter `paths` với các rule hiện có:
   - `flower-plant.md`: mô hình chung (mục 1 ở trên, viết lại theo chuẩn rule).
   - `tulip-plant.md`: chỉ phần khác của tulip.
6. Test:
   - `crop-prototype.spec.ts`: `flower_plant` có mặc định đúng; `tulip` kế thừa đúng; validation `fruitSet` (min ≥ 1, min ≤ max ≤ `maxVisible`, perFruit ≥ 1, độ lệch -3..3); save cũ vẫn tải được.
   - `flower-painter.spec.ts`: lá mọc từ gốc, bông cao hơn rộng, nụ khác bông nở, cây héo khác cây sống, `pixelDetail` thấp vẫn giữ hình; không có pixel alpha nửa trong suốt.
   - `tree-texture-factory.spec.ts`: kích thước texture đúng.

## 4. Điều kiện nghiệm thu
- Chạy test headless, giữ coverage như `fruit-tree.md`; không làm hỏng test hiện có.
- Xem cây thật bằng công cụ Dev trên route grassland, ở cả 4 giai đoạn và cả nụ lẫn bông nở.
- `git diff` chỉ gồm các file nêu ở mục 3; không sửa logic của cây khác.
- Cuối cùng báo cáo ngắn: đã làm gì, giá trị nào đang là khởi điểm, mọi `// TODO(spec)` còn lại.