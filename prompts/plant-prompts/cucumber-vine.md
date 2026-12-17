---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây dưa leo (dây leo giàn lưới, mẫu: `cucumber_vine`)

Dưa leo có dây mảnh, tua cuốn bám lưới, lá nhám hình tim góc cạnh (3 đến 5 thuỳ nông), hoa vàng, quả **dài hình trụ** treo xuống, vỏ xanh có nốt gai nhỏ. Xem [climbing-plant.md](climbing-plant.md) cho phần chung; file này chỉ ghi phần khác.

## 1. Mô hình dữ liệu

```json
"cucumber_vine": {
  "prototype": "climbing_plant",
  "visual": {
    "support": { "kind": "trellis", "height": 2.0, "width": 0.14, "material": "bamboo", "color": "#b59350", "crossbars": 2, "net": true },
    "trunk": { "color": "#5f9a35" },
    "vine": { "coils": 3, "coilDirection": "ccw", "tendrils": 6, "tendrilColor": "#7fae4a" },
    "leaf": { "shape": "heart", "size": 0.38, "count": 14, "lobes": 3, "serrated": true, "veins": true, "color": "#3f8f3a", "frontRatio": 0.2 },
    "flower": { "shape": "trumpet", "color": "#f4d03a", "size": 0.09 },
    "canopy": { "sizeByState": {
      "sapling": { "width": 0.55, "height": 0.8 }, "young": { "width": 1.2, "height": 1.4 },
      "mature": { "width": 1.8, "height": 1.95 }, "withered": { "width": 1.2, "height": 1.3 } } },
    "fruit": { "shape": "cylinder", "scale": 1.2, "maxVisible": 6, "hang": "down", "stalk": 2, "pattern": "bumps" }
  }
}
```

## 2. Thông số tham chiếu

| Thuộc tính | Giá trị | Ghi chú |
|---|---|---|
| `support.kind` | `trellis`, cao 2.0 tile | Lưới ô vuông căng giữa hai cột tre; tua cuốn quấn vào lưới |
| `leaf.shape` | `heart`, 3 thuỳ nông, răng cưa | Góc cạnh hơn lá bầu, đầu nhọn |
| `fruit.shape` | `cylinder` | Dài ≈ 3.5 lần rộng, hơi cong, hai đầu tròn |
| `fruit.pattern` | `bumps` | Các nốt gai 1 px sáng rải đều, một sọc nhạt dọc thân |
| Màu quả | `unripe` xanh sáng; `ripe` xanh thẫm, đầu cuống vàng nhạt | |
| `fruit.maxVisible` | 6 | |
| `fruitSet` | min 2, max 6, perFruit 2 | Khởi điểm |

## 3. Hình dáng cần thể hiện (pixel-art)

- **Lá:** hình tim có 3 góc nhọn (một giữa, hai bên), gân toả từ cuống, mép răng cưa; cỡ 9 đến 11 px.
- **Quả `cylinder`:** thân dài 12 đến 16 px, rộng 4 px, 3 tông xanh, điểm sáng trên-trái chạy dọc, nốt gai 1 px, đầu hoa khô nâu ở đáy.
- **Lưới:** ô lưới 1 px thưa; tua cuốn lò xo bám vào các nút lưới.

## 4. Vị trí quả

- Quả treo thẳng xuống trong nửa dưới tán (`y` khoảng 0.25 đến 0.8), `tilt` ±(3..10), xen kẽ trái - phải.
- Ví dụ: `{x: -0.35, y: 0.3, tilt: 4}`, `{x: 0.4, y: 0.4, tilt: -6}`, `{x: -0.5, y: 0.6, tilt: 8}`, `{x: 0.25, y: 0.65, tilt: -3}`, `{x: -0.2, y: 0.8, tilt: 5}`, `{x: 0.55, y: 0.78, tilt: -9}`.

## 5. `fruitSet`

```json
"fruitSet": { "min": 2, "max": 6, "perFruit": 2,
  "season": { "spring": 1, "summer": 1, "autumn": 0, "winter": -2 },
  "weather": { "sunny": 0, "cloudy": 0, "rainy": 0, "stormy": -1, "snowy": -2 } }
```

## 6. Kiểm tra

- `vine-painter.spec.ts`: quả `cylinder` có tỉ lệ dài/rộng ≥ 3; lá có 3 thuỳ; quả nghiêng có texture `_t<tilt>`.
- `crop-prototype.spec.ts`: `maxVisible` ≥ `fruitSet.max`.
