# Task: Thời tiết bão (Storm Weather) - RXF-XXX

## Bối cảnh
Weather đang nằm ngoài phạm vi RXF-001. Task này mở ticket mới cho **thời tiết bão**.
Trước khi code: đọc `CLAUDE.md`, `business/features/RXF-001/requirement.md`,
`src/app/farming/` (ports, `GrowthService.endDay()`, `PlotGrid`, events, persistence)
và phần render hiện có (`render/assets/tree-texture-factory.ts`, cơ chế đung đưa cây nếu có).
Tạo `business/features/RXF-XXX/requirement.md` từ mô tả dưới đây, sau đó chạy
`/vl:plan` → `/vl:clarify` → `/vl:implement` → `/vl:test` → `/vl:review` → `/vl:verify`,
artifact nằm ở `planning/RXF-XXX/`.

## Yêu cầu nghiệp vụ
Khi thời tiết là **bão (storm)**:

1. **Mưa nhiều hơn + ngập nước:** mưa dày hơn mưa thường, các ô đất bị phủ hiệu ứng
   ngập nước (mặt nước, gợn sóng/giọt mưa rơi). Ô đất bị ngập được coi như đã tưới.
2. **Cây đung đưa mạnh hơn:** biên độ và tốc độ đung đưa của mọi loại cây tăng theo hệ số
   của storm so với thời tiết thường.
3. **Một số cây bị chết:** với mỗi cơn bão, mỗi **loại cây** bị gán một tỉ lệ chết
   ngẫu nhiên trong khoảng **10% → 15%** trên tổng số cây loại đó đang trồng.
   Cây bị chọn sẽ chuyển sang trạng thái chết (withered), không xoá khỏi grid.
4. **Hiệu ứng môi trường:** gió mạnh thổi (hạt/đường gió, lá bay, tán cây nghiêng theo
   hướng gió) và sấm chớp (flash màn hình, tia sét, kèm sự kiện để audio phát tiếng sấm).

## Ràng buộc kiến trúc (bắt buộc theo CLAUDE.md)
**Domain (`src/app/farming/weather/`)** - TypeScript thuần, không Angular/DOM/time/`Math.random`:
- Data-driven: mọi con số (min/max tỉ lệ chết, hệ số mưa, hệ số đung đưa, thời lượng bão)
  nằm ở `config/weather.config.ts` và/hoặc `data/crops.json`. Cho phép override theo cây
  bằng field tuỳ chọn (ví dụ `stormDeathRate: { min, max }`); không hardcode crop id.
  Thêm loại cây mới không được yêu cầu sửa code.
- Dùng ports + constructor injection: `Rng`, `Calendar`, `EventBus` (+ `PlotGrid` là store duy nhất).
  Tỉ lệ ngẫu nhiên và việc chọn cây nào chết đều đi qua `Rng` được inject, để test dùng `SeededRng`.
- Trạng thái thời tiết (`clear | rain | storm`, ngày bắt đầu, số ngày còn lại) là JSON thuần,
  lưu qua `persistence/planting-save.ts` (tăng version, có migration/repair, không crash khi dữ liệu hỏng).
- Hành động trả `ActionResult`, validate hết rồi mới mutate.
- Thời gian chỉ tiến qua `GrowthService.endDay()`: bão được cập nhật/áp dụng tại đây.
  Duyệt ô theo row-major (y rồi x). Không tự gọi `Calendar.advanceDay()`.
- Logic phát `PlantingEvent`/`WeatherEvent` lên bus, không import UI/audio/quest.
  Ví dụ: `WeatherChanged`, `StormStarted`, `StormEnded`, `CropKilledByStorm`.
- Phần `GrowthModifier`/`YieldModifier`: chỉ dùng nếu thực sự cần, và ghi lý do trong technical-design.

**Render/UI (ngoài domain):**
- Chỉ đọc state từ domain và lắng nghe event, không mutate state.
- Các giá trị ngẫu nhiên thuần hiển thị (vị trí tia sét, hạt mưa, thời điểm chớp) dùng
  RNG riêng của lớp render, tách khỏi `Rng` của domain để không làm lệch kết quả logic/save.
- Hiệu ứng: lớp mưa dày, lớp nước ngập trên ô đất, gió, flash sấm chớp (overlay + tia sét),
  tăng biên độ đung đưa của cây theo hệ số storm. Có chuyển cảnh mượt khi vào/ra bão.
- Tôn trọng `prefers-reduced-motion` (giảm/tắt flash, giảm đung đưa) để tránh nhấp nháy gây khó chịu.
- Không refactor `CroplandComponent`/`GardenComponent`; chỉ nối vào những chỗ cần thiết.
- Template mới dùng `@if`/`@for` có `track`; component `standalone: false`, có NgModule riêng.
- Asset mới đặt trong `src/assets/` đúng thư mục hiện có.

## Câu hỏi cần làm rõ (đánh dấu `// TODO(spec):` và hỏi ở bước `/vl:clarify`)
- "10→15%" là: (a) mỗi loại cây roll một tỉ lệ r ∈ [10%,15%] rồi chết `round(n × r)` cây
  (chọn cây bằng `Rng`), hay (b) mỗi cây có xác suất chết độc lập r? Đề xuất mặc định: **(a)**.
- Làm tròn khi số cây ít (ví dụ 3 cây × 12% = 0.36): chết 0 cây, hay tối thiểu 1?
- Bão bắt đầu thế nào: ngẫu nhiên theo ngày, theo mùa, hay gọi thủ công (debug)? Kéo dài mấy ngày?
- Cây bị chết xử lý lúc bão bắt đầu, mỗi ngày bão, hay chỉ một lần/cơn bão?
  Đề xuất mặc định: **một lần khi bão bắt đầu**, mỗi cây chỉ bị roll một lần/cơn bão.
- Ngập nước có ảnh hưởng gameplay (khóa cuốc/gieo trong lúc ngập) hay chỉ là hiệu ứng thị giác?
  Đề xuất mặc định: **chỉ thị giác + tính là đã tưới**.
- Cây đã chết có bị roll lại không? (đề xuất: không). Cây giai đoạn hạt giống có miễn nhiễm không?
- Có cho phép cây "chống bão" (cây to/có giàn) tỉ lệ chết khác nhau? (đề xuất: để override theo `crops.json`).

## Kiểm thử
- Spec đặt cạnh source (`*.spec.ts`), dùng `farming-test-kit.ts`, `SeededRng`, `InMemoryCalendar`.
- Mỗi edge case trong `requirement.md` có một `it` đặt tên rõ. Tối thiểu:
  tỉ lệ luôn nằm trong [min,max]; cùng seed ra cùng kết quả; không có cây → không lỗi;
  số cây rất ít; cây đã chết không bị roll lại; chỉ cây đang sống bị ảnh hưởng;
  override theo cây hoạt động; event được phát đúng thứ tự; save/load giữ nguyên trạng thái bão;
  dữ liệu save hỏng/thiếu field weather vẫn được repair; bão kết thúc đúng số ngày.
- Giữ `src/app/farming/**` ≥ 90% line coverage.
- Chạy (PowerShell):
  `npx ng test --watch=false --browsers=ChromeHeadless --code-coverage`
  phải xanh sau mọi thay đổi trong `src/app/farming/`; `npm run build` phải pass.

## Definition of Done
- [ ] `requirement.md`, `planning/RXF-XXX/*` đầy đủ, `tasks.md` được tick
- [ ] Domain weather thuần, data-driven, deterministic với `SeededRng`
- [ ] Save/load có version mới + repair
- [ ] Mưa dày, ngập ô đất, cây đung đưa mạnh, gió, sấm chớp hoạt động và có reduced-motion
- [ ] Cây chết theo đúng quy tắc 10–15% (theo kết luận ở `/vl:clarify`)
- [ ] Test xanh, coverage đạt, build pass, không sửa `dist/` / `coverage/`