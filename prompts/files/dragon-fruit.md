---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây thanh long (xương rồng leo, mẫu: `dragon_fruit_plant`)

Thanh long là **xương rồng leo**: không có lá thật, thân dẹt **3 cạnh** màu xanh mọng nước có gai nhỏ ở các nốt, leo lên **trụ cột to** rồi **rủ xuống** từ đỉnh như chiếc ô. Quả hình bầu dục màu hồng đỏ có các vảy xanh nhọn như ngọn lửa. Xem [climbing-plant.md](climbing-plant.md) cho phần chung; file này chỉ ghi phần khác. Với loài này, "lá" chính là các **đoạn thân dẹt** (`leaf.shape: "rib"`).

## 1. Mô hình dữ liệu

```json
"dragon_fruit_plant": {
  "prototype": "climbing_plant",
  "visual": {
    "support": { "kind": "post_ring", "height": 1.9, "width": 0.3, "material": "concrete", "color": "#9a9a92", "ring": { "radius": 0.75, "color": "#5a5a58" } },
    "trunk": { "color": "#4f9a4a", "width": 0.1 },
    "vine": { "coils": 0, "tendrils": 0, "thickness": 3 },
    "leaf": { "shape": "rib", "size": 0.55, "count": 9, "lobes": 3, "serrated": true, "veins": false, "color": "#4a9a52", "frontRatio": 0.15 },
    "flower": { "shape": "bloom", "color": "#fbf6e6", "size": 0.16 },
    "canopy": { "shape": "vines", "sizeByState": {
      "sapling": { "width": 0.5, "height": 0.7 }, "young": { "width": 1.4, "height": 1.4 },
      "mature": { "width": 2.2, "height": 1.9 }, "withered": { "width": 1.6, "height": 1.4 } } },
    "fruit": { "shape": "dragon", "scale": 1.3, "maxVisible": 4, "hang": "down", "stalk": 1 }
  }
}
```

## 2. Thông số tham chiếu

| Thuộc tính | Giá trị | Ghi chú |
|---|---|---|
| `support.kind` | `post_ring`, cao 1.9 tile | Cột **bê tông to** (rộng 0.3), đỉnh có **vòng đỡ** hình tròn (lốp hoặc vòng sắt) để thân rủ ra |
| `vine.coils` | 0 | Thân bám sát cột bằng rễ khí, không quấn |
| `leaf.shape` | `rib` | Đoạn thân dẹt 3 cạnh, mép gợn sóng, mỗi nốt gợn có chấm gai nâu 1 px |
| Dáng tán | Từ đỉnh cột toả ra và rủ xuống | Giống chiếc ô, đoạn rủ cong xuống như lá dừa |
| `flower` | trắng kem, lớn, nở về đêm | Dùng sprite hoa lớn hơn các loài khác |
| `fruit.shape` | `dragon` | Bầu dục, vỏ hồng đỏ, vảy xanh nhọn xếp so le hai bên |
| Màu quả | `unripe` xanh lá vảy xanh; `ripe` hồng đỏ vảy xanh đầu | Một vài vảy có đầu xanh lá đặc trưng |
| `fruit.maxVisible` | 4 | |
| `fruitSet` | min 1, max 4, perFruit 2 | Khởi điểm |

## 3. Hình dáng cần thể hiện (pixel-art)

- **Thân dẹt:** mỗi đoạn là dải 5 px, có 3 cạnh thể hiện bằng 3 dải tông sáng - giữa - tối chạy dọc; mép có răng sóng; chấm gai 1 px nâu ở mỗi nốt.
- **Quả `dragon`:** bầu dục 8 × 10 px, tông hồng 3 mức, 5 đến 6 vảy xanh nhọn 2 px xoè ra hai bên và đỉnh, viền tối 1 px.
- **Cột:** bê tông xám có vết nứt 1 px, vòng đỡ đỉnh vẽ rõ để người chơi hiểu vì sao thân rủ xuống.
- Cây héo: thân nhăn vàng nâu, xẹp, vảy xám; cột và vòng giữ nguyên.

## 4. Vị trí quả

- Quả mọc ở **mép ngoài** các đoạn thân rủ, `y` khoảng 0.2 đến 0.7; quả treo thẳng, `tilt` ±(0..10); xen kẽ trái - phải.
- Ví dụ: `{x: -0.7, y: 0.3, tilt: 5}`, `{x: 0.75, y: 0.35, tilt: -5}`, `{x: -0.45, y: 0.65, tilt: 8}`, `{x: 0.5, y: 0.7, tilt: -8}`.
- Quả không chồng lên cột to: giữ `|x|` ≥ 0.35.

## 5. `fruitSet`

```json
"fruitSet": { "min": 1, "max": 4, "perFruit": 2,
  "season": { "spring": 0, "summer": 1, "autumn": 1, "winter": -2 },
  "weather": { "sunny": 1, "cloudy": 0, "rainy": -1, "stormy": -1, "snowy": -3 } }
```

## 6. Kiểm tra

- `vine-painter.spec.ts`: sprite cột có vòng đỡ; thân `rib` có đúng 3 dải tông; không sinh lá thật.
- `crop-prototype.spec.ts`: `support.kind` là `post_ring`, `leaf.shape` là `rib`.
