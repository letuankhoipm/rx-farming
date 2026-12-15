---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây bí (dây leo giàn lưới, mẫu: bí đỏ `pumpkin_vine`)

`// TODO(spec):` "Bí" có nhiều loại. File này lấy **bí đỏ** làm mẫu; bí đao, bí ngòi làm entry riêng cùng prototype `squash_plant` (xem mục 1).

Bí đỏ có dây thô có gai lông, tua cuốn khoẻ, lá **rất to**, nhám, hình tim chia thuỳ nông, hoa **vàng hình kèn lớn**, quả tròn dẹt có múi, màu cam. Quả nặng nên có địu. Xem [climbing-plant.md](climbing-plant.md) cho phần chung; file này chỉ ghi phần khác.

## 1. Mô hình dữ liệu

- Chuỗi: `tree` → `fruit_tree` → `climbing_plant` → `squash_plant` → `pumpkin` (bí đỏ), `winter_melon` (bí đao), ... Entry sau chỉ ghi phần khác (dáng quả, màu).
```json
"squash_plant": {
  "prototype": "climbing_plant",
  "visual": {
    "support": { "kind": "trellis", "height": 2.0, "width": 0.2, "material": "wood", "color": "#8a6842", "crossbars": 2, "net": true },
    "trunk": { "color": "#5f8f33", "width": 0.11 },
    "vine": { "coils": 3, "coilDirection": "ccw", "tendrils": 5, "tendrilColor": "#7fae4a", "thickness": 3 },
    "leaf": { "shape": "heart", "size": 0.6, "count": 11, "lobes": 5, "serrated": true, "veins": true, "color": "#4a8a34", "frontRatio": 0.25 },
    "flower": { "shape": "trumpet", "color": "#f5b82e", "size": 0.14 },
    "canopy": { "sizeByState": {
      "sapling": { "width": 0.6, "height": 0.8 }, "young": { "width": 1.5, "height": 1.4 },
      "mature": { "width": 2.2, "height": 1.95 }, "withered": { "width": 1.5, "height": 1.3 } } },
    "fruit": { "shape": "melon", "scale": 1.5, "maxVisible": 3, "hang": "down", "sling": "cloth", "stalk": 3, "pattern": "ribs" }
  }
}
```

## 2. Thông số tham chiếu

| Thuộc tính | Giá trị | Ghi chú |
|---|---|---|
| `support.kind` | `trellis`, cao 2.0 tile | Cột gỗ to hơn dưa leo; xà ngang chắc chịu quả nặng |
| `leaf.shape` | `heart`, 5 thuỳ nông, răng cưa | Lá lớn nhất trong nhóm (13 đến 15 px), nhám, gân nổi |
| `flower` | kèn vàng cam, lớn | |
| `fruit.shape` | `melon` (rộng hơn cao ~1.3 lần) | Dẹt hơn dưa hấu |
| `fruit.pattern` | `ribs` | Các múi dọc từ cuống xuống đáy, rãnh tối 1 px |
| Màu quả | `unripe` xanh; `ripe` cam đậm (bí đỏ) | Cuống nâu cứng **5 cạnh**, thô, ở đỉnh |
| `fruit.sling` | `cloth` | Địu vải màu be buộc vào xà |
| `fruitSet` | min 1, max 3, perFruit 2 | Khởi điểm |

## 3. Hình dáng cần thể hiện (pixel-art)

- **Lá:** rất to, tim rộng, 5 thuỳ nông, gân nổi 3 đến 5 đường, tông xanh rừng; vài điểm lông (1 px sáng) ở mép.
- **Quả:** múi dọc 3 tông cam, viền tối, điểm sáng trên-trái, cuống nâu 5 cạnh; túi vải đỡ phía dưới.
- Bí đao (entry riêng): `shape` `cylinder` ngắn, xanh có phấn trắng.

## 4. Vị trí quả

- Quả treo ở nửa dưới tán (`y` khoảng 0.2 đến 0.75), `tilt` ±(3..8), xen kẽ trái - phải.
- Ví dụ: `{x: -0.4, y: 0.3, tilt: 5}`, `{x: 0.45, y: 0.5, tilt: -6}`, `{x: -0.35, y: 0.72, tilt: 4}`.

## 5. `fruitSet`

```json
"fruitSet": { "min": 1, "max": 3, "perFruit": 2,
  "season": { "spring": 0, "summer": 0, "autumn": 1, "winter": -2 },
  "weather": { "sunny": 1, "cloudy": 0, "rainy": 0, "stormy": -1, "snowy": -2 } }
```

## 6. Kiểm tra

- `crop-prototype.spec.ts`: `pumpkin` và `winter_melon` kế thừa `squash_plant`; entry sau chỉ ghi phần khác.
- `vine-painter.spec.ts`: quả `ribs` có ≥ 5 múi; lá bí to hơn lá dưa leo ≥ 20% ở cùng giai đoạn.
