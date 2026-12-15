---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây nho (dây leo thân gỗ, mẫu: `grape_vine`)

Nho là dây leo **thân gỗ** (nâu, vỏ bong sần), lá chia thuỳ bàn tay răng cưa, tua cuốn, quả thành **chùm** hình chóp gồm nhiều hạt tròn. Xem [climbing-plant.md](climbing-plant.md) cho phần chung. File này chỉ ghi phần khác.

## 1. Mô hình dữ liệu

- Chuỗi: `tree` → `fruit_tree` → `climbing_plant` → `grape_vine` → `grape_*` (nho tím, nho xanh là hai entry khác `fruitId` và `ripeness`).
```json
"grape_vine": {
  "prototype": "climbing_plant",
  "visual": {
    "support": { "kind": "arbor", "height": 2.3, "width": 0.22, "material": "wood", "color": "#7a5a3a", "crossbars": 1, "ties": 3 },
    "trunk": { "color": "#7b5a3c", "width": 0.14 },
    "vine": { "coils": 3, "coilDirection": "ccw", "tendrils": 6, "tendrilColor": "#6f9a3c", "thickness": 3 },
    "leaf": { "shape": "palmate", "size": 0.5, "count": 16, "lobes": 5, "serrated": true, "veins": true, "color": "#58a040", "frontRatio": 0.25 },
    "flower": { "shape": "cluster", "color": "#d9e08a", "size": 0.06 },
    "canopy": { "sizeByState": {
      "sapling": { "width": 0.7, "height": 0.9 }, "young": { "width": 1.8, "height": 1.6 },
      "mature": { "width": 2.6, "height": 2.1 }, "withered": { "width": 1.8, "height": 1.5 } } },
    "autumnColor": true,
    "fruit": { "shape": "cluster", "scale": 1.3, "maxVisible": 5, "hang": "down", "stalk": 4 }
  }
}
```

## 2. Thông số tham chiếu

| Thuộc tính | Giá trị | Ghi chú |
|---|---|---|
| `support.kind` | `arbor`, cao 2.3 tile | Cột đứng chính + xà ngang nhô ra phía trên; chùm nho treo dưới xà |
| `trunk` | nâu `#7b5a3c`, dày hơn dây thường (3 px) | Thân gỗ: vẽ vài vệt vỏ bong và mắt cành |
| `leaf.shape` | `palmate`, 5 thuỳ, `serrated` | Lá to như bàn tay, mép răng cưa so le pixel |
| Mùa thu | **đổi màu** vàng - đỏ cam | Khác `climbing_plant` mặc định (không đổi màu) |
| `fruit.shape` | `cluster` | Chùm hình chóp ngược: rộng ở trên, hẹp dần xuống dưới |
| Màu quả | `unripe` xanh; `ripe` tím thẫm (nho tím) hoặc xanh vàng (nho xanh) | Mỗi hạt có điểm sáng 1 px trên-trái |
| `fruit.maxVisible` | 5 | |
| `fruitSet` | min 2, max 5, perFruit 6 | Số chùm và số trái mỗi chùm (khởi điểm) |

## 3. Hình dáng cần thể hiện (pixel-art)

- **Lá:** 5 thuỳ, thuỳ giữa lớn; xoang cuống lá (chỗ lõm ở đáy lá) rõ; gân toả từ cuống như bàn tay. Cỡ 11 đến 13 px.
- **Chùm `cluster`:** 4 đến 5 hàng hạt tròn 3 px, hàng trên rộng 5 hạt, hàng dưới còn 1 hạt; hạt xếp so le, viền tối tách từng hạt; cuống xanh nhạt có nhánh nhỏ ở đỉnh.
- **Cột + giàn:** xà ngang có dây thép căng 1 px; dây leo vắt qua xà rồi buông xuống.

## 4. Vị trí quả

- Chùm treo **dưới xà**, `y` khoảng 0.45 đến 0.9, `x` xen kẽ trái - phải trong khoảng ±0.2 đến ±0.9 tuỳ vị trí dọc xà; `tilt` ±(0..8).
- Ví dụ: `{x: -0.3, y: 0.5, tilt: 4}`, `{x: 0.35, y: 0.55, tilt: -4}`, `{x: -0.8, y: 0.62, tilt: 6}`, `{x: 0.8, y: 0.66, tilt: -6}`, `{x: 0, y: 0.8, tilt: 0}`.

## 5. `fruitSet`

```json
"fruitSet": { "min": 2, "max": 5, "perFruit": 6,
  "season": { "spring": -1, "summer": 0, "autumn": 1, "winter": -2 },
  "weather": { "sunny": 1, "cloudy": 0, "rainy": -1, "stormy": -1, "snowy": -1 } }
```

## 6. Kiểm tra

- `crop-prototype.spec.ts`: `grape_vine` có `autumnColor`, `support.kind` là `arbor`.
- `vine-painter.spec.ts`: chùm có số hạt giảm dần xuống dưới; texture mùa thu đổi màu lá; xà ngang có trong sprite cột.
