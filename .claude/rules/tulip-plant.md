---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc cho hoa tulip (`tulip_plant` → `tulip`)

Tulip là cây mẫu của model hoa. Mọi quy tắc chung nằm ở [flower-plant.md](flower-plant.md); file này chỉ ghi phần riêng của tulip.

## 1. Thông số tham chiếu

| Thuộc tính | Giá trị | Ghi chú |
|---|---|---|
| `trunk` | cao 0.9 tile, màu `#5b9a52` | Cuống nhẵn, thẳng, không phân nhánh; chỉ hơi gục khi còn là nụ |
| `leaf` | `lanceolate`, 1 / 5 / 9 lá, `spread` 0.6, màu `#4f9a62` | Xanh lam phủ sáp, gân giữa nhạt. `canopy.baseColor` đặt cùng màu |
| `canopy.sizeByState` | sapling 0.4 × 0.5, young 1.2 × 0.9, mature 1.8 × 1.2, withered 1.4 × 0.8 | Chỉ là khóm lá; bông nằm cao hơn |
| `bloom` | `cup`, 6 cánh, `size` 9, màu mặc định của `tulip_plant` `#d8283c`; entry `tulip` ghi đè bằng bảng 9 màu (`color` + 8 `variantColors`): `#e53806` đỏ rực, `#da4c4d` đỏ tulip đậm, `#ff878d` san hô, `#ee6c3c` cam cháy, `#f49a5f` cam sáng, `#f2bc39` vàng nắng, `#fff4e5` vàng kem, `#a47f4c` nâu gỗ, `#41282d` nâu trầm. Mỗi cây (mỗi ô đất) một màu trong 9 màu này, tung ngẫu nhiên mỗi lần chọn hạt tulip; xem flower-plant.md | Bông 9 × 11 px, hình trứng. Cánh trong sáng hơn cánh ngoài, đáy bông có đốm tối |
| `fruit.slots` | 15 slot, 3 hàng so le: sau 4 (`y` 0.27), giữa 5 (`y` 0.44), trước 6 (`y` 0.6) | Trong một hàng, bông cách nhau khoảng 10 px. Chỉ dùng `tilt` 2, ±4, ±10, ±16 để ít texture |
| `fruit.maxVisible` | 15 | |
| `fruitSet` | 10–15 bông, `perFruit` 1 | Xuân +1, hạ -1, thu 0, đông -1; bão -1, tuyết -1 |
| `yield` | 10–15 | Chỉ để tham khảo, thu hoạch dùng `fruitSet` |

## 2. Thêm màu tulip khác

Thêm một entry trỏ tới `tulip_plant`, không sửa prototype và không thêm code:

```json
{
  "id": "yellow_tulip",
  "displayName": "crop.yellow_tulip",
  "prototype": "tulip_plant",
  "seedItemId": "yellow_tulip_bulb",
  "harvestItemId": "yellow_tulip",
  "visual": {
    "keyPrefix": "tree_yellow_tulip",
    "bloom": { "color": "#f2c230" },
    "fruit": { "fruitId": "yellow_tulip" }
  }
}
```

## 3. Giá trị khởi điểm và câu hỏi còn mở

File JSON không ghi được chú thích, nên các câu hỏi nằm ở đây.

- `// TODO(spec): cân bằng số ngày lớn, XP, cấp và số ngày héo của tulip?` Đang chép từ `tomato_plant`: sapling 2 ngày, young 3 ngày, `xpOnHarvest` 9, `requiredFarmingLevel` 2, `maxWitherDays` 3.
- `// TODO(spec): tulip mọc lại sau khi cắt, hay chỉ thu hoạch một lần?` Đang mọc lại sau 3 ngày như `tomato_plant`.
- `// TODO(spec): tulip trồng được cả 4 mùa, hay chỉ mùa xuân?` Đang cho cả 4 mùa, mùa chỉ làm lệch số bông.
- `// TODO(spec): tên vật phẩm giống là tulip_bulb, hay tulip_seed như các cây khác?` Đang dùng `tulip_bulb`.
- `// TODO(spec): có hiện nụ khi cây còn young và khi đang mọc lại không?` Đang hiện 8 nụ.
- `// TODO(spec): có cần giảm giá bán hay XP khi mỗi cây cho 10–15 bông (trước đây 3–5)?` XP mỗi lần thu hoạch vẫn là 9.

Icon hạt giống `src/assets/icons/crops/tulip.png` sinh bằng `node scripts/generate-crop-icons.mjs` (mục `tulip`). Muốn sửa hình thì sửa script rồi chạy lại, không sửa file PNG.
