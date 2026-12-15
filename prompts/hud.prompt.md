# Task: HUD tài nguyên người chơi (Player Resource HUD)

Hãy chạy theo workflow của dự án, bắt đầu bằng `/plan`, và lưu artifact vào `planning/<TICKET>/`.
Ticket mới là RXF-002 (đổi nếu khác). Tạo brief `business/features/RXF-002/requirement.md` nếu chưa có, vì tracker là `none`.

## 1. Mục tiêu
Tạo một HUD hiển thị luôn trên màn hình game (game-layout) cho các thông số của người chơi:

1. **Avatar + tên người chơi**: avatar hình tròn/khung bo góc, tên hiển thị bên cạnh.
2. **Level + thanh kinh nghiệm (XP bar)**: badge level, thanh tiến độ XP, và text `xp hiện tại / xp cần để lên level`.
3. **Đồng vàng (gold)**: icon + số lượng.
4. **Đồng bạc (silver)**: icon + số lượng.

## 2. Đọc trước khi làm
- `business/features/RXF-002/requirement.md` (nếu có) và `business/mechanism/` để lấy luật quy đổi vàng/bạc, công thức XP.
- `src/app/farming/ports/ports.ts` (`PlayerStats`, `Inventory`): xem đã có field nào cho level/xp/tiền chưa, **không sửa domain `farming/`** để phục vụ HUD.
- `src/app/layouts/game-layouts/` để biết HUD được gắn ở đâu; `src/app/components/` (toolbar) để bắt chước cấu trúc component dùng chung.
- `src/assets/icons`, `src/assets/characters` để dùng lại asset có sẵn.

## 3. Yêu cầu giao diện
- Bố cục gợi ý: **góc trên-trái**: avatar + tên + badge level + thanh XP; **góc trên-phải**: hai ô tiền tệ (vàng, bạc) xếp ngang.
- Phong cách game (khung gỗ/viền bo, nền bán trong suốt), đọc rõ trên mọi nền map.
- Số lớn được rút gọn (`1.250` → `1,25K`, `3.400.000` → `3,4M`), có `title`/tooltip hiển thị số đầy đủ theo locale `vi-VN`.
- Tên quá dài: cắt bằng ellipsis, tooltip hiện tên đầy đủ.
- Thanh XP: giá trị clamp trong 0–100%, có transition mượt khi XP tăng; khi đạt max level thì hiển thị `MAX`.
- Khi số tiền thay đổi: hiệu ứng nhẹ (đổi màu/nảy số) trong ~300ms, tôn trọng `prefers-reduced-motion`.
- Responsive: ≥ 1024px đầy đủ; < 768px thu gọn (ẩn text `xp/xpMax`, giảm kích thước avatar).
- Accessibility: `role="progressbar"` + `aria-valuenow/min/max` cho thanh XP, `aria-label` cho từng ô tiền tệ, `alt` cho avatar.
- Không chặn thao tác: container dùng `pointer-events: none`, chỉ các phần tử cần tooltip mới bật lại.

## 4. Yêu cầu kỹ thuật (bám CLAUDE.md)
- NgModule riêng: `HudResourcesModule` + `HudResourcesComponent` (`standalone: false`, `ChangeDetectionStrategy.Eager`, selector `app-hud-resources`), tách `.html` / `.scss` / `.spec.ts`. Có thể tách component con (`app-hud-currency`, `app-hud-xp-bar`) nếu hợp lý.
- Template dùng control flow built-in (`@if`, `@for` + `track`).
- Class CSS dùng tiền tố `rxf--`; màu, kích thước, khoảng cách khai báo bằng CSS variables/SCSS variables, không hardcode rải rác.
- Dùng path alias (`@components/*`, `@core/*`, `@layouts/*`...), không import tương đối sâu giữa các feature.
- Dữ liệu qua **một nguồn duy nhất**:
  - Định nghĩa interface thuần JSON `PlayerHudState { name; avatarUrl; level; xp; xpToNext; gold; silver }` (không có logic, serializable).
  - Component chỉ **đọc** state qua `@Input()` hoặc một `PlayerHudService` (inject được, dễ mock); HUD **không tự mutate** tiền/XP.
  - Nếu cần nối với `PlayerStats`/`Inventory`, viết adapter mỏng ở phía HUD, không import ngược UI vào `farming/`.
- Hàm format số / tính phần trăm XP đặt thành hàm thuần ở `@core/functions/*` (ví dụ `number.func.ts`) kèm spec, đặt tên file `kebab-case.<kind>.ts`.
- Không hardcode giá trị demo trong component; dữ liệu mẫu để ở service/mock riêng, dễ thay thế.
- Đánh dấu điểm chưa rõ bằng `// TODO(spec): <câu hỏi>` (ví dụ: tỷ giá vàng/bạc, trần hiển thị, công thức XP).

## 5. Ngoài phạm vi
Không làm: logic kiếm/tiêu tiền, công thức lên level, màn hình shop/inventory, lưu/tải save, âm thanh, thay đổi code trong `src/app/farming/`. Không refactor `CroplandComponent`/`GardenComponent`.

## 6. Test (Karma + Jasmine, mỗi case một `it` đặt tên rõ)
- Render đủ: avatar, tên, level, XP bar, vàng, bạc.
- XP = 0, XP = xpToNext, XP vượt xpToNext (clamp 100%), XP âm (clamp 0%), `xpToNext = 0` (không chia 0).
- Max level hiển thị `MAX`.
- Rút gọn số: 0, 999, 1.000, 1.250, 1.000.000, số rất lớn; số âm/NaN/undefined không làm vỡ UI.
- Tên rỗng / tên rất dài / avatar lỗi (fallback ảnh mặc định).
- Thay đổi state thì view cập nhật; `aria-valuenow` đúng.
- Không dùng thời gian thật hay random không seed.

## 7. Tiêu chí hoàn thành
- `npm run build` và `npx ng test --watch=false --browsers=ChromeHeadless --code-coverage` đều xanh.
- HUD hiển thị đúng trong game-layout ở cả desktop và mobile, không che UI quan trọng.
- Tick toàn bộ task trong `planning/RXF-002/tasks.md`.

## 8. Đầu ra mong muốn
Liệt kê file đã tạo/sửa, các giả định đã dùng, các `TODO(spec)` còn mở, và ảnh/mô tả cách kiểm tra bằng tay trên trình duyệt.