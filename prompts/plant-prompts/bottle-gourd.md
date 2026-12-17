---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây bầu (dây leo giàn mái, mẫu: `bottle_gourd_vine`)

Bầu có dây mềm có lông, lá to mềm hình tim hơi tròn xanh nhạt, hoa **trắng**, quả **thắt eo như bình hồ lô** (hoặc dài thẳng) màu xanh nhạt có lớp phấn mờ, treo thõng từ giàn. Xem [climbing-plant.md](climbing-plant.md) cho phần chung; file này chỉ ghi phần khác.

## 1. Mô hình dữ liệu

```json
"bottle_gourd_vine": {
  "prototype": "climbing_plant",
  "visual": {
    "support": { "kind": "arbor", "height": 2.2, "width": 0.2, "material": "bamboo", "color": "#b79a55", "crossbars": 2 },
    "trunk": { "color": "#78a845", "width": 0.09 },
    "vine": { "coils": 3, "coilDirection": "ccw", "tendrils": 5, "tendrilColor": "#8cb85a" },
    "leaf": { "shape": "heart", "size": 0.55, "count": 12, "lobes": 1, "serrated": false, "veins": true, "color": "#6aa84a", "frontRatio": 0.25 },
    "flower": { "shape": "trumpet", "color": "#fafaf0", "size": 0.1 },
    "canopy": { "sizeByState": {
      "sapling": { "width": 0.6, "height": 0.8 }, "young": { "width": 1.6, "height": 1.4 },
      "mature": { "width": 2.4, "height": 2.0 }, "withered": { "width": 1.6, "height": 1.3 } } },
    "fruit": { "shape": "gourd", "scale": 1.5, "maxVisible": 4, "hang": "down", "stalk": 3 }
  }
}
```

## 2. Thông số tham chiếu

| Thuộc tính | Giá trị | Ghi chú |
|---|---|---|
| `support.kind` | `arbor`, cao 2.2 tile | Cột tre đứng + xà tre ngang phía trên; **quả treo thõng xuống từ xà** |
| `leaf.shape` | `heart`, mép nguyên | Lá to, mềm, tròn đầu hơn lá dưa leo, xanh nhạt; không răng cưa |
| `flower` | kèn trắng, 5 cánh | |
| `fruit.shape` | `gourd` | Hình hồ lô: thân dưới phình to, **eo thắt** ở giữa, đầu trên nhỏ có cuống |
| Màu quả | `unripe` xanh nhạt có phấn trắng; `ripe` vàng ngà (để già) | |
| `fruit.maxVisible` | 4 | Quả dài ~3 lần cỡ quả nhỏ nên ít quả |
| `fruitSet` | min 1, max 4, perFruit 2 | Khởi điểm |

## 3. Hình dáng cần thể hiện (pixel-art)

- **Lá:** to (12 đến 14 px), gần tròn có hõm ở cuống, 5 gân toả, mép lượn mịn, tông xanh nhạt hơn mọi loài khác.
- **Quả `gourd`:** 2 khối tròn (dưới to, trên nhỏ) nối bằng eo hẹp 60%; 3 tông xanh nhạt, mảng phấn trắng 1 px ở bên sáng; cuống nâu xanh ngắn.
- **Giàn mái:** xà ngang nhô ra, dây leo vắt qua xà, lá rủ xuống tạo mái che.

## 4. Vị trí quả

- Quả treo **dưới xà**, `y` khoảng 0.45 đến 0.95, thẳng đứng, `tilt` ±(0..8), xen kẽ trái - phải.
- Ví dụ: `{x: -0.35, y: 0.55, tilt: 3}`, `{x: 0.4, y: 0.65, tilt: -4}`, `{x: -0.8, y: 0.8, tilt: 6}`, `{x: 0.85, y: 0.9, tilt: -6}`.

## 5. `fruitSet`

```json
"fruitSet": { "min": 1, "max": 4, "perFruit": 2,
  "season": { "spring": 0, "summer": 1, "autumn": 0, "winter": -2 },
  "weather": { "sunny": 0, "cloudy": 0, "rainy": 1, "stormy": -1, "snowy": -2 } }
```

## 6. Kiểm tra

- `vine-painter.spec.ts`: quả `gourd` có eo hẹp hơn hai khối ≥ 25%; lá không răng cưa; sprite cột có xà ngang.
- `crop-prototype.spec.ts`: `support.kind` là `arbor`.
