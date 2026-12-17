---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây dưa hấu (dây leo, mẫu: `watermelon_plant`)

Dưa hấu là dây leo thân mảnh có lông tơ, lá xẻ thuỳ sâu xanh xám, tua cuốn, hoa vàng nhỏ, quả to tròn vỏ xanh sọc. Mô hình chung là `climbing_plant`; xem [climbing-plant.md](climbing-plant.md) (cột chống, dây, lá, slot, pixel-art). File này chỉ ghi phần khác. Quả rất nặng nên **bắt buộc có địu lưới**.

## 1. Mô hình dữ liệu

- Chuỗi: `tree` → `fruit_tree` → `climbing_plant` → `watermelon_plant` → `watermelon` (entry trong `crops.json`).
- Ghi trong `watermelon_plant`:
```json
"watermelon_plant": {
  "prototype": "climbing_plant",
  "visual": {
    "support": { "kind": "trellis", "height": 2.1, "width": 0.18, "material": "wood", "color": "#9a7648", "crossbars": 2, "net": true },
    "trunk": { "color": "#6f9a3c" },
    "vine": { "coils": 3, "coilDirection": "ccw", "tendrils": 5, "tendrilColor": "#7fae4a" },
    "leaf": { "shape": "lobed", "size": 0.42, "count": 14, "lobes": 5, "serrated": false, "veins": true, "color": "#4f9a58", "frontRatio": 0.2 },
    "flower": { "shape": "star", "color": "#f2d548", "size": 0.1 },
    "canopy": { "sizeByState": {
      "sapling": { "width": 0.6, "height": 0.8 }, "young": { "width": 1.4, "height": 1.5 },
      "mature": { "width": 2.0, "height": 2.0 }, "withered": { "width": 1.3, "height": 1.4 } } },
    "fruit": { "shape": "melon", "scale": 1.5, "maxVisible": 3, "hang": "down", "sling": "net", "stalk": 3, "pattern": "stripes" }
  }
}
```

## 2. Thông số tham chiếu

| Thuộc tính | Giá trị | Ghi chú |
|---|---|---|
| `support.kind` | `trellis`, cao 2.1 tile | Hai cột đứng + hai xà ngang + lưới; **cột đứng trái là cột chính** để dây quấn |
| `leaf.shape` | `lobed`, 5 thuỳ | Lá xẻ lông chim sâu, xanh xám pha lam, không răng cưa |
| `vine.tendrils` | 5 | Tua cuốn lò xo màu xanh nhạt |
| `flower` | sao 5 cánh, vàng | Chỉ hiện khi young và mature |
| `fruit.shape` | `melon` | Hình bầu dục rộng hơn cao ~1.2 lần |
| `fruit.pattern` | `stripes` | Sọc xanh đậm - xanh nhạt dọc từ cuống xuống đáy, mép sọc lượn zích zắc |
| Màu quả theo `ripeness` | `unripe` xanh sáng ít sọc; `ripe` xanh thẫm sọc rõ + mảng vàng nhạt (đốm nằm đất) ở đáy | Mọi tông suy ra từ một màu chính |
| `fruit.maxVisible` | 3 | Quả lớn, không treo nhiều |
| `fruitSet` | min 1, max 3, perFruit 1 | Giá trị khởi điểm, cân bằng lại theo `business/mechanism` |

## 3. Hình dáng cần thể hiện (pixel-art)

- **Lá:** mỗi lá có 5 thuỳ, thuỳ giữa dài nhất, khe giữa các thuỳ sâu tới nửa lá; gân giữa sáng, 2 gân phụ chạy vào thuỳ bên. Cỡ lá khoảng 9 đến 11 px (mask), viền tối 1 px.
- **Quả `melon`:** hình bầu dục, sọc dọc 3 tông xanh; viền tối 1 px; điểm sáng nhỏ ở trên-trái; cuống xanh ngắn trên đỉnh. Quả chín thêm mảng vàng ở đáy.
- **Địu:** lưới ô vuông 1 px vàng rơm ôm quanh quả, 4 dây gom về một điểm treo vào xà trên.

## 4. Vị trí quả

- Quả treo ở nửa dưới tán (`y` khoảng 0.15 đến 0.7), xen kẽ trái - phải, `tilt` ±(5..10).
- Ví dụ slot (`unitPx` từ tâm tán): `{x: -0.38, y: 0.3, tilt: 6}`, `{x: 0.4, y: 0.5, tilt: -8}`, `{x: -0.32, y: 0.72, tilt: 5}`. Điểm treo của địu nằm trên xà ngang gần nhất.

## 5. `fruitSet`

```json
"fruitSet": { "min": 1, "max": 3, "perFruit": 1,
  "season": { "spring": 0, "summer": 1, "autumn": 0, "winter": -1 },
  "weather": { "sunny": 1, "cloudy": 0, "rainy": -1, "stormy": -1, "snowy": -1 } }
```

## 6. Kiểm tra

- `crop-prototype.spec.ts`: `watermelon` kế thừa đúng `climbing_plant`, có `support` và `sling`.
- `vine-painter.spec.ts`: lá có 5 thuỳ ở giai đoạn mature, quả `melon` có sọc, địu không chồng lên cột. Chạy test headless như fruit-tree.md.
