---
paths:
  - "src/styles/**"
  - "src/app/components/env-control/**"
  - "src/app/components/hud-resources/**"
  - "src/app/components/toolbar/**"
  - "src/app/components/confirm-modal/**"
  - "src/app/components/seed-picker-modal/**"
  - "src/app/components/sound-toggle/**"
  - "src/app/components/season-debug/**"
  - "src/app/components/game-loading/**"
  - "src/app/modules/warehouse/**"
  - "src/app/modules/inventory/**"
  - "src/app/modules/catalogue/**"
  - "src/app/modules/farm/views/maps/garden/garden.component.scss"
---

# Quy tắc style cho HUD, popup và modal

Áp dụng mỗi khi làm việc với **HUD**, **popup**, **modal**, dialog, banner, thông báo ngắn (notice) hay toolbar. Nguồn sự thật là các file trong `src/styles/` và các component đã có; làm theo chúng, không tự nghĩ ra kiểu mới.

## 1. Hai họ giao diện, chọn đúng họ

| Họ | Dùng cho | Nền | Viền |
|---|---|---|---|
| **HUD (pixel cream)** | HUD cố định trên màn hình: `env-control`, `hud-resources`, toolbar, subtools, banner bão, notice, nút sound | kem `#f6e7c1` | 3px `#2a0f24`, vát 3px |
| **BoldKit (neubrutalism)** | modal / dialog / thẻ / nút Bootstrap: `confirm-modal`, `seed-picker-modal`, `warehouse`, `.btn`, `.modal-content` | trắng `hsl(var(--bk-card))` | 3px `hsl(var(--bk-border))`, đổ bóng cứng 4px |

- HUD luôn **không bo góc**. BoldKit đặt `--bs-border-radius: 0`, không thêm `border-radius` cho modal, nút hay thẻ. (Ngoại lệ cũ: `.rxf--dev-tools` và `.rxf--season-debug` bo 6px vì là công cụ dev, không bắt chước.)
- Chỉ **một font**: `var(--app-font)` (Lilita One, một độ đậm 400). Không khai báo `font-family` khác, không dùng `font-weight` để tạo chữ đậm (không có bold thật, `font-synthesis: none`).

## 2. Token và mixin dùng chung

Tokens nằm trong `src/styles/_farm-theme.scss` (`:root`), mixin trong `_hud.scss`, `_farm-mixins.scss`, `_crop-card.scss`.

- **Màu HUD:** `--hud-bg` `#f6e7c1`, `--hud-outline` `#2a0f24`, `--hud-edge` `#c79a5b`, `--hud-text` `#3d1f1c`, `--hud-track` `#d9c08d` (nền thanh), `--hud-fill` `#5cb85a` + `--hud-fill-edge` `#35803a` (thanh đầy), `--hud-highlight` `#d4262c` (đỏ nhấn/cảnh báo).
- **Một pixel thiết kế** là `--hud-px` (4px); viền HUD `--hud-border` (3px).
- **Mixin:**
  - `hud.hud-panel` (`@use 'hud'` từ `src/styles/_hud.scss`): panel kem, viền 3px, bevel trắng góc trên-trái và `$hud-edge` góc dưới-phải.
  - `farm.pixel-frame($fill, $edge)`: khung HUD cắt góc 1 pixel, có bóng rơi. Lớp dùng sẵn: `.rxf--pixel-frame`, `.rxf--pixel-wood` (bảng gỗ đóng đinh), mixin `farm.ropes($height)` để treo bảng.
  - `crop-card.grid / card / picture / label / count`: thẻ ảnh cây cho seed picker và warehouse.
- Cái mới **phải đọc token/mixin ở trên**, không chép lại hex. `env-control` và `hud-resources` còn giữ bản sao giá trị trên `:host` (nợ cũ); khi sửa chúng thì giữ nguyên giá trị, đừng tách thêm bản sao mới. `sound-toggle`, `.rxf--notice`, `.rxf--storm-warning` đang viết hex trực tiếp: khi đụng tới thì đổi sang token.

## 3. HUD cố định trên màn hình

- `position: fixed`, `pointer-events: none` trên host; chỉ phần cần tương tác (tooltip, nút) bật `pointer-events: auto`. Thêm `user-select: none`, `line-height: 1`.
- Cỡ chữ 18px (≤ 575px: 14px–16px), nhãn phụ `0.75em`.
- Vị trí góc: profile trái-trên, `env-control` phải-trên (rộng 168px, 116px trên điện thoại), tiền tệ nằm bên trái `env-control` (chừa bằng `--hud-env-width`), toolbar giữa-dưới, banner bão giữa-trên (`top: 72px`, trên điện thoại chuyển xuống `bottom: 112px`), `.rxf--actions` trái-trên dưới HUD người chơi (`--rxf-hud-space`).
- Khoảng cách: `--hud-inset` 12px (8px trên điện thoại), `--hud-gap` 8px (4px).
- Icon **pixel 16×16 ở tỉ lệ số nguyên** (32px, 48px, 16px khi nhỏ) cùng `image-rendering: pixelated`. Không dùng cỡ lẻ.
- Thanh tiến trình: viền 2px `--hud-outline`, nền `--hud-track`, phần đầy `--hud-fill` kèm `inset 0 -3px 0 --hud-fill-edge`; chuyển động `width 300ms ease-out`.
- Cảnh báo: màu `#d4262c` (ban đêm `#ff8d7a`), nhấp nháy bằng `steps(1)` ở 1s. `env-control` có giao diện đêm riêng (`--env-bg #2b3263`, `--env-edge #171b3d`, `--env-text #f4ecc4`).
- Giá trị đổi thì nảy 300 ms (`translateY(-4px)` + đổi màu `--hud-highlight`), luân phiên hai keyframe `odd` / `even` để chạy lại animation.
- Chữ dài: `overflow: hidden; text-overflow: ellipsis; white-space: nowrap`, có `padding-block: 2px` để không cắt phần chân chữ; tooltip chứa nội dung đầy đủ.
- Responsive: breakpoint **767.98px** (avatar nhỏ, ẩn chữ XP, tiền tệ xuống dưới profile) và **575.98px** (thu nhỏ khoảng cách, `--hud-env-width: 116px`); toolbar thêm **429.98px** (8 nút, 38px, gap 4px) và **359.98px** (hai hàng 4 nút).
- Toolbar: nút `--tool-size` 64px / icon 48px / gap 12px (48/32/8 ở ≤ 575px, 38px gap 4px ở ≤ 429px, hai hàng 4 nút ở ≤ 359px). Số phím tắt ở góc trái-trên (`.rxf--tool-key`, nền trắng), badge số lượng ở góc phải-trên (`.rxf--tool-count`, nền `--bk-accent`). Subtools là panel nhỏ hơn ngay trên toolbar, nút `0.8×`. Nút hover `6px 6px` bóng, active mất bóng, `:focus-visible` outline 3px `--hud-outline`.

## 4. Modal / dialog / popup

- Dùng **markup Bootstrap** có sẵn, không tự dựng lớp phủ:

  ```html
  @if (open) {
    <div class="modal-backdrop fade show"></div>
    <div class="modal d-block rxf--<tên>" tabindex="-1" role="dialog" aria-modal="true"
         aria-labelledby="rxf-<tên>-title" (click)="close()">
      <div class="modal-dialog modal-dialog-centered" (click)="$event.stopPropagation()">
        <div class="modal-content">
          <div class="modal-header"> <h5 class="modal-title" id="rxf-<tên>-title">…</h5>
            <button type="button" class="btn-close" aria-label="Close"></button> </div>
          <div class="modal-body">…</div>
          <div class="modal-footer">…</div>
  ```

- Modal xác nhận dùng `role="alertdialog"` kèm `aria-describedby`, **focus vào nút an toàn (Cancel)** khi mở, nút nguy hiểm dùng `.btn-danger`, nút hủy `.btn-light`. Dùng lại `<app-confirm-modal>` thay vì làm cái mới.
- Modal danh sách dùng `modal-lg modal-dialog-centered modal-dialog-scrollable`. Tab bar: nút tab nền xanh ngọc (`--bk-secondary`), tab đang chọn nền san hô (`--bk-primary`) và hạ xuống `2px`; panel cao cố định `min(55vh, 440px)` để dialog không đổi kích thước giữa các tab.
- Đóng bằng: nút `×`, bấm nền, và **Escape** (`@HostListener('document:keydown.escape')`, chỉ khi đang mở). Khi dialog mở, **tắt phím tắt** của game (`ui.shortcutsEnabled()`).
- Không dùng `window.alert/confirm`.
- Hiệu ứng thẻ: hover `translate(-2px,-2px)` + bóng `6px 6px`; active `translate(4px,4px)` + bỏ bóng; chọn thẻ thì nhãn `--bk-accent`, ảnh `--bk-success`; focus `outline: 3px solid hsl(var(--bk-info))`, `outline-offset: 2px`.
- Dialog **không** làm dừng game (RXF-010).

## 5. Thứ tự lớp (`z-index`)

Giữ đúng thang này, không chọn số khác:

| Lớp | z-index |
|---|---|
| Toolbar, ghi chú thu hoạch (`.rxf--warehouse-gains`) | 1030 |
| HUD: `env-control`, `hud-resources`, `.rxf--storm-warning`, `.rxf--notice` | 1040 |
| Modal Bootstrap (mặc định) | 1050+ |
| Modal của game: `.rxf--confirm`, `.rxf--seed-picker`, `.rxf--warehouse`, `.rxf--inventory`, `.rxf--catalogue` | 1060 |
| Màn hình loading | 1070 |

HUD phải nằm dưới dialog để không che nút đóng.

## 6. Thông báo ngắn và banner

- Notice (`.rxf--notice`) và banner bão: nền `#f6e7c1`, viền 3px `#2a0f24`, chữ `#3d1f1c`, giữa-trên màn hình bằng `left: 50%; transform: translateX(-50%)`, `max-width` theo viewport (`calc(100vw - 24px)`); notice có `pointer-events: none`, banner có nút nên giữ `pointer-events` mặc định.
- Chữ nhấn trong banner: `#b3211f`.
- Ghi chú thu hoạch: nền `--bk-accent`, viền BoldKit, hiện bằng animation `4.4s ease-out` (vào 7%, ra 86%). Có `aria-live="polite"`.

## 7. Khả năng truy cập và giảm chuyển động (bắt buộc)

- Mọi animation/transition có khối `@media (prefers-reduced-motion: reduce)` tắt nó (`animation: none`, `transition: none`, hoặc `steps(1)`; bỏ luôn `transform` ở `:hover`).
- Icon trang trí: `alt=""` và `aria-hidden="true"`. Nút chỉ có icon: `aria-label` và `title`. Thanh tiến trình: `role="progressbar"`. Số tiền: tên truy cập có số đầy đủ.
- Tab: `role="tablist"` / `tab` / `tabpanel`, `aria-selected`, `aria-controls`, `tabindex` 0 cho tab đang chọn, -1 cho các tab còn lại, mũi tên di chuyển giữa tab.
- Có `:focus-visible` rõ ràng cho mọi phần tử bấm được.

## 8. Quy ước mã

- Lớp CSS dùng tiền tố `rxf--` (HUD cũ `env-control__*` giữ nguyên, không đổi tên). SCSS riêng của component, import partial bằng `@use '../../../styles/...'` (xem `seed-picker-modal`, `warehouse`).
- Component NgModule, `standalone: false`, `ChangeDetectionStrategy.Eager`, template dùng `@if` / `@for` có `track`.
- HUD **chỉ hiển thị**: nhận dữ liệu qua `@Input`, không tự đổi state (xem `PlayerHudState`).
- Sửa style xong, chạy lại `npx ng test --watch=false --browsers=ChromeHeadless` nếu có đụng spec, và kiểm tra trên màn rộng, ≤ 767px và ≤ 575px.
