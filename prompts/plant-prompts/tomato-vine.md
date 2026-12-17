---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây cà chua (dây leo buộc cọc, mẫu: `tomato_plant`)

Cà chua leo bằng cách **buộc vào cọc**, không có tua cuốn. Lá kép lông chim răng cưa, hoa vàng hình sao, quả tròn mọc thành **chùm** 3 đến 5 trái. Xem [climbing-plant.md](climbing-plant.md) cho phần chung; file này chỉ ghi phần khác.

## 1. Mô hình dữ liệu

- `// TODO(spec):` `tomato_plant` đã có trong `crop-prototypes.json`. Đổi prototype cha thành `climbing_plant`, giữ nguyên id cây và `visual.keyPrefix` hiện có để không hỏng save; chỉ thêm các khối dưới đây.
```json
"tomato_plant": {
  "prototype": "climbing_plant",
  "visual": {
    "support": { "kind": "pole", "height": 1.7, "width": 0.14, "material": "bamboo", "color": "#b08d4f", "ties": 4 },
    "trunk": { "color": "#6a9a3a", "width": 0.09 },
    "vine": { "coils": 0, "tendrils": 0, "thickness": 2 },
    "leaf": { "shape": "pinnate", "size": 0.4, "count": 12, "lobes": 5, "serrated": true, "veins": true, "color": "#4a8f3a", "frontRatio": 0.2 },
    "flower": { "shape": "star", "color": "#f4d03a", "size": 0.08 },
    "canopy": { "sizeByState": {
      "sapling": { "width": 0.5, "height": 0.7 }, "young": { "width": 1.0, "height": 1.2 },
      "mature": { "width": 1.4, "height": 1.7 }, "withered": { "width": 1.0, "height": 1.2 } } },
    "fruit": { "shape": "round", "scale": 0.8, "maxVisible": 6, "hang": "down", "stalk": 2 }
  }
}
```

## 2. Thông số tham chiếu

| Thuộc tính | Giá trị | Ghi chú |
|---|---|---|
| `support.kind` | `pole`, cao 1.7 tile | Cọc tre đơn; **vòng buộc dây** (`ties`) màu rơm cách đều 4 chỗ, thân cây được buộc vào đó |
| `vine.coils` | 0 | Thân không quấn, chỉ dựa sát cọc và thẳng đứng, hơi lượn |
| `leaf.shape` | `pinnate` | Lá kép: một gân chính, 3 đến 5 cặp lá chét răng cưa, lá chét cuối lớn nhất |
| `flower` | sao 5 cánh vàng | |
| `fruit.shape` | `round` | Tròn, đáy hơi dẹt, đài quả xanh hình sao ở đỉnh |
| Màu quả | `unripe` xanh; `half` cam; `ripe` đỏ | Dùng 3 mức `ripeness` nếu hệ thống hỗ trợ, nếu không thì 2 |
| `fruit.maxVisible` | 6 | Quả mọc thành chùm 2 đến 3 trái cùng một cuống |
| `fruitSet` | min 2, max 6, perFruit 3 | Khởi điểm |

## 3. Hình dáng cần thể hiện (pixel-art)

- **Lá:** nhìn ra ngay lá kép: gân dài, lá chét hình trứng nhọn, mép răng cưa 1 px so le; lá nhỏ hơn dần về ngọn. Cỡ lá 9 đến 11 px.
- **Quả:** hình tròn 6 đến 8 px, tông đỏ 4 mức, điểm sáng trắng 1 px trên-trái, đài xanh 3 cánh trên đỉnh.
- **Buộc dây:** mỗi `tie` là vòng 1 px quanh cột và thân, nối bằng 1 px dây.

## 4. Vị trí quả

- Quả mọc thành cụm quanh vùng giữa - dưới tán (`y` khoảng 0.1 đến 0.75), cụm 2 đến 3 quả sát nhau, xen kẽ trái - phải của cột.
- Ví dụ: `{x: -0.3, y: 0.15}`, `{x: -0.4, y: 0.32}`, `{x: 0.32, y: 0.3}`, `{x: 0.42, y: 0.47}`, `{x: -0.3, y: 0.62}`, `{x: 0.34, y: 0.72}`. `tilt` bỏ qua (dáng `round`).

## 5. `fruitSet`

```json
"fruitSet": { "min": 2, "max": 6, "perFruit": 3,
  "season": { "spring": 0, "summer": 1, "autumn": 0, "winter": -2 },
  "weather": { "sunny": 1, "cloudy": 0, "rainy": -1, "stormy": -1, "snowy": -2 } }
```
- `// TODO(spec):` cà chua có mọc lại sau thu hoạch không (`daysToRegrow`)? Mặc định có.

## 6. Kiểm tra

- `crop-prototype.spec.ts`: save cũ của `tomato_plant` vẫn tải được; `support.kind` là `pole`.
- `vine-painter.spec.ts`: lá kép có ≥ 3 lá chét; `ties` đúng số; `coils: 0` thì dây không quấn.
