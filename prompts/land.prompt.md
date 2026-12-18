Hãy xây dựng hệ thống route và layout màn hình chơi cho game nông trại pixel 2.5D thế giới mở.

## Bối cảnh
- Framework: Angular (chạy tại http://localhost:4200). Nếu dự án dùng phiên bản Angular mới, ưu tiên standalone components, lazy loading qua loadComponent và signals.
- Game: nông trại, có trồng trọt, xây dựng, chăn nuôi, câu cá.
- Đã có (hoặc sẽ có) popup `app-game-adjust` mở bằng phím Esc; hai route mới phải tích hợp được với popup này (Esc pause game ở cả hai route).

## Mục tiêu
Tạo 2 route game dùng chung một lõi render/logic:
1. `/game/demo-farm`: môi trường DEV để thử nghiệm tính năng.
2. `/game/my-land`: màn hình chơi chính thức cho người chơi.

## 1. Route `/game/demo-farm` (dev mode)
- Chỉ dùng để phát triển và thử tính năng, không phải bản chính thức.
- Chỉ truy cập được khi chạy dev (`!environment.production`); trên production phải chặn bằng guard và redirect về `/game/my-land`.
- Hiển thị badge "DEV" ở góc màn hình.
- Có thanh công cụ debug (bật/tắt bằng phím tắt hoặc nút): hiện lưới tile, toạ độ tile khi rê chuột, FPS, mở/khoá khối đất tuỳ ý, reset trạng thái, thêm hạt giống/tiền/vật phẩm thử.
- Cho phép chỉnh tham số bản đồ (kích thước, khối mở sẵn) mà không ảnh hưởng dữ liệu của my-land.
- Dữ liệu demo lưu tách biệt (key riêng, ví dụ `demo-farm:*`), không ghi đè save của my-land.

## 2. Route `/game/my-land` (màn hình chơi chính thức)

### Render bản đồ
- Render ô cỏ ở mức tối đa trên toàn bản đồ (kích thước thế giới lấy từ config `WORLD_COLS x WORLD_ROWS`, mặc định đề xuất 64x48, dễ chỉnh).
- Toàn bộ ô cỏ nằm ngoài vùng khả dụng đều ở trạng thái KHOÁ (locked): người chơi nhìn thấy nhưng không tương tác được.
- Vùng khả dụng cố định là lưới 24 cột x 16 hàng (384 ô), đặt ở vị trí cấu hình được (mặc định gần trung tâm bản đồ).

### Hệ thống khối đất (plot block)
- Vùng 24x16 được chia thành các khối 8x8 (tổng 3 x 2 = 6 khối).
- Khối khả dụng mở sẵn ngay từ đầu: 1 khối 8x8 (64 ô), cố định cho mọi người chơi mới.
  - KHÔNG còn cơ chế "chọn hạt giống xong mới mở ô đất". Ô đất trong khối mở sẵn dùng được ngay (cuốc, gieo, tưới, thu hoạch).
- 5 khối còn lại trong vùng 24x16 ở trạng thái "chưa mở khoá" (có thể mở rộng sau này), hiển thị khác với ô cỏ khoá vĩnh viễn:
  - Ô cỏ ngoài vùng 24x16: khoá hoàn toàn, không có gợi ý mở.
  - Khối 8x8 chưa mở trong vùng 24x16: có viền/biểu tượng ổ khoá, tooltip "Mở khoá từ Cửa hàng (sắp ra mắt)".
- Tính năng mua/mở khoá khối từ cửa hàng sẽ làm ở giai đoạn sau: hiện chỉ chừa sẵn API/hàm `unlockPlotBlock(blockId)` và sự kiện `plotBlockUnlocked`, chưa cần UI mua.

### Mô hình dữ liệu (đề xuất)
- `GAME_MAP_CONFIG`: { worldCols, worldRows, playableCols: 24, playableRows: 16, blockSize: 8, playableOrigin: {x, y} }
- `PlotBlock`: { id, col, row, status: 'unlocked' | 'locked-purchasable' }
- `Tile`: { x, y, blockId | null, state: 'locked' | 'available' | 'tilled' | 'planted' ..., }
- Trạng thái ban đầu: block (0,0) = 'unlocked', 5 block còn lại = 'locked-purchasable'.
- Tất cả số liệu lấy từ config, không viết cứng (hard-code) trong component.

### Tương tác
- Nhấp vào ô khoá: không thực hiện hành động, chỉ hiện phản hồi nhẹ (rung nhẹ/tooltip), không bắn lỗi.
- Camera: giới hạn trong bản đồ; ưu tiên căn giữa vùng khả dụng khi vào game.
- Con trỏ rê (hover) chỉ highlight ô khả dụng.

## Kiến trúc & kỹ thuật
- Tách thành module/thư mục: `game-core` (map, tile, plot-block service, render), `demo-farm` (page + debug tools), `my-land` (page chính thức).
- Hai route dùng chung component render bản đồ và service logic; khác nhau ở cấu hình (config), guard và công cụ debug.
- Dùng routing lazy-load: `/game/demo-farm`, `/game/my-land`; `/game` redirect về `/game/my-land`.
- Chọn công nghệ render phù hợp số ô lớn (ưu tiên Canvas/PixiJS hoặc render theo viewport thay vì tạo hàng nghìn phần tử DOM); chỉ vẽ ô trong vùng nhìn thấy (culling).
- Pixel art: tắt làm mịn ảnh (image-rendering: pixelated / nearest-neighbor), scale theo bội số nguyên.
- Trạng thái game quản lý bằng service + signals (hoặc store hiện có), phát sự kiện khi khối đất thay đổi.
- Toàn bộ chuỗi chữ đưa vào file i18n (Tiếng Việt / English).
- Lưu/nạp trạng thái khối đất cùng save game của người chơi.

## Tiêu chí nghiệm thu
1. Truy cập `/game/demo-farm` ở dev: thấy badge DEV và công cụ debug; ở production: bị chặn và chuyển hướng.
2. Truy cập `/game/my-land`: thấy bản đồ cỏ render tối đa, chỉ đúng 24x16 ô là vùng khả dụng, phần còn lại khoá.
3. Người chơi mới có đúng 64 ô (một khối 8x8) dùng được ngay mà không cần chọn hạt giống.
4. 5 khối 8x8 còn lại hiển thị trạng thái "chưa mở khoá", không tương tác được.
5. Thay đổi cấu hình (kích thước vùng, khối mở sẵn) chỉ cần sửa config, không sửa logic.
6. Phím Esc mở `app-game-adjust` và pause game ở cả hai route.
7. Hiệu năng ổn định (≥ 60 FPS trên máy phổ thông) với bản đồ lớn nhờ culling.
8. Dữ liệu demo-farm và my-land tách biệt hoàn toàn.

## Kết quả mong muốn
1. Cấu trúc thư mục và cấu hình routing (kèm guard).
2. Code: config, model, service quản lý plot-block, component render, trang demo-farm và my-land.
3. Hướng dẫn mở rộng sau này: cách thêm khối mới, cách nối tính năng mua từ cửa hàng.
4. Danh sách kiểm thử theo tiêu chí nghiệm thu.