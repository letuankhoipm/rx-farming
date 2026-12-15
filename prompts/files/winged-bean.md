---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây đậu rồng (dây leo quấn cột, mẫu: `winged_bean_vine`)

Đậu rồng là dây leo **quấn xoắn quanh cột**, lá **kép 3 lá chét** hình trứng, hoa xanh tím nhạt, quả là **đậu dài có 4 cánh xếp nếp** dọc theo mép (nhìn như đuôi rồng), treo thành chùm. Xem [climbing-plant.md](climbing-plant.md) cho phần chung; file này chỉ ghi phần khác.

## 1. Mô hình dữ liệu

```json
"winged_bean_vine": {
  "prototype": "climbing_plant",
  "visual": {
    "support": { "kind": "tripod", "height": 2.4, "width": 0.14, "material": "bamboo", "color": "#b8984f", "ties": 2 },
    "trunk": { "color": "#5a9436", "width": 0.07 },
    "vine": { "coils": 6, "coilDirection": "ccw", "tendrils": 0, "thickness": 2 },
    "leaf": { "shape": "trifoliate", "size": 0.4, "count": 16, "lobes": 3, "serrated": false, "veins": true, "color": "#4a9a3a", "frontRatio": 0.2 },
    "flower": { "shape": "pea", "color": "#a8c4ec", "size": 0.09 },
    "canopy": { "sizeByState": {
      "sapling": { "width": 0.5, "height": 0.9 }, "young": { "width": 1.1, "height": 1.6 },
      "mature": { "width": 1.5, "height": 2.3 }, "withered": { "width": 1.1, "height": 1.5 } } },
    "fruit": { "shape": "pod", "scale": 1.1, "maxVisible": 8, "hang": "down", "stalk": 2, "winged": true }
  }
}
```

## 2. Thông số tham chiếu

| Thuộc tính | Giá trị | Ghi chú |
|---|---|---|
| `support.kind` | `tripod`, cao 2.4 tile | 3 cọc tre chụm đầu; **cọc giữa thẳng đứng là cọc chính** để dây quấn, hai cọc phụ nghiêng làm chân |
| `vine.coils` | 6 | Quấn **dày** hơn các loài khác, thân mảnh 2 px, quấn ngược chiều kim đồng hồ |
| `vine.tendrils` | 0 | Đậu không có tua cuốn |
| `leaf.shape` | `trifoliate` | 3 lá chét hình trứng nhọn đầu, lá giữa lớn hơn, chung một cuống chữ Y |
| `flower` | hoa đậu xanh tím nhạt | Hình bướm: một cánh lớn trên, hai cánh nhỏ dưới |
| `fruit.shape` | `pod` + `winged: true` | Đậu dẹt dài ~4 lần rộng; **mép có 4 cánh gợn sóng** 1 px sáng xếp so le |
| Màu quả | `unripe` xanh non, `ripe` xanh vàng đậm, cánh hơi nâu | |
| `fruit.maxVisible` | 8 | |
| `fruitSet` | min 3, max 8, perFruit 2 | Khởi điểm |

## 3. Hình dáng cần thể hiện (pixel-art)

- **Lá kép:** 3 lá chét cùng gắn ở một điểm, lá giữa ở trên, hai lá bên ở hai bên và hơi xuống; cỡ cả lá 9 đến 11 px; gân giữa sáng.
- **Quả `pod`:** dải dài 12 đến 14 px, rộng 3 px; mép trên và dưới có **răng sóng** (cánh) 1 px tạo hình khía; đầu quả nhọn có mỏ nhỏ.
- **Dây quấn:** xoắn ốc dày, đoạn ra sau cột vẽ tối hơn và bị cột che; ở đỉnh tripod dây xoè nhẹ ra như tán.

## 4. Vị trí quả

- Quả mọc thành **chùm 2 đến 3 trái** treo sát nhau từ các nách lá, `y` khoảng 0.0 đến 0.85, `tilt` ±(2..10), xen kẽ trái - phải của cọc chính.
- Ví dụ: `{x: -0.28, y: 0.1, tilt: 4}`, `{x: 0.3, y: 0.2, tilt: -5}`, `{x: -0.34, y: 0.38, tilt: 6}`, `{x: 0.28, y: 0.45, tilt: -3}`, `{x: -0.3, y: 0.62, tilt: 5}`, `{x: 0.34, y: 0.7, tilt: -7}`, `{x: -0.26, y: 0.82, tilt: 2}`, `{x: 0.3, y: 0.88, tilt: -4}`.

## 5. `fruitSet`

```json
"fruitSet": { "min": 3, "max": 8, "perFruit": 2,
  "season": { "spring": 0, "summer": 1, "autumn": 1, "winter": -2 },
  "weather": { "sunny": 0, "cloudy": 0, "rainy": 1, "stormy": -1, "snowy": -2 } }
```

## 6. Kiểm tra

- `vine-painter.spec.ts`: `coils` đúng 6; lá `trifoliate` có 3 lá chét; quả `winged` có răng sóng ở mép (số pixel mép khác quả `pod` thường).
- `crop-prototype.spec.ts`: `support.kind` là `tripod`.
