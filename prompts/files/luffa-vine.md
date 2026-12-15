---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây mướp (dây leo giàn mái, mẫu: `luffa_vine`)

Mướp có dây khoẻ, tua cuốn chia nhánh, lá hình tim chia 5 góc cạnh xanh đậm, hoa **vàng** to, quả **dài hình trụ có 10 sống dọc** màu xanh sọc, buông thõng từ giàn. Xem [climbing-plant.md](climbing-plant.md) cho phần chung; file này chỉ ghi phần khác.

## 1. Mô hình dữ liệu

```json
"luffa_vine": {
  "prototype": "climbing_plant",
  "visual": {
    "support": { "kind": "arbor", "height": 2.3, "width": 0.2, "material": "bamboo", "color": "#b49652", "crossbars": 2 },
    "trunk": { "color": "#5c9136", "width": 0.1 },
    "vine": { "coils": 3, "coilDirection": "ccw", "tendrils": 6, "tendrilColor": "#7fae4a" },
    "leaf": { "shape": "palmate", "size": 0.48, "count": 14, "lobes": 5, "serrated": true, "veins": true, "color": "#3f8a36", "frontRatio": 0.25 },
    "flower": { "shape": "trumpet", "color": "#f6d23a", "size": 0.13 },
    "canopy": { "sizeByState": {
      "sapling": { "width": 0.6, "height": 0.85 }, "young": { "width": 1.6, "height": 1.5 },
      "mature": { "width": 2.5, "height": 2.15 }, "withered": { "width": 1.6, "height": 1.4 } } },
    "fruit": { "shape": "cylinder", "scale": 1.6, "maxVisible": 6, "hang": "down", "stalk": 2, "pattern": "ribbed" }
  }
}
```

## 2. Thông số tham chiếu

| Thuộc tính | Giá trị | Ghi chú |
|---|---|---|
| `support.kind` | `arbor`, cao 2.3 tile | Cột tre + xà ngang; mướp buông dài xuống |
| `leaf.shape` | `palmate`, 5 góc, răng cưa nhẹ | Gần giống lá bí nhưng nhỏ hơn, 5 góc nhọn rõ, xanh đậm |
| `flower` | kèn vàng 5 cánh | |
| `fruit.shape` | `cylinder` | Dài ≈ 5 lần rộng, hơi cong, đầu dưới hơi to |
| `fruit.pattern` | `ribbed` | **Các sống dọc** 1 px tối, xen sọc xanh nhạt; vỏ xanh |
| Màu quả | `unripe` xanh sáng sọc; `ripe` (để già) vàng nâu khô | `// TODO(spec):` mướp khô lấy xơ có thành vật phẩm riêng không |
| `fruit.maxVisible` | 6 | |
| `fruitSet` | min 2, max 6, perFruit 2 | Khởi điểm |

## 3. Hình dáng cần thể hiện (pixel-art)

- **Lá:** 5 góc nhọn, xoang cuống sâu vừa, gân toả như bàn tay, cỡ 10 đến 12 px.
- **Quả:** thân dài 14 đến 18 px, rộng 4 px, **3 sọc sống tối** chạy dọc, 3 tông xanh, đuôi quả có chấm nâu của đài hoa.
- **Giàn:** nhiều quả treo song song tạo nhịp điệu thẳng đứng; xà ngang có dây buộc.

## 4. Vị trí quả

- Quả treo dưới xà, `y` khoảng 0.4 đến 0.9, thẳng đứng, `tilt` ±(0..6), xen kẽ trái - phải, độ cao so le để không chồng nhau.
- Ví dụ: `{x: -0.3, y: 0.5, tilt: 2}`, `{x: 0.35, y: 0.62, tilt: -3}`, `{x: -0.7, y: 0.7, tilt: 4}`, `{x: 0.75, y: 0.78, tilt: -4}`, `{x: -1.0, y: 0.85, tilt: 5}`, `{x: 1.05, y: 0.9, tilt: -5}`.

## 5. `fruitSet`

```json
"fruitSet": { "min": 2, "max": 6, "perFruit": 2,
  "season": { "spring": 0, "summer": 1, "autumn": 0, "winter": -2 },
  "weather": { "sunny": 0, "cloudy": 0, "rainy": 1, "stormy": -1, "snowy": -2 } }
```

## 6. Kiểm tra

- `vine-painter.spec.ts`: quả `ribbed` có sống dọc; tỉ lệ dài/rộng ≥ 4; lá có 5 góc.
- `crop-prototype.spec.ts`: `maxVisible` ≥ `fruitSet.max`.
