# Nhà của người chơi (domus La Mã, thế kỷ 1 SCN): cấu trúc, sprite sheet và cách thêm công trình

## 1. Cấu trúc thư mục

```
src/app/game-core/structures/          alias @game-core/structures
  interfaces/structure.types.ts Footprint, StructureTile (occupied | step | forecourt), StructureEvents, HouseSave
  house.config.ts         HOUSE_CONFIG (mọi con số, era 'roman-1ad'), HOUSE_SKINS (domus, domus_pompeian)
  pixel-scene.ts          Scene: mini painter 2.5D dùng chung (quad, box, plane cho mái dốc, line, dot)
  house.model.ts          HouseEntity, tile của footprint và sân lát (forecourt), houseDepth, isHiddenByHouse (che khuất)
  house.service.ts        HouseService: validate vị trí, đánh dấu tile, va chạm, cửa, dời nhà (demo), save
  house-painter.ts        Vẽ sprite pixel-art bằng code (không cần file ảnh); xuất PixelCanvas
  house.renderer.ts       HouseRenderer (Pixi): lớp, y-sort, mái mờ, ánh sáng đêm, dây nho theo mùa, khói ống bếp, culling
  *.spec.ts               Test
```

Phần còn lại nằm ở chỗ cũ của game: `farm.house` (`createDemoFarm`), `FarmRenderer` (lớp `structures` đã y-sort), `GardenComponent`
(phím Tương tác, hộp thoại cửa, đặt nhà ở demo), `DevToolbarComponent` (mục House), `HouseDoorDialogComponent`.

## 2. Đổi vị trí, kích thước, giao diện: chỉ sửa `HOUSE_CONFIG`

| Muốn | Sửa |
|---|---|
| Dời nhà | `origin` (tile góc trên-trái). Sai vị trí thì console báo lỗi và dùng `safeOrigin`, hết chỗ thì tìm ô trống gần nhất |
| Đổi kích thước | `footprint: { cols, rows }`. Sprite tự vẽ lại theo kích thước mới, cửa ở `doorTile` |
| Vị trí cửa | `doorTile` (**tương đối** so với `origin`, nên nhà dời nguyên khối) |
| Sân lát (forecourt) | `forecourtTiles: { depth, margin }`: không canh tác được |
| Thời đại | `era: 'roman-1ad'` (quyết định kiến trúc painter vẽ) |
| Chiều cao | `groundHeight` (tầng trệt), `upperHeight` (tầng trên), đơn vị texel |
| Skin | `skinId` trỏ tới `HOUSE_SKINS`; thêm skin = thêm một mục màu. Hiện có `domus` (cam/ochre như ảnh tham chiếu) và `domus_pompeian` (tầng trên đỏ Pompeii). Nâng cấp sau này: nhà đá đơn giản → domus có peristyle → villa là các skin/painter tiếp theo |
| Hiệu ứng | `effects.nightGlow`, `effects.kitchenSmoke`, `smokeBySeason`, `seasonalVine`, `roofFadeAlpha` |
| Đồ trang trí | `decor.amphorae / pots / bench / brazier / lararium / vine / lowWall / mosaic / pavedForecourt` |

Luật chọn vị trí (`HouseService.validate`): footprint **và sân lát** phải nằm trong bản đồ và **không chồng lên vùng chơi** 24 x 16
(cả khối đã mở lẫn khối chưa mở). Mặc định `origin = (14, 17)`: bên trái khối đất mở sẵn, cách một ô cỏ.

## 3. Quy ước tọa độ

Hệ iso 2:1 của game: `sx = x - y`, `sy = (x + y) / 2 - z` (đơn vị texel, 1 texel = `texelPx` px logic, mặc định 1, nên 1 tile = 64 texel).
Mặt trước (bậc thềm, cửa đôi) là mặt **y lớn** (bên trái màn hình), mặt hông (khám thờ lararium, dây nho) là mặt **x lớn** (bên phải).
Ánh sáng từ trên trái: mặt phải tối hơn 20%.

## 4. Thay bằng sprite sheet thật (không sửa logic)

`TextureProvider` ưu tiên atlas hơn texture tự vẽ. Chỉ cần đặt vào atlas (`src/assets/atlas/*.json`, khai báo trong `src/assets/manifest.json`)
các frame có **đúng tên** sau, `<spriteSheet>` = `HOUSE_CONFIG.spriteSheet` (`structure_house`), `<skin>` = `skinId`:

| Frame | Nội dung | Kích thước |
|---|---|---|
| `structure_house_<skin>_base` | Lớp 1: tường đá tufa + vữa kem, băng đỏ Pompeii, diềm gỗ có răng cưa, bệ travertine, bậc thềm, cửa gỗ sồi đinh đồng, cột áp tường, cửa sổ nhỏ, khám lararium, amphora, chậu ô liu/nguyệt quế, ghế đá, lò than đồng, đèn dầu, thảm mosaic | **cùng kích thước cho base/roof/glow/vine** |
| `structure_house_<skin>_roof` | Lớp 2: mái ngói tegulae + imbrices tầng trệt, tầng trên cam, mái tầng trên là mái ngói hai dốc truyền thống (nóc, đầu hồi vữa cam, mái đua), antefix, ống thông hơi bếp (mờ dần khi người chơi đứng sau/dưới mái) | như `base` |
| `structure_house_<skin>_glow` | Lớp 4: ánh sáng đêm: ô cửa, đèn dầu, lò than, cửa sổ. Alpha = mức đêm × alpha mái | như `base` |
| `structure_house_<skin>_vine_spring` / `_summer` / `_autumn` / `_winter` | Dây nho trên tường hông: thưa / xanh rậm / vàng cam có chùm nho / chỉ còn thân | như `base` |
| `structure_house_<skin>_smoke_0` … `_<n-1>` | Các khung hơi/khói từ ống bếp (mặc định 5), 28 x 44 px, neo ở đáy | `effects.smokeFrames` khung |
| `structure_house_<skin>_wall_x`, `_wall_y` | Lớp 3 (props): một đoạn tường vườn thấp (vữa + chân đá, mũ ngói) dài 1 ô theo cột / theo hàng; chừa trống cột cửa | |

**Kích thước và điểm neo của 3 lớp lớn** do `paintHouse` tính từ footprint: với 5 x 3 và `texelPx = 1` là 576 x 478 px, neo
tại (x = 3 ô + phần viền, y = phần trên). Lấy số chính xác bằng `houseSpriteSize(footprint, tileTexels, groundHeight, upperHeight)`
hoặc xuất ảnh mẫu từ `paintHouse(...)`; vẽ sprite thật **trùng lưới ảnh mẫu** (đỉnh trên của footprint ở điểm neo), như vậy
va chạm, y-sort và vị trí khói khớp mà không đổi code. Quy tắc nghệ thuật: pixel-art, tắt làm mịn (nearest), viền tối `#141824`
một texel quanh hình, ánh sáng từ trên trái, tối đa 4 tông mỗi vật liệu, không bán trong suốt.

Số lớp: 4 lớp lớn (base, vine, roof, glow) + khói + tường thấp. Tên lớp theo `HouseLayerId` (`base`, `roof`, `glow`), thêm lớp mới = thêm id vào model và một dòng trong
`HouseRenderer.build`.

## 5. Sự kiện

| Sự kiện | Khi nào | Dữ liệu |
|---|---|---|
| `houseSpawned` | `farm.house.announce()` (khi màn chơi sẵn sàng) | `id`, `origin` |
| `houseMoved` | Chỉ demo: `moveTo` thành công | `id`, `from`, `to` |
| `houseDoorInteracted` | Phím Tương tác (E) khi đứng cách cửa tối đa `interactRange` ô | `id`, `doorTile` |

Hook nối sau này (cảnh bên trong, ngủ qua đêm, lưu game): nghe `houseDoorInteracted` (hiện mở hộp thoại placeholder
"Vào nhà (sắp ra mắt)" trong `GardenComponent`) và thay hộp thoại bằng cảnh thật.

## 6. Va chạm và nhân vật

`HouseService.isBlocked(x, y)` là `true` cho toàn bộ footprint trừ ô thềm (`state: 'step'`). `isForecourt(x, y)` là ô sân lát (không canh tác
được; nằm ngoài vùng chơi nên đất vốn đã khoá). Hệ va chạm của nhân vật chỉ cần gọi `isBlocked`.

Game **chưa có nhân vật đi lại**. Cho tới khi có, con trỏ chuột đứng thay nhân vật: phím E dùng cửa khi trỏ vào ô sát cửa, và ở demo
mái mờ đi khi trỏ vào vùng bị nhà che. Khi có nhân vật: gọi `farm.house.interactDoor(tile)` khi bấm E,
`renderer.setHouseActors([tile])` mỗi khi nhân vật đổi ô, và thêm sprite nhân vật vào lớp `structures` với
`zIndex = projection.depth(x, y)` (nhà sắp xếp theo giữa footprint: `houseDepth`).

## 7. Thêm một công trình mới (chuồng, kho, giếng...)

1. `interfaces/structure.types.ts` / model: dùng lại `Footprint`, `StructureTile`; thêm `<name>.config.ts` (footprint, origin, doorTile, skin) và `<name>.model.ts`.
2. `<name>.service.ts`: copy hình dạng của `HouseService` (validate, `isBlocked`, sự kiện). Nếu nhiều công trình cùng luật đặt chỗ,
   tách phần `validate` ra hàm chung thay vì lặp.
3. `<name>-painter.ts`: dùng lại `Scene`, `solid`, `flat`, `darken`... từ `pixel-scene.ts`.
4. `<name>.renderer.ts`: theo `HouseRenderer` (đặt sprite vào lớp `structures`, `zIndex` theo độ sâu).
5. Tạo service trong `createDemoFarm`, truyền cho `FarmCanvas` → `FarmRenderer`; `isLotTile` gộp thêm ô của công trình để bỏ lớp phủ đất khoá.
6. Thêm chuỗi vào `translations.en.ts` và `translations.vi.ts`; thêm test cạnh file.

## 8. Checklist test theo tiêu chí nghiệm thu

| # | Kiểm tra | Spec / cách thử |
|---|---|---|
| 1 | Nhà 5x3, không chồng 64 ô nông trại hay khối khác; sai vị trí → lỗi console + vị trí an toàn | `house.service.spec.ts` (validate, OUT_OF_MAP, OVERLAPS_PLAYABLE_LAND, fallback) |
| 2 | Tile `occupied`/`step`/`forecourt`; chặn cả footprint trừ ô thềm | `house.service.spec.ts`, `house.model.spec.ts` |
| 3 | Y-sort + mái mờ 45% khi nhân vật bị che, glow mờ theo | `house.model.spec.ts` (`isHiddenByHouse`), `house.renderer.spec.ts` |
| 4 | Phím E ở ô cửa → `houseDoorInteracted` → hộp thoại placeholder; Esc vẫn mở app-game-adjust | `house.service.spec.ts`, `house-door-dialog` + mở `/game/demo-farm` bấm E / Esc |
| 5 | Demo kéo/đặt nhà, overlay xanh/đỏ, nút "Lưu vị trí vào config"; my-land cố định theo config | `dev-toolbar` + `house-save.spec.ts` |
| 6 | Đêm sáng cửa/đèn/lò than, khói bếp mạnh hơn mùa đông, nho đổi theo mùa, không ống khói | `house.renderer.spec.ts`, `house-painter.spec.ts` |
| 7 | Layer base/roof/props/glow, atlas thay được theo tên frame | mục 4 + `house-painter.spec.ts` |
| 8 | Culling, ≥ 60 FPS: nhà ngoài khung hình thì `renderable = false`, khói không cập nhật | `house.renderer.spec.ts` (cull) + đo thủ công |

## 9. Giới hạn đã biết

- Nút "Lưu vị trí vào config" của demo không sửa được mã nguồn từ trình duyệt: nó chép dòng `origin: { x, y },` vào clipboard và
  lưu vị trí vào save của demo (`demo-farm:save`).
- Y-sort theo giữa footprint là xấp xỉ: một nhân vật ở sát cạnh bên của nhà có thể bị vẽ trước hoặc sau nhà sớm hơn một ô. Footprint
  bị chặn nên nhân vật không đứng đè lên nhà, và mái chỉ mờ ở vùng `isHiddenByHouse`.
