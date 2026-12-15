---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây dưa lưới (dây leo giàn dây, mẫu: `cantaloupe_vine`)

Dưa lưới có dây mảnh, lá tròn hình tim chia thuỳ nông xanh vàng, hoa vàng nhỏ, quả tròn **phủ lớp lưới nổi** màu be trên nền xanh, nặng nên được **địu lưới** treo trên dây. Xem [climbing-plant.md](climbing-plant.md) cho phần chung; file này chỉ ghi phần khác.

## 1. Mô hình dữ liệu

```json
"cantaloupe_vine": {
  "prototype": "climbing_plant",
  "visual": {
    "support": { "kind": "trellis", "height": 2.1, "width": 0.15, "material": "metal", "color": "#8f9a9e", "crossbars": 2, "net": false },
    "trunk": { "color": "#6c9c3c", "width": 0.08 },
    "vine": { "coils": 3, "coilDirection": "ccw", "tendrils": 5, "tendrilColor": "#86b552" },
    "leaf": { "shape": "palmate", "size": 0.42, "count": 13, "lobes": 5, "serrated": false, "veins": true, "color": "#5aa044", "frontRatio": 0.2 },
    "flower": { "shape": "star", "color": "#f3d94e", "size": 0.09 },
    "canopy": { "sizeByState": {
      "sapling": { "width": 0.55, "height": 0.8 }, "young": { "width": 1.3, "height": 1.4 },
      "mature": { "width": 1.9, "height": 1.95 }, "withered": { "width": 1.3, "height": 1.3 } } },
    "fruit": { "shape": "melon", "scale": 1.0, "maxVisible": 4, "hang": "down", "sling": "net", "stalk": 3, "pattern": "netted" }
  }
}
```

## 2. Thông số tham chiếu

| Thuộc tính | Giá trị | Ghi chú |
|---|---|---|
| `support.kind` | `trellis`, cao 2.1 tile | Cột **kim loại** xám + dây thép căng ngang (khác dưa hấu dùng gỗ); dây buộc quả vào dây ngang |
| `leaf.shape` | `palmate`, 5 thuỳ nông, mép nguyên | Tròn hơn lá dưa hấu, thuỳ nông, xanh vàng |
| `fruit.shape` | `melon` (tròn, rộng ≈ cao) | Nhỏ hơn dưa hấu |
| `fruit.pattern` | `netted` | Lưới nổi: nền xanh/vàng + **các vạch be đan chéo** 1 px |
| Màu quả | `unripe` xanh nhạt, lưới thưa; `ripe` vàng be, lưới dày rõ | Mức lưới tăng theo `ripeness` |
| `fruit.maxVisible` | 4 | |
| `fruitSet` | min 1, max 4, perFruit 1 | Khởi điểm |

## 3. Hình dáng cần thể hiện (pixel-art)

- **Quả:** hình tròn 8 px; lưới vẽ bằng các điểm be 1 px đan chéo (kiểu ô thoi) lên nền; điểm sáng trên-trái; cuống nâu hình chữ T ngắn ở đỉnh. **Phân biệt với dưa hấu bằng lưới và màu be vàng.**
- **Địu:** lưới dây 1 px màu trắng ngà bao quả, nối lên dây thép; phải nhìn thấy rõ để quả không "lơ lửng".
- **Lá:** 5 thuỳ nông, gân sáng, cỡ 9 đến 11 px.

## 4. Vị trí quả

- Quả treo ở nửa dưới tán (`y` khoảng 0.2 đến 0.75) bên dưới các dây ngang, `tilt` ±(2..6).
- Ví dụ: `{x: -0.35, y: 0.25, tilt: 3}`, `{x: 0.4, y: 0.4, tilt: -4}`, `{x: -0.4, y: 0.58, tilt: 4}`, `{x: 0.3, y: 0.72, tilt: -3}`.

## 5. `fruitSet`

```json
"fruitSet": { "min": 1, "max": 4, "perFruit": 1,
  "season": { "spring": 0, "summer": 1, "autumn": 0, "winter": -2 },
  "weather": { "sunny": 1, "cloudy": 0, "rainy": -1, "stormy": -1, "snowy": -2 } }
```

## 6. Kiểm tra

- `vine-painter.spec.ts`: quả `netted` có mật độ điểm lưới tăng từ `unripe` sang `ripe`; địu có mặt; cột `metal`.
- `crop-prototype.spec.ts`: `fruit.pattern` là `netted`.
