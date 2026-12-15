---
paths:
  - "src/app/farming/data/crops.json"
  - "src/app/farming/data/crop-prototypes.json"
  - "src/app/render/**"
---

# Quy tắc tạo cây đậu đũa (dây leo quấn cột, mẫu: `yardlong_bean_vine`)

`// TODO(spec):` yêu cầu ghi "đầu đũa"; file này hiểu là **đậu đũa** (đậu cô ve dài, *yardlong bean*). Nếu khác, báo lại để chỉnh.

Đậu đũa là dây leo quấn cột, lá kép 3 lá chét hình thoi xanh sáng, hoa trắng tím nhạt, quả là **đậu rất dài, mảnh như chiếc đũa**, treo thành cặp từ các nách lá, rủ thẳng xuống. Xem [climbing-plant.md](climbing-plant.md) cho phần chung; file này chỉ ghi phần khác (khác đậu rồng ở quả dài mảnh, không cánh).

## 1. Mô hình dữ liệu

```json
"yardlong_bean_vine": {
  "prototype": "climbing_plant",
  "visual": {
    "support": { "kind": "tripod", "height": 2.5, "width": 0.14, "material": "bamboo", "color": "#bb9b50", "ties": 2 },
    "trunk": { "color": "#5f9a3a", "width": 0.07 },
    "vine": { "coils": 6, "coilDirection": "ccw", "tendrils": 0, "thickness": 2 },
    "leaf": { "shape": "trifoliate", "size": 0.38, "count": 16, "lobes": 3, "serrated": false, "veins": true, "color": "#58a840", "frontRatio": 0.2 },
    "flower": { "shape": "pea", "color": "#e4d6f2", "size": 0.08 },
    "canopy": { "sizeByState": {
      "sapling": { "width": 0.5, "height": 0.9 }, "young": { "width": 1.0, "height": 1.7 },
      "mature": { "width": 1.4, "height": 2.4 }, "withered": { "width": 1.0, "height": 1.6 } } },
    "fruit": { "shape": "pod", "scale": 1.6, "maxVisible": 8, "hang": "down", "stalk": 2, "winged": false, "length": 3.2 }
  }
}
```

## 2. Thông số tham chiếu

| Thuộc tính | Giá trị | Ghi chú |
|---|---|---|
| `support.kind` | `tripod`, cao 2.5 tile | Cao hơn đậu rồng một chút vì quả dài |
| `vine.coils` | 6, ngược chiều kim đồng hồ | Không tua cuốn |
| `leaf.shape` | `trifoliate` | Lá chét hình thoi nhọn, **nhỏ và mảnh hơn đậu rồng**, mép nguyên |
| `flower` | hoa đậu trắng tím nhạt | Nhỏ |
| `fruit.shape` | `pod`, `winged: false`, `length: 3.2` | Quả dài ≈ 10 lần rộng, **mảnh đều**, hơi lượn, đầu nhọn; `length` là hệ số kéo dài so với `pod` thường |
| Màu quả | `unripe` xanh nhạt; `ripe` xanh đậm, thân hơi phồng chỗ hạt | Điểm sáng 1 px chạy dọc bên trái |
| `fruit.maxVisible` | 8 | Mọc thành **cặp** hai quả chung một cuống |
| `fruitSet` | min 3, max 8, perFruit 2 | Khởi điểm |

## 3. Hình dáng cần thể hiện (pixel-art)

- **Quả:** dải 16 đến 22 px dài, rộng 2 px, 3 tông xanh, viền tối 1 px, đầu cuối có đuôi nhọn nhỏ; có vài chỗ phồng 1 px nhẹ theo hạt. Hai quả trong cặp hơi toả ra hình chữ V ngược tại cuống.
- **Lá:** 3 lá chét nhỏ hình thoi, lá giữa lớn hơn; cỡ 8 đến 10 px; xanh sáng hơn đậu rồng.
- **Cọc:** cao và mảnh, dây quấn dày; đỉnh tripod có dây buộc.

## 4. Vị trí quả

- Cặp quả treo thẳng, `tilt` ±(2..8): **quả trái `tilt` dương, quả phải `tilt` âm** của cùng cặp để hơi toả ra. Chiều cao khác nhau để quả dài không đè lên nhau.
- Ví dụ (4 cặp, ghi theo thứ tự trên xuống): `{x: -0.3, y: 0.15, tilt: 5}`, `{x: -0.18, y: 0.2, tilt: -3}`, `{x: 0.28, y: 0.32, tilt: 4}`, `{x: 0.4, y: 0.36, tilt: -5}`, `{x: -0.32, y: 0.55, tilt: 6}`, `{x: -0.2, y: 0.6, tilt: -2}`, `{x: 0.3, y: 0.75, tilt: 3}`, `{x: 0.42, y: 0.8, tilt: -6}`.

## 5. `fruitSet`

```json
"fruitSet": { "min": 3, "max": 8, "perFruit": 2,
  "season": { "spring": 0, "summer": 1, "autumn": 0, "winter": -2 },
  "weather": { "sunny": 1, "cloudy": 0, "rainy": 0, "stormy": -1, "snowy": -2 } }
```

## 6. Kiểm tra

- `vine-painter.spec.ts`: quả `pod` với `length: 3.2` dài hơn quả `pod` thường ≥ 2.5 lần; không có cánh; quả không chồng lên cột.
- `crop-prototype.spec.ts`: `maxVisible` = 8 ≥ `fruitSet.max`, số slot ≥ `maxVisible`.
