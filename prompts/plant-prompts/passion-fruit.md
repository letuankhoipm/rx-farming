---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây chanh dây (dây leo giàn, mẫu: `passion_fruit_vine`)

Chanh dây là dây leo khoẻ, tua cuốn bám giàn, lá **3 thuỳ** bóng xanh thẫm, hoa **đặc trưng** có tràng phụ dạng sợi toả như tia, quả tròn bầu dục tím (hoặc vàng), vỏ nhăn khi chín. Xem [climbing-plant.md](climbing-plant.md) cho phần chung; file này chỉ ghi phần khác.

## 1. Mô hình dữ liệu

```json
"passion_fruit_vine": {
  "prototype": "climbing_plant",
  "visual": {
    "support": { "kind": "trellis", "height": 2.3, "width": 0.16, "material": "wood", "color": "#8e6b42", "crossbars": 3, "net": false },
    "trunk": { "color": "#5a8f33", "width": 0.09 },
    "vine": { "coils": 4, "coilDirection": "ccw", "tendrils": 7, "tendrilColor": "#7fae4a" },
    "leaf": { "shape": "palmate", "size": 0.4, "count": 15, "lobes": 3, "serrated": true, "veins": true, "color": "#2f7f3a", "frontRatio": 0.2 },
    "flower": { "shape": "corona", "color": "#b27ad9", "size": 0.14 },
    "canopy": { "sizeByState": {
      "sapling": { "width": 0.6, "height": 0.85 }, "young": { "width": 1.4, "height": 1.6 },
      "mature": { "width": 1.9, "height": 2.25 }, "withered": { "width": 1.3, "height": 1.5 } } },
    "fruit": { "shape": "passion", "scale": 1.0, "maxVisible": 6, "hang": "down", "stalk": 3 }
  }
}
```

## 2. Thông số tham chiếu

| Thuộc tính | Giá trị | Ghi chú |
|---|---|---|
| `support.kind` | `trellis`, cao 2.3 tile | Cột đứng + **3 dây ngang** căng giữa (không lưới), dây leo bò theo dây ngang |
| `leaf.shape` | `palmate`, 3 thuỳ | Ba thuỳ nhọn, thuỳ giữa dài nhất, mép răng cưa mịn, xanh thẫm, điểm sáng bóng 1 px |
| `flower.shape` | `corona` | Cánh trắng tím + vòng sợi tím sọc trắng ở giữa + nhị vàng; vẽ rõ vì là nét nhận diện |
| `fruit.shape` | `passion` | Tròn hơi bầu dục, ~6 px |
| Màu quả | `unripe` xanh; `ripe` tím thẫm (đỏ tía) hoặc vàng; chấm sáng nhỏ rải trên vỏ | Quả chín thêm vài nếp nhăn tối 1 px |
| `fruit.maxVisible` | 6 | |
| `fruitSet` | min 2, max 6, perFruit 3 | Khởi điểm |

## 3. Hình dáng cần thể hiện (pixel-art)

- **Lá:** 3 thuỳ rõ, khe giữa các thuỳ nông; viền tối 1 px; cỡ 9 đến 11 px.
- **Hoa:** hoa to hơn các loài khác (7 đến 9 px): vòng cánh trắng, vòng sợi tím tia xung quanh, tâm xanh nhạt với 3 đầu nhuỵ; chỉ hiện ở young và mature.
- **Quả:** hình tròn có điểm sáng trên-trái, cuống xanh nhỏ ở trên, đài lá nhỏ 3 cánh.

## 4. Vị trí quả

- Quả treo rải rác theo cả chiều cao tán (`y` khoảng -0.2 đến 0.85), cuống ngắn, `tilt` ±(0..8), xen kẽ trái - phải.
- Ví dụ: `{x: -0.4, y: -0.15}`, `{x: 0.45, y: 0.05}`, `{x: -0.5, y: 0.3}`, `{x: 0.35, y: 0.5}`, `{x: -0.3, y: 0.7}`, `{x: 0.5, y: 0.85}`.

## 5. `fruitSet`

```json
"fruitSet": { "min": 2, "max": 6, "perFruit": 3,
  "season": { "spring": 0, "summer": 1, "autumn": 1, "winter": -1 },
  "weather": { "sunny": 1, "cloudy": 0, "rainy": 0, "stormy": -1, "snowy": -2 } }
```

## 6. Kiểm tra

- `vine-painter.spec.ts`: lá có 3 thuỳ; hoa `corona` có vòng sợi; texture quả chín khác chưa chín.
- `crop-prototype.spec.ts`: `support.crossbars` = 3, `net` = false.
