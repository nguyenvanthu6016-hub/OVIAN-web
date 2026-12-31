# Nhận đơn hàng web vào Google Sheet

Khách đặt hàng trên form của website OVIAN. Máy chủ website tính lại giá, tồn kho, mã giảm giá và phí giao, rồi gửi đơn tới **Google Apps Script** (miễn phí). Script ghi đơn thành **một dòng** trong Google Sheet của anh/chị. Khách không thấy Google Form hay Google Sheet.

Mã script: [`integrations/google-sheets/Code.gs`](../integrations/google-sheets/Code.gs).

## Cài đặt (khoảng 10 phút, làm một lần)

1. **Tạo Google Sheet mới** bằng tài khoản Google của cửa hàng, đặt tên ví dụ `OVIAN – Đơn hàng web`.
2. Trong Sheet: **Tiện ích mở rộng → Apps Script**. Xoá đoạn mã mẫu, dán **toàn bộ** nội dung file `Code.gs`, bấm **Lưu** (biểu tượng đĩa).
3. **Đặt mã bí mật:** bên trái chọn **Cài đặt dự án** (bánh răng) → kéo xuống **Thuộc tính tập lệnh** → **Thêm thuộc tính tập lệnh**:
   | Thuộc tính | Giá trị |
   |---|---|
   | `OVIAN_SECRET` | Giá trị của dòng `GOOGLE_SHEETS_SECRET=` trong file `.env.local` của website (copy phần sau dấu `=`) |
   | `NOTIFY_EMAIL` | *(không bắt buộc)* email nhận thông báo khi có đơn mới |

   Bấm **Lưu thuộc tính tập lệnh**. Không gửi mã bí mật qua chat hay email.
4. **Chạy cài đặt một lần:** quay lại **Trình chỉnh sửa** (biểu tượng `< >`), ở thanh trên chọn hàm **`setup`** → bấm **Chạy**.
   - Google sẽ xin quyền. Vì đây là script của chính anh/chị, nếu thấy cảnh báo "Google chưa xác minh ứng dụng này": bấm **Nâng cao → Đi tới … (không an toàn)** → **Cho phép**.
   - Sheet sẽ có trang tính **"Đơn hàng"** với dòng tiêu đề màu xanh.
5. **Triển khai thành Web App:** góc trên bên phải **Triển khai → Tùy chọn triển khai mới** → biểu tượng bánh răng → **Ứng dụng web**:
   - **Thực thi với tư cách:** Tôi (email của anh/chị)
   - **Người có quyền truy cập:** **Bất kỳ ai**. Cần như vậy để máy chủ website gọi được. Không có mã bí mật thì không ai đọc hay ghi được đơn.
   - Bấm **Triển khai**, rồi copy **URL ứng dụng web** (kết thúc bằng `/exec`).
6. **Kiểm tra:** mở URL đó trên trình duyệt. Thấy `{"ok":true,"service":"ovian-orders"}` là đúng.
7. **Gửi URL `/exec`** cho người quản trị website để điền vào `GOOGLE_SHEETS_WEBAPP_URL`. Sau khi đặt thử 1 đơn thành công thì mới bật `ORDERS_ENABLED=true`.

## Mỗi đơn hàng trong Sheet (30 cột)

Hàm `setup` tạo sẵn tiêu đề, màu, ghi chú, định dạng ngày/tiền và độ rộng cột. Rê chuột lên tiêu đề có tam giác nhỏ ở góc để xem ghi chú.
- **Nền vàng nhạt:** cột anh/chị tự điền.
- **Nền xanh nhạt:** website tự ghi, không cần sửa.

| # | Cột | Ai điền | Khách thấy khi tra cứu? |
|---|---|---|---|
| 1 | Thời gian | Website | Có (ngày đặt) |
| 2 | Mã đơn (`OV00001`, tăng dần) | Website | Có |
| 3 | **Trạng thái**: Mới / Đã xác nhận / Đang giao / Sẵn sàng nhận / Hoàn tất / Đã huỷ | Tự chạy theo Sapo; anh/chị sửa được | **Có** |
| 4 | **Đã thu tiền** (ô tích) | Tự tích khi Sapo ghi đã thu đủ; anh/chị sửa được | Có (Đã/Chưa thanh toán) |
| 5 | **Đơn vị vận chuyển**: chọn SPX, GHN, GHTK, Viettel Post, J&T Express, Ninja Van, VNPost, Ahamove, Grab/Be, Tự giao, Khác, hoặc gõ tên khác | Tự điền theo Sapo | **Có** |
| 6 | **Mã vận đơn** | Tự điền theo Sapo | **Có** |
| 7 | Ngày giao (ngày gửi cho bên vận chuyển) | Anh/chị | Không |
| 8 | Ngày khách nhận | Anh/chị | Không |
| 9 | Phí ship thực tế (OVIAN trả bên vận chuyển) | Anh/chị | Không |
| 10 | Người xử lý | Anh/chị | Không |
| 11 | **Đã trừ tồn kho Sapo** (ô tích) | Anh/chị | Không |
| 12 | Lý do huỷ / hoàn | Anh/chị; tự ghi "Huỷ trên Sapo" hoặc "Hàng hoàn về" nếu đang trống | Không |
| 13–15 | Họ tên, Số điện thoại (giữ số 0 đầu), Email | Website | Chỉ số điện thoại, đã che bớt |
| 16–17 | Cách nhận, Thanh toán (hiện luôn là Giao tận nhà, COD) | Website | Có |
| 18–20 | Tỉnh/Thành, Phường/Xã, Số nhà, đường (trống nếu nhận tại cửa hàng) | Website | Chỉ tỉnh/thành |
| 21 | Ghi chú của khách | Website | Không |
| 22 | Sản phẩm: mỗi món một dòng, ví dụ `2 × Pin 3A (6 Viên) [SKU] = 48.000 ₫` | Website | Có |
| 23–27 | Tạm tính, Mã giảm giá, Giảm giá, Phí giao (khách trả), Tổng cộng | Website (máy chủ tính) | Có |
| 28 | **Ghi chú nội bộ** | Anh/chị | Không |
| 29–30 | *(ẩn)* Mã phiên, Dữ liệu gốc | Website | **Không sửa, không xoá.** Hai cột này chống tạo trùng đơn và phục vụ trang tra cứu. |

Gợi ý quy trình một đơn giao tận nhà (cho đơn **không** nằm trong Sapo; đơn web vào Sapo thì các cột ở bước 1, 3, 4 tự chạy):
1. Gọi xác nhận, chọn **Đã xác nhận**, ghi **Người xử lý**.
2. Trừ tồn kho trong Sapo, tích **Đã trừ tồn kho Sapo**.
3. Gửi hàng: chọn **Đơn vị vận chuyển**, nhập **Mã vận đơn**, **Ngày giao**, **Phí ship thực tế**, chọn **Đang giao**. Khách tra cứu sẽ thấy mã vận đơn.
4. Khách nhận và trả tiền: nhập **Ngày khách nhận**, tích **Đã thu tiền**, chọn **Hoàn tất**.
5. Nếu huỷ hoặc khách không nhận: chọn **Đã huỷ**, ghi **Lý do huỷ / hoàn**, cộng lại tồn kho trong Sapo nếu đã trừ.

## Trang tính "Chặn"

Hàm `setup` tạo thêm trang tính **"Chặn"**. Nếu Sheet **đã có đơn hàng** thì `setup` sẽ từ chối chạy — lúc đó chạy hàm **`taoTrangChan`** để tạo riêng trang này (xem mục "Cập nhật mã script" bên dưới). Thêm số điện thoại vào cột A để website từ chối mọi đơn mới từ số đó; xoá dòng để bỏ chặn. Website cũng tự giới hạn **3 đơn/24 giờ cho mỗi số điện thoại**. Chi tiết: [ANTI_SPAM.vi.md](ANTI_SPAM.vi.md).

## Cập nhật mã script (khi Sheet đang chạy thật)

> Bản `2026-12-31` thêm lệnh `status`: website cập nhật **Trạng thái**, **Đơn vị vận chuyển**, **Mã
> vận đơn** và **Đã thu tiền** theo Sapo, 5 phút một lần (xem OWNER_GUIDE, mục "Tình trạng đơn tự
> chạy theo Sapo"). Chưa cập nhật thì mọi thứ khác vẫn chạy, chỉ là các cột này phải điền tay.
> Không phải chạy hàm nào.
>
> Bản `2026-12-28` thêm lệnh `sapo`: website ghi kết quả đưa đơn sang Sapo vào cột **Ghi chú nội
> bộ** (ví dụ `Sapo: đã vào, đơn #17200`, hoặc `Sapo: CHƯA VÀO SAPO, cần nhập tay`). Chưa cập nhật
> thì đơn vẫn vào Sheet và Sapo bình thường, chỉ thiếu dòng ghi chú này. Đã chạy bước 3 và 4 ở lần
> trước thì lần này bỏ qua.
>
> Bản `2026-12-09` có hai thay đổi:
> - thêm lệnh `list` — trang **Tra cứu đơn hàng** dùng nó để tìm đơn theo số điện thoại. Chưa
>   cập nhật thì trang đó báo "tạm thời chưa dùng được"; mọi thứ khác, kể cả việc nhận đơn mới,
>   vẫn chạy bình thường;
> - thêm **SPX** vào ô chọn "Đơn vị vận chuyển" (xem bước 4 bên dưới).

> **Quan trọng nhất:** phải **cập nhật bản triển khai đang có**, không được bấm "Tùy chọn
> triển khai mới". Tạo bản mới sẽ sinh ra một URL `/exec` khác, website vẫn trỏ vào URL cũ,
> và **đơn hàng sẽ lặng lẽ không vào Sheet nữa** trong khi quảng cáo vẫn chạy.

1. Mở Google Sheet đơn hàng → **Tiện ích mở rộng → Apps Script**.
2. Chọn hết mã cũ trong `Code.gs` (Ctrl+A) → xoá → dán toàn bộ nội dung mới từ
   `integrations/google-sheets/Code.gs` → **Lưu** (biểu tượng đĩa mềm).
3. Tạo trang tính "Chặn": ở thanh công cụ phía trên, chọn hàm **`taoTrangChan`** trong ô danh
   sách rồi bấm **Chạy**. Lần đầu Google sẽ hỏi cấp quyền — chọn tài khoản, bấm **Nâng cao →
   Đi tới (không an toàn)** → **Cho phép**. Đây là script của chính anh/chị nên an toàn.
   Quay lại Sheet sẽ thấy trang tính **"Chặn"** mới.
4. Cập nhật ô chọn **"Đơn vị vận chuyển"** cho các đơn **đã có**: chọn hàm
   **`capNhatDonViVanChuyen`** rồi bấm **Chạy**. Cần bước này vì ô chọn được gắn cho từng dòng
   lúc đơn được ghi vào, nên một đơn vị vận chuyển mới (lần này là **SPX**) chỉ tự có ở đơn mới;
   đơn cũ vẫn giữ danh sách của ngày chúng được tạo. Hàm không đổi giá trị đang có trong ô, chỉ
   đổi danh sách để chọn. Bỏ qua bước này cũng không sao — đơn mới vẫn có SPX, chỉ là đơn cũ thì
   phải gõ tay.
5. **Triển khai → Quản lý các bản triển khai** → bấm biểu tượng **bút chì** (Chỉnh sửa) →
   mục **Phiên bản** chọn **Phiên bản mới** → **Triển khai**.
6. **Kiểm tra ngay:** mở URL `/exec` trên trình duyệt. Phải thấy đủ bốn phần:

   ```
   {"ok":true,"service":"ovian-orders","version":"2026-12-31","blocklist":true}
   ```

   - `version` đúng ngày của bản mã mới → đã triển khai đúng bản.
   - `blocklist: true` → trang tính "Chặn" đã tạo xong (bước 3).
   - Nếu `blocklist: false` → quay lại bước 3, chưa chạy `taoTrangChan`.
   - Nếu không thấy `version` → vẫn đang chạy mã cũ, bản triển khai chưa được cập nhật.
   Nếu thấy trang đăng nhập Google thì mục "Người có quyền truy cập" đã bị đổi — sửa lại thành
   **Bất kỳ ai** trong cùng màn hình Quản lý các bản triển khai.
7. **Đặt thử một đơn thật** trên website, xem nó có vào Sheet không, rồi xoá dòng đó đi.

### Sau khi cập nhật, Sheet có thêm gì

- **Chặn tối đa 3 đơn / 1 số điện thoại / 24 giờ.** Đổi số này bằng thuộc tính
  `MAX_ORDERS_PER_PHONE_DAY` (đặt `0` để tắt).
- **Trang tính "Chặn"**: thêm số điện thoại vào cột A là website từ chối mọi đơn mới từ số đó.
  Xoá dòng để bỏ chặn.
- Dòng sản phẩm mua thêm trong đơn có ghi chú **"(ưu đãi thêm -40%)"** để phân biệt với hàng
  khách tự chọn.

## Lưu ý khi vận hành

- **Không đổi tên** trang tính "Đơn hàng", **không đổi** dòng tiêu đề và thứ tự cột. Muốn thêm cột riêng thì thêm **ở bên phải** cột ẩn cuối cùng, hoặc dùng trang tính khác. Chỉ chạy `setup` khi Sheet còn trống (nếu đã có đơn, script sẽ từ chối chạy lại).
- **Đơn web tự vào Sapo** sau khi vào Sheet, đừng nhập tay lần nữa. Chỉ nhập tay khi cột "Ghi chú nội bộ" ghi `CHƯA VÀO SAPO`. Tồn kho được Sapo xử lý như mọi đơn khác trong Sapo.
- Muốn **ẩn một sản phẩm khỏi website**: gắn tag `an-web` cho sản phẩm đó trong Sapo.
- **Sửa mã script** sau này: dán mã mới → Lưu → **Triển khai → Quản lý các bản triển khai → Chỉnh sửa (bút chì) → Phiên bản: Phiên bản mới → Triển khai**. Làm vậy URL `/exec` giữ nguyên. Nếu tạo "Triển khai mới" thì URL sẽ đổi.
- **Nếu mã bí mật bị lộ:** tạo mã mới, đổi ở **cả hai nơi** (`OVIAN_SECRET` trong Apps Script và `GOOGLE_SHEETS_SECRET` trên máy chủ), rồi khởi động lại website.
- Giới hạn miễn phí của Google (tài khoản thường) dư cho cửa hàng nhỏ. Email thông báo bị giới hạn khoảng 100 email/ngày.
- Dữ liệu khách (tên, số điện thoại, địa chỉ) nằm trong Google Drive của anh/chị. Chỉ chia sẻ Sheet cho người cần xử lý đơn.

## Khi có sự cố

| Hiện tượng | Kiểm tra |
|---|---|
| Website báo "Đặt hàng trực tuyến đang tạm tắt" | `ORDERS_ENABLED` chưa là `true`, hoặc thiếu URL / mã bí mật trên máy chủ |
| Khách thấy "chưa xác nhận được kết quả" | Script trả lời chậm. Xem Sheet: đơn có thể đã có. Khách bấm "Kiểm tra lại" sẽ ra đúng đơn, không tạo trùng. |
| Mở URL `/exec` thấy trang đăng nhập Google | Mục "Người có quyền truy cập" chưa là **Bất kỳ ai**. Sửa trong Quản lý các bản triển khai. |
| Đơn không vào Sheet, nhật ký máy chủ có `unauthorized` | `OVIAN_SECRET` và `GOOGLE_SHEETS_SECRET` không giống nhau |
| Lỗi "Chưa có trang tính Đơn hàng" | Chưa chạy hàm `setup`, hoặc trang tính đã bị đổi tên |
