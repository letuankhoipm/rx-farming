# RxFarming — Features / Tính năng

![RxFarming](src/assets/backgrounds/farm_mkt.webp)

A pixel-style farm game built with Angular, PixiJS and WebAudio. This document lists every feature built so far.

Game nông trại phong cách pixel, xây dựng bằng Angular, PixiJS và WebAudio. Tài liệu này liệt kê toàn bộ tính năng đã có trong dự án.

---

## 1. Planting loop / Vòng lặp trồng trọt (RXF-001)

| EN | VI |
|----|----|
| **Till** soil, **plant** a seed on tilled soil, **harvest** when ripe. | **Xới** đất, **gieo** hạt lên đất đã xới, **thu hoạch** khi chín. |
| Crops grow through discrete stages over in-game days. | Cây lớn qua nhiều giai đoạn theo ngày trong game. |
| Neglected or out-of-season crops wither; withered crops can be cleared. | Cây bị bỏ bê hoặc trái mùa sẽ héo; cây héo có thể dọn đi. |
| Harvest gives produce and XP; trees and vines regrow and fruit again. | Thu hoạch cho nông sản và XP; cây thân gỗ, dây leo mọc lại và ra quả tiếp. |
| Fruit clusters (e.g. banana bunches) are rolled when the crop ripens, shifted by season and weather. | Buồng/chùm quả (vd. chuối) được tung số lượng khi cây chín, thay đổi theo mùa và thời tiết. |
| Every action returns a result (`ok` / `reason`); a failed action changes nothing. | Mọi hành động trả về kết quả (`ok` / `reason`); hành động thất bại không thay đổi gì. |
| Save / load all planting state (versioned, repaired on load, never crashes on bad data). | Lưu / tải toàn bộ trạng thái trồng trọt (có phiên bản, tự sửa khi tải, không crash với dữ liệu hỏng). |

**Data-driven crops / Cây trồng theo dữ liệu:** 23 crops are defined in JSON; adding a crop needs no code change. / 23 loại cây khai báo bằng JSON; thêm cây mới không cần sửa code.

- 🌳 Fruit trees / Cây ăn trái: apple, orange, pear, durian (táo, cam, lê, sầu riêng)
- 🍌 Herbaceous / Thân thảo: banana, coconut, rice, sugarcane (chuối, dừa, lúa, mía)
- 🌿 Climbing & vine / Dây leo: tomato, dragon fruit, passion fruit, pumpkin, winter melon, winged bean, yardlong bean, cucumber, bottle gourd, luffa, purple & green grape, watermelon, cantaloupe (cà chua, thanh long, chanh dây, bí đỏ, bí đao, đậu rồng, đậu đũa, dưa leo, bầu, mướp, nho tím & xanh, dưa hấu, dưa lưới)
- 🌷 Flowers / Hoa: tulip (tulip)

---

## 2. Seed selection & management / Chọn và quản lý hạt giống (RXF-002)

| EN | VI |
|----|----|
| Seed picker modal with tabs and grouping by crop type. | Cửa sổ chọn hạt giống có tab và nhóm theo loại cây. |
| One active seed; click a tilled plot to plant it. | Một hạt giống đang chọn; bấm vào ô đã xới để gieo. |
| Seed cards show icon, name and stock; the farm starts with a stock of seeds. | Thẻ hạt giống hiển thị icon, tên và số lượng; nông trại bắt đầu với sẵn một số hạt. |
| Clear feedback when planting fails (no seed, out of season, no energy…). | Thông báo rõ ràng khi gieo thất bại (hết hạt, trái mùa, hết năng lượng…). |

---

## 3. Rendering / Đồ họa PixiJS (RXF-003, RXF-004)

| EN | VI |
|----|----|
| Isometric (2.5D) field of grass and soil plots (untilled, tilled, watered), with a flat mode available. | Cánh đồng 2.5D isometric gồm cỏ và ô đất (chưa xới, đã xới, đã tưới), có thêm chế độ phẳng. |
| All textures are generated procedurally (pixel art), no external art required; an optional atlas can override them. | Toàn bộ texture được vẽ procedural (pixel art), không cần ảnh ngoài; có thể ghi đè bằng atlas. |
| One look per crop and growth stage, plus ripe and withered states. | Mỗi loại cây và giai đoạn có hình riêng, kèm trạng thái chín và héo. |
| Real-plant looks from species traits: woody / stem / vine / cane trunks; round, oval, fronds, bush, blades, vine canopies; round, pear, crescent, bunch, coconut, panicle, stalk fruit. | Hình dáng cây thật theo đặc điểm loài: thân gỗ / thân mềm / dây / thân mía; tán tròn, bầu dục, lá kép, bụi, lá dài, dây; quả tròn, lê, cong, buồng, dừa, bông, cuống. |
| Climbing plants drawn with supports (trellis, stakes, cactus), vines, leaves, flowers and fruit. | Cây leo được vẽ cùng giàn/cọc, dây, lá, hoa và quả. |
| Animations: plant pop-in, stage-up pulse, harvest pop-out, wither tint, tree sway in the wind. | Hiệu ứng: cây nảy lên khi gieo, nhấp nháy khi lên giai đoạn, bật ra khi thu hoạch, đổi màu khi héo, cây đung đưa theo gió. |
| Camera pan and zoom, pointer hit-testing and hover highlight. | Camera kéo thả và thu phóng, xác định ô theo con trỏ và highlight khi rê chuột. |
| Hover tooltip over a crop: name and state (Growing / Ready to harvest / Withered). | Tooltip khi rê lên cây: tên và trạng thái (Đang lớn / Sẵn sàng thu hoạch / Đã héo). |
| Dev flags: `?gallery` (texture gallery) and `?perf` (FPS overlay). | Cờ dev: `?gallery` (bộ sưu tập texture) và `?perf` (FPS). |

---

## 4. Automatic watering & environment HUD / Tưới tự động và HUD môi trường (RXF-005)

| EN | VI |
|----|----|
| Every living crop is watered automatically every 60 s, free of energy; there is no manual watering. | Mọi cây còn sống được tưới tự động mỗi 60 giây, không tốn năng lượng; không có tưới tay. |
| Falling water drops are drawn over each watered crop. | Giọt nước rơi trên từng cây được tưới. |
| Rain pauses the countdown, waters 3× as often, and a rainy day counts as 3 days of growth for watered crops. | Mưa tạm dừng đếm ngược, tưới nhanh gấp 3 lần, và ngày mưa tính bằng 3 ngày sinh trưởng cho cây đã tưới. |
| `env-control` HUD (top right): date (`Day 1, I A.D`, Roman-numeral year), weather icon, day/night clock, watering countdown (red and blinking at ≤ 10 s). | HUD `env-control` (góc phải trên): ngày (`Day 1, I A.D`, năm số La Mã), biểu tượng thời tiết, đồng hồ ngày/đêm, đếm ngược tưới (đỏ và nhấp nháy khi ≤ 10 giây). |
| Weather: sunny, cloudy, rainy, stormy, snowy; light panel by day, dark by night. | Thời tiết: nắng, nhiều mây, mưa, bão, tuyết; giao diện sáng ban ngày, tối ban đêm. |
| **Next day** button ends the day by hand. | Nút **Next day** để kết thúc ngày thủ công. |

---

## 5. Warehouse / Kho (RXF-006)

| EN | VI |
|----|----|
| Harvested produce goes to the warehouse automatically. | Nông sản thu hoạch tự động vào kho. |
| **Harvesting** tool with three modes: single plot, area sweep (sickle), harvest all ripe plots at once. | Công cụ **Thu hoạch** với ba chế độ: từng ô, quét vùng (liềm), thu hoạch toàn bộ ô đã chín. |
| Short "+N item" note per harvest, summed per item; says so when nothing is ripe. | Ghi chú ngắn "+N item" mỗi lần thu hoạch, cộng dồn theo món; báo khi chưa có gì chín. |
| Warehouse screen lists produce only, one entry per item, with the stock count on the toolbar button. | Màn hình kho chỉ liệt kê nông sản, mỗi món một mục; số lượng tồn hiển thị trên nút toolbar. |

---

## 6. Remove tool / Công cụ dọn cây (RXF-007)

| EN | VI |
|----|----|
| Clears a plant from its plot (single or area sweep); the plot stays tilled, no produce or seed returned, costs energy. | Dọn cây khỏi ô (từng ô hoặc quét vùng); ô vẫn giữ trạng thái đã xới, không trả nông sản hay hạt, tốn năng lượng. |
| Withered plants are removed at once; living plants ask for confirmation first (Cancel, close, backdrop and Esc keep the plant). | Cây héo được dọn ngay; cây còn sống sẽ hỏi xác nhận trước (Hủy, đóng, bấm nền hoặc Esc để giữ cây). |
| The hovered plot turns red while the tool is on; right click or Esc puts it away. | Ô đang rê chuột chuyển đỏ khi bật công cụ; chuột phải hoặc Esc để cất công cụ. |

---

## 7. Player HUD / HUD người chơi (RXF-008)

| EN | VI |
|----|----|
| Profile (top left): avatar, name, level badge, XP bar with `xp / xp to next level`; `MAX` at the top level. | Hồ sơ (góc trái trên): avatar, tên, huy hiệu cấp, thanh XP kèm `xp / xp cần cho cấp tiếp`; hiện `MAX` ở cấp cao nhất. |
| Currencies: gold (Aureus) and silver (Denarius). | Tiền tệ: vàng (Aureus) và bạc (Denarius). |
| Large amounts are shortened in `vi-VN` style (`1,25K`, `3,4M`, `2B`), rounded down; full number in the tooltip. | Số lớn được rút gọn kiểu `vi-VN` (`1,25K`, `3,4M`, `2B`), làm tròn xuống; tooltip hiện số đầy đủ. |
| Safe on bad data: `NaN` reads `0`, empty name reads `Farmer`, broken avatar falls back to the default. | An toàn với dữ liệu lỗi: `NaN` hiện `0`, tên rỗng hiện `Farmer`, avatar lỗi dùng avatar mặc định. |
| Value change bounces for 300 ms; respects `prefers-reduced-motion`; responsive below 768 px; accessible names. | Giá trị đổi sẽ nảy 300 ms; tôn trọng `prefers-reduced-motion`; responsive dưới 768 px; có tên truy cập cho trình đọc màn hình. |
| Currency & exchange design (gold ↔ silver with an exchange permit) is documented in `business/mechanism/money-exchange.md`. | Cơ chế tiền tệ & quy đổi (vàng ↔ bạc bằng giấy phép đổi) được mô tả trong `business/mechanism/money-exchange.md`. |

---

## 8. Storm / Bão (RXF-009)

| EN | VI |
|----|----|
| Storms start only at the start of a day, are forecast a day ahead, last 1–2 whole days, never outlast autumn and never run back to back. | Bão chỉ bắt đầu khi bắt đầu ngày, được báo trước một ngày, kéo dài 1–2 ngày trọn vẹn, không vượt quá mùa thu và không xảy ra liên tiếp. |
| Denser rain; every tilled or planted plot floods and counts as watered; neighbouring flooded plots join their water. | Mưa dày hơn; mọi ô đã xới hoặc đã trồng đều ngập và được tính là đã tưới; các ô ngập liền kề nối liền mặt nước. |
| Once per storm each crop type rolls a 10–15% death rate; `round(n × rate)` living crops wither. Crops can set their own `stormDeathRate`. | Mỗi cơn bão, từng loại cây tung tỉ lệ chết 10–15%; `round(n × rate)` cây còn sống sẽ héo. Mỗi cây có thể đặt `stormDeathRate` riêng. |
| Look and sound: wider sway, wind streaks, torn leaves, lightning with flash, bolt and delayed thunder; all fade in and out. | Hình ảnh và âm thanh: cây đung đưa mạnh hơn, vệt gió, lá bị xé, sấm chớp với tia sáng, flash và sấm trễ; tất cả mờ dần vào/ra. |
| Reduced-motion mode removes flash, bolt, sway, streaks and ripples. | Chế độ giảm chuyển động bỏ flash, tia sét, đung đưa, vệt gió và gợn nước. |

---

## 9. Four seasons / Bốn mùa (RXF-011)

| EN | VI |
|----|----|
| Spring → summer → autumn → winter, 15 days each (60-day year); the last 2 days of a season blend into the next. | Xuân → hạ → thu → đông, mỗi mùa 15 ngày (năm 60 ngày); 2 ngày cuối mùa chuyển dần sang mùa kế tiếp. |
| Per-season rain, storm, snow chances and growth rate (×1.3 / ×1.0 / ×0.9 / ×0.4). | Xác suất mưa, bão, tuyết và tốc độ sinh trưởng theo mùa (×1.3 / ×1.0 / ×0.9 / ×0.4). |
| One weather per day, rolled a day ahead, so the forecast always comes true. | Mỗi ngày một thời tiết, tung trước một ngày nên dự báo luôn đúng. |
| Preferred seasons: crops grow ×0.8 in a season they survive but do not prefer; cannot be planted out of season. | Mùa ưa thích: cây lớn ×0.8 ở mùa chịu được nhưng không ưa; không thể trồng trái mùa. |
| Scorching summer days need 2 waterings or growth counts ×0.6. | Ngày hè nắng gắt cần tưới 2 lần, nếu không sinh trưởng chỉ tính ×0.6. |
| **Pests:** appear by season rate, halve growth, kill after the 4th day; click the crop to pick them off (1 energy); gone in winter. | **Sâu bệnh:** xuất hiện theo tỉ lệ mùa, giảm nửa tốc độ lớn, làm chết cây sau ngày thứ 4; bấm vào cây để bắt (1 năng lượng); biến mất vào mùa đông. |
| **Storm nets:** cover crops (1 energy each) the day before a storm so they survive; a banner warns the player. | **Lưới chắn bão:** phủ lưới cho cây (1 năng lượng/cây) trước ngày bão để cây sống sót; banner cảnh báo người chơi. |
| Season look: ground colour (snow in winter), light, shadows, petals, glints, maple leaves, cold mist, breeze and hot air; leaves turn in autumn, trees blossom in spring and are bare in winter. | Giao diện mùa: màu đất (tuyết mùa đông), ánh sáng, bóng đổ, cánh hoa, ánh lấp lánh, lá phong, sương lạnh, gió nhẹ và hơi nóng; lá đổi màu mùa thu, cây nở hoa mùa xuân và trơ cành mùa đông. |
| HUD shows season, `Day X/15`, today's and tomorrow's weather. | HUD hiển thị mùa, `Day X/15`, thời tiết hôm nay và ngày mai. |
| Touch devices draw fewer particles; reduced motion shows none. | Thiết bị cảm ứng vẽ ít hạt hơn; chế độ giảm chuyển động không có hạt. |
| Save format v3 (season, forecast, pests, nets); older saves still load. | Định dạng lưu v3 (mùa, dự báo, sâu bệnh, lưới); bản lưu cũ vẫn tải được. |

---

## 10. Ambient sound / Âm thanh môi trường

| EN | VI |
|----|----|
| Procedural WebAudio sound (no audio files): birds, cicadas, wind, rain, heavy downpour and thunder. | Âm thanh WebAudio tạo bằng code (không cần file âm thanh): chim, ve, gió, mưa, mưa lớn và sấm. |
| Mix changes with season, weather and day/night, with smooth fades. | Âm thanh thay đổi theo mùa, thời tiết, ngày/đêm, chuyển mượt. |
| Starts on the first click or key, pauses in a hidden tab, mute toggle button on screen. | Bắt đầu khi có thao tác đầu tiên, dừng khi tab bị ẩn, có nút bật/tắt tiếng trên màn hình. |

---

## 11. Game screen & controls / Màn hình game và điều khiển

| EN | VI |
|----|----|
| Routes: `/` → `/game` → `/game/grass-land` (the garden); `/auth` for login / register. | Đường dẫn: `/` → `/game` → `/game/grass-land` (khu vườn); `/auth` cho đăng nhập / đăng ký. |
| Loading screen, running, and failed state if the canvas cannot start. | Màn hình tải, trạng thái chạy, và trạng thái lỗi nếu canvas không khởi động được. |
| The canvas fills the viewport and follows its size; one shared game state (stock, clock, farm) across game screens. | Canvas phủ toàn màn hình và theo kích thước cửa sổ; một trạng thái game dùng chung (kho, đồng hồ, nông trại) cho các màn hình game. |
| **Toolbar** with number badges: `1` Seeding, `2` Harvesting, `3` Remove, `4` Store, `5` Warehouse, `6` Cursor. | **Toolbar** có số phím tắt: `1` Gieo hạt, `2` Thu hoạch, `3` Dọn cây, `4` Cửa hàng, `5` Kho, `6` Con trỏ. |
| **Keyboard pan:** `W` `A` `S` `D` move the map, with speed ramp and bounds. Drag with the mouse to pan too. | **Di chuyển bản đồ bằng phím:** `W` `A` `S` `D`, tốc độ tăng dần và có giới hạn biên. Kéo chuột cũng di chuyển được. |
| Dialogs (seed picker, warehouse, confirm) switch off shortcuts and close with Esc. Keys are rebindable in the control panel. | Hộp thoại (chọn hạt, kho, xác nhận) tắt phím tắt và đóng bằng Esc. Phím có thể đổi trong bảng điều khiển. |
| Day-end clock driven by the game session service; the clock stops while the game is loading. | Đồng hồ kết thúc ngày chạy bởi game session service; đồng hồ dừng khi game đang tải. |
| Dev builds only: `+1` / `+5` days, jump to a season, force a weather (keys `N` next day, `M` next season, `B` next weather), `H` plants mature crops. | Chỉ bản dev: `+1` / `+5` ngày, nhảy tới một mùa, ép thời tiết (phím `N` qua ngày, `M` qua mùa, `B` đổi thời tiết), `H` trồng cây đã chín. |

---

## 12. Login screen / Màn hình đăng nhập

| EN | VI |
|----|----|
| Pixel-art login scene with login and register forms under `/auth`. | Cảnh đăng nhập pixel-art với form đăng nhập và đăng ký tại `/auth`. |

---

## 13. Control panel / Bảng điều khiển

| EN | VI |
|----|----|
| `Esc` opens the **Control panel** (English UI) (`Esc` or X closes it). The game pauses (clock and animations), the background dims and the shortcuts are off while it is open. | `Esc` mở **Bảng điều khiển** (`Esc` hoặc X để đóng). Game tạm dừng (đồng hồ và hiệu ứng), nền mờ đi và phím tắt bị tắt khi panel mở. |
| If a dialog or confirmation is open, `Esc` closes that first. | Nếu đang có hộp thoại hoặc xác nhận, `Esc` đóng cái đó trước. |
| **Hot Key tab:** action and key table; click a key then press the new one (warns when the key is taken); restore defaults; saved in local storage. | **Tab Phím tắt - Hot Key:** bảng hành động và phím; bấm vào phím rồi nhấn phím mới (cảnh báo khi trùng); khôi phục mặc định; lưu vào local storage. |
| **Settings tab:** master, background and effects volume (0–100), display mode (full screen / windowed), resolution, Apply and restore defaults; saved automatically and loaded on start. | **Tab Cài đặt - Settings:** âm lượng tổng, nền, hiệu ứng (0–100), chế độ hiển thị (toàn màn hình / cửa sổ), độ phân giải, Áp dụng và khôi phục mặc định; tự lưu và nạp khi mở game. |
| Open/close fade and scale (180 ms), keyboard navigation (Tab, arrows, Enter), responsive. Details and how to add a tab: `src/app/settings/README.md`. | Hiệu ứng mở/đóng fade và scale (180 ms), điều hướng bằng bàn phím (Tab, mũi tên, Enter), responsive. Chi tiết và cách thêm tab: `src/app/settings/README.md`. |

---

## 14. Architecture highlights / Điểm nổi bật về kiến trúc

| EN | VI |
|----|----|
| Framework-agnostic farming domain: ports (`Inventory`, `PlayerStats`, `Calendar`, `Rng`, `EventBus`) injected by constructor, with in-memory implementations. | Domain trồng trọt không phụ thuộc framework: các port (`Inventory`, `PlayerStats`, `Calendar`, `Rng`, `EventBus`) được inject qua constructor, kèm bản in-memory. |
| Seeded RNG, so the same seed gives the same weather, storms and fruit set; fully unit-testable. | RNG có seed nên cùng seed cho cùng thời tiết, bão, số quả; dễ kiểm thử đơn vị. |
| Events on a bus (`TileTilled`, `CropPlanted`, `CropHarvested`, `CropWithered`, `DayChanged`, `SeasonChanged`…) drive the renderer, warehouse and audio. | Sự kiện qua bus (`TileTilled`, `CropPlanted`, `CropHarvested`, `CropWithered`, `DayChanged`, `SeasonChanged`…) điều khiển renderer, kho và âm thanh. |
| UI state in Angular Signal stores: inventory, warehouse, environment, farm UI, player. | State UI bằng Angular Signal store: inventory, kho, môi trường, farm UI, người chơi. |
| Plots and growth are never copied into signals; the renderer reads the single `PlotGrid`. | Ô đất và sinh trưởng không sao chép vào signal; renderer đọc trực tiếp `PlotGrid` duy nhất. |
| Unit tests (Karma + Jasmine) with ≥ 90% line coverage required for the farming domain. | Unit test (Karma + Jasmine), domain trồng trọt yêu cầu độ phủ dòng ≥ 90%. |
