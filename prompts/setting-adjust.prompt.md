Hãy xây dựng tính năng "Bảng điều khiển cài đặt" (Settings Panel) cho game nông trại pixel 2.5D thế giới mở.

## Bối cảnh
- Phong cách UI: Đọc ở file: .claude/rules/hud-modal-style.md
## Component chính
Tạo một popup/modal có tên `app-game-adjust`.

## Kích hoạt (Call to action)
- Nhấn phím `Esc` để mở popup.
- Nhấn `Esc` lần nữa (hoặc bấm nút X ở góc trên phải) để đóng popup.
- Khi popup mở: tạm dừng game (pause), làm mờ/tối nhẹ nền phía sau (overlay), chặn input di chuyển và tương tác của nhân vật.
- Khi popup đóng: tiếp tục game, trả lại input bình thường.
- Nếu đang có popup khác mở (hội thoại, cửa hàng, túi đồ), `Esc` đóng popup đó trước thay vì mở bảng cài đặt.

## Giao diện
- Popup nằm giữa màn hình, có overlay mờ phía sau.
- Tiêu đề phía trên: "Bảng điều khiển".
- Bên trong có thanh điều hướng dạng tab (hoặc menu dọc bên trái) với 2 mục khởi tạo:
  1. "Phím tắt - Hot Key"
  2. "Cài đặt - Settings"
- Mặc định mở tab "Cài đặt - Settings" đầu tiên.
- Có hiệu ứng mở/đóng nhẹ (scale + fade, khoảng 150-200ms).
- Responsive: hiển thị tốt ở nhiều độ phân giải; hỗ trợ điều hướng bằng chuột, bàn phím (Tab, mũi tên, Enter) và gamepad nếu engine hỗ trợ.

## Tab 1: "Phím tắt - Hot Key"
- Hiển thị danh sách hành động và phím tương ứng dưới dạng bảng 2 cột (Hành động | Phím).
- Khởi tạo các hành động mẫu: Di chuyển (W/A/S/D), Tương tác (E), Mở túi đồ (I), Dùng công cụ (Chuột trái), Mở bảng điều khiển (Esc).
- Cho phép đổi phím (rebind): bấm vào ô phím, chờ người chơi nhấn phím mới, cảnh báo nếu trùng phím với hành động khác.
- Nút "Khôi phục mặc định".
- Lưu cấu hình phím vào bộ nhớ cục bộ (save file / local storage).

## Tab 2: "Cài đặt - Settings"
Khởi tạo các tùy chọn cơ bản:
- Âm lượng tổng, nhạc nền, hiệu ứng âm thanh (thanh trượt 0-100).
- Ngôn ngữ (Tiếng Việt / English).
- Chế độ hiển thị (Toàn màn hình / Cửa sổ).
- Độ phân giải (danh sách chọn).
- Nút "Áp dụng" và "Khôi phục mặc định".
- Lưu cài đặt tự động và nạp lại khi mở game.

## Yêu cầu kỹ thuật
- Tách code thành các module rõ ràng: quản lý trạng thái popup, quản lý input/hotkey, quản lý settings, lưu/nạp dữ liệu.
- Dễ mở rộng: thêm tab hoặc tùy chọn mới chỉ cần khai báo cấu hình, không phải sửa nhiều chỗ.
- Toàn bộ chuỗi chữ đưa vào file ngôn ngữ (i18n), không viết cứng trong code.
- Dùng sự kiện (event) để các hệ thống khác lắng nghe khi popup mở/đóng hoặc khi setting thay đổi.
- Đặt tên biến và comment rõ ràng.

## Kết quả mong muốn
1. Cấu trúc thư mục / file đề xuất.
2. Code hoàn chỉnh cho popup, tab Hot Key và tab Settings.
3. Hướng dẫn tích hợp vào dự án hiện có và cách thêm tab mới.
4. Danh sách việc cần kiểm thử (mở/đóng bằng Esc, pause game, rebind phím, lưu/nạp cài đặt).