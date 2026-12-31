# Hướng dẫn vận hành website OVIAN

Tài liệu cho chủ cửa hàng. Chi tiết kỹ thuật xem `README.md` và `ARCHITECTURE.md`.

## 1. Website lấy dữ liệu từ đâu

| Dữ liệu | Quản lý ở |
|---|---|
| Sản phẩm, biến thể (màu, cỡ), giá, giá khuyến mãi, tồn kho, danh mục | **Sapo** |
| Đơn hàng, trạng thái đơn | **Sapo** |
| Tên/mô tả tiếng Anh, thông số, sản phẩm dùng cùng | **Sanity** (tài liệu "Nội dung sản phẩm", liên kết bằng ID Sapo) |
| Trang chủ, bộ sưu tập, nhật ký, chính sách, câu hỏi thường gặp | **Sanity** |
| Địa chỉ, giờ mở cửa cửa hàng nhận hàng | **Sanity** (tài liệu "Cửa hàng" + "Cài đặt chung") |
| Phí giao hàng theo tỉnh | **Sanity** (tài liệu "Phí giao hàng") |

## 2. Chế độ Mẫu và chế độ Thật

- **Mẫu (mặc định):** sản phẩm, giá, đơn hàng đều là dữ liệu mô phỏng. Thanh trên cùng ghi rõ "chế độ mẫu". Không có đơn thật nào được tạo.
- **Thật:** đặt `COMMERCE_MODE=live` trong file môi trường của máy chủ, khởi động lại. Nội dung các trang (giới thiệu, chính sách, phí giao hàng) nằm trong mã nguồn, mục 7 bên dưới.
- Ở chế độ Thật, nút **Đặt hàng** bị khoá cho tới khi đặt `ORDERS_ENABLED=true` và đã cấu hình Google Sheet (mục 5). Chỉ bật sau khi đã đặt thử 1 đơn thành công.

## 3. Kết nối Sapo

1. Trong Sapo: Cấu hình → Ứng dụng → tạo ứng dụng riêng (private app) với quyền đọc sản phẩm, đọc/ghi đơn hàng, đọc khuyến mãi.
2. Đưa thông tin cho người quản trị máy chủ để điền vào file môi trường (không gửi qua chat công khai, không đưa vào Git):
   `SAPO_STORE_DOMAIN`, và `SAPO_ACCESS_TOKEN` **hoặc** `SAPO_API_KEY` + `SAPO_API_SECRET`.
3. Tạo webhook sản phẩm (products/create, products/update, products/delete) trỏ về `https://<tên-miền>/api/webhooks/sapo` để website cập nhật ngay khi sửa sản phẩm.

## 4. Quản lý sản phẩm

- Tạo/sửa sản phẩm trong Sapo như bình thường. Sản phẩm **đang hoạt động** trong Sapo, có ít nhất một phiên bản và **không** gắn tag `an-web` sẽ tự lên website (tối đa ~5 phút).
- **Không gian (danh mục):** dùng danh mục (collection) trong Sapo. Danh mục con đặt alias dạng `cha--con`, ví dụ `bep--bao-quan` nằm trong `bep`.
- **Bộ lọc:** gắn tag sản phẩm dạng `material:go`, `color:xanh`… (xem danh sách trong `src/lib/commerce/facets.ts`).
- **Giá khuyến mãi:** điền "Giá so sánh" (compare at price) lớn hơn giá bán; website tự hiện nhãn "Giảm …%".
- **Tồn kho:** cập nhật trong Sapo. Website luôn kiểm tra lại tồn kho và giá ngay trước khi đặt hàng.
- **Tiếng Anh:** tạo "Nội dung sản phẩm" trong Sanity với ID sản phẩm Sapo. Nếu chưa có, trang tiếng Anh hiện nội dung tiếng Việt kèm ghi chú, và không được lập chỉ mục tiếng Anh trên Google.

## 5. Xử lý đơn hàng

OVIAN không dùng gói website của Sapo. **Đơn từ website được ghi vào Google Sheet** của cửa hàng, mỗi đơn một dòng. Cách cài đặt và ý nghĩa từng cột xem [GOOGLE_SHEETS_ORDERS.vi.md](GOOGLE_SHEETS_ORDERS.vi.md).

Website **chỉ có giao tận nhà, thanh toán tiền mặt khi nhận hàng (COD)**. Lựa chọn "Nhận tại cửa hàng" đã tắt từ 12/11/2026. Muốn bật lại: đặt `STORE_PICKUP_ENABLED=true` trên máy chủ rồi khởi động lại; không cần sửa code.

- Cột **Trạng thái** tự chạy theo Sapo (xem bên dưới), vẫn sửa tay được (Mới → Đã xác nhận → Đang giao / Sẵn sàng nhận → Hoàn tất / Đã huỷ). Khách tra cứu đơn bằng **mã đơn + số điện thoại** sẽ thấy trạng thái này.
- Tích **Đã thu tiền** khi đã nhận tiền thật.
- Gọi xác nhận theo số điện thoại trên đơn.
- **Đơn tự vào Sapo**, xem mục ngay dưới. Đừng nhập tay lại.
- Muốn ẩn sản phẩm khỏi website: gắn tag `an-web` trong Sapo.

### Đơn web tự vào Sapo

Khách đặt xong, đơn vào Google Sheet trước, vài giây sau website tạo đơn đó trong Sapo với đủ tên, số điện thoại, địa chỉ, sản phẩm, giảm giá và phí ship. Khách không phải chờ bước này.

- Trong Sapo, đơn mang nguồn `ovian-web` và nhãn là mã đơn web (ví dụ `OV00050`). Tìm mã này trong Sapo là ra đơn.
- Website **không tạo vận đơn**.
- Cột **Ghi chú nội bộ** trong Sheet cho biết kết quả:
  - `Sapo: đã vào, đơn #…`: xong.
  - `… kiểm tra lại phường/xã`: khách gõ phường không có trong danh sách. Đơn có thêm nhãn `kiem-tra-dia-chi`; sửa phường trong Sapo trước khi giao.
  - `CHƯA VÀO SAPO, cần nhập tay`: Sapo lỗi. Website đã thử lại trong khoảng 4 phút và sẽ **không** tự gửi nữa, nên cứ nhập tay.
  - `CHƯA RÕ ĐÃ VÀO SAPO CHƯA`: tìm mã đơn trong Sapo trước, không có mới nhập.
  - Không có dòng `Sapo:` nào sau 10 phút: website có thể vừa khởi động lại đúng lúc đó. Cũng tìm trong Sapo trước rồi mới nhập.
- **Tắt tính năng:** đặt `SAPO_MIRROR_ORDERS=false` trên máy chủ rồi khởi động lại. Đơn vẫn vào Sheet như cũ.

### Tình trạng đơn tự chạy theo Sapo

Cứ 5 phút website đọc các đơn web trong Sapo và cập nhật Sheet. Trang tra cứu đọc từ Sheet nên khách thấy theo ngay.

| Trên Sapo | Trạng thái trong Sheet |
|---|---|
| Chưa tạo vận đơn | Mới |
| Đã tạo vận đơn | Đã xác nhận |
| Bưu tá đã lấy, đang giao, giao lại, đang hoàn | Đang giao |
| Giao thành công | Hoàn tất |
| Đơn bị huỷ, hoặc hàng đã hoàn về | Đã huỷ (kèm lý do) |

- **Đơn vị vận chuyển** và **Mã vận đơn** cũng tự điền. **Đã thu tiền** tự tích khi đơn đã giao và Sapo ghi thu đủ.
- Đơn anh/chị tự chọn **Đã huỷ** trong Sheet thì giữ nguyên. Trạng thái không bao giờ bị kéo lùi, ô đã tích không bị bỏ tích.
- Chỉ một chiều từ Sapo sang Sheet: huỷ trong Sheet **không** huỷ đơn trên Sapo.
- Phải huỷ đơn rồi tạo lại trong Sapo: gắn nhãn `ovian-web` và mã đơn (`OV…`) cho đơn mới, nếu không Sheet sẽ ghi "Đã huỷ".
- Cần `Code.gs` bản `2026-12-31` trở lên. **Tắt:** đặt `SAPO_SYNC_STATUS=false` trên máy chủ rồi khởi động lại.

## 5b. Chống bot spam đơn

Phần này nằm trong Google Apps Script của Sheet đơn hàng, **không phải trong website**. Nó chỉ
chạy sau khi anh/chị dán mã mới và triển khai lại.

Khi đã chạy, Sheet sẽ:

- Từ chối quá **3 đơn từ cùng một số điện thoại trong 24 giờ**.
- Có trang tính **"Chặn"**: thêm số điện thoại vào cột A là chặn hẳn số đó.

Các bước dán mã và triển khai lại: [GOOGLE_SHEETS_ORDERS.vi.md, mục "Cập nhật mã script"](GOOGLE_SHEETS_ORDERS.vi.md).
Trong đó có một cảnh báo phải đọc: **đừng bấm "Tùy chọn triển khai mới"**, vì URL sẽ đổi và đơn
hàng ngừng vào Sheet mà không báo lỗi gì.

## 5c. Ảnh phòng trên sơ đồ trang chủ

Mỗi ô phòng trên sơ đồ mặt bằng đang vẽ sẵn đồ đạc theo kiểu bản vẽ (giường, sofa, bếp, bồn tắm, bàn làm việc). Muốn thay bằng **ảnh chụp phòng thật**: vào Sapo → danh mục phòng đó → tải ảnh đại diện cho danh mục. Website tự dùng ảnh đó, không cần sửa code.

Ảnh nên chụp ngang (khổ 3:2), rộng tối thiểu 1200px, sáng và ít chi tiết rối ở góc trên bên trái, vì tên phòng nằm ở đó. Không dùng ảnh quảng cáo có chữ.

## 5d. Đo lường quảng cáo Facebook

Website đã có sẵn Meta Pixel; chỉ cần dán Pixel ID vào biến `NEXT_PUBLIC_FACEBOOK_PIXEL_ID` rồi deploy lại. Các sự kiện xem trang, thêm giỏ, vào thanh toán và **đặt hàng kèm số tiền** đều được gửi tự động. Xem [FACEBOOK_PIXEL.vi.md](FACEBOOK_PIXEL.vi.md).

## 6. Đổi phí giao hàng

**Đang chạy:** đồng giá **5.000 ₫ toàn quốc**, đơn từ 300.000 ₫ miễn phí. Ở trang thanh toán, khách thấy phí vùng (10.000 ₫ hoặc 15.000 ₫) bị gạch và chỉ trả 5.000 ₫.

Muốn **tắt ưu đãi**: trong `src/lib/cms/ovian-content.ts`, đổi `promoFee: 5_000` thành `promoFee: null`. Khách sẽ trả lại phí vùng và không còn giá gạch. Muốn đổi mức: sửa con số đó.

Biểu phí vùng (giá bị gạch) và mức đồng giá đều được ghi trên trang Chính sách giao hàng, nên giá gạch là giá có thật chứ không phải giá bịa.

Sanity → "Phí giao hàng" → thêm vùng, chọn mã tỉnh (danh sách trong `docs/SHIPPING.md`), điền phí và mức miễn phí. Có hiệu lực sau khoảng 1 phút. Tỉnh không thuộc vùng nào sẽ **không giao được** trừ khi bật "Giao tới tỉnh không có trong danh sách".

## 5e. Mô tả sản phẩm tự chia thành mục xổ

Mô tả dài được web tự chia thành các mục đóng/mở. Khách thấy đoạn mở đầu, muốn xem chi tiết thì
bấm vào từng mục.

**Web nhận ra đề mục theo ba cách, không cần anh/chị đổi cách viết:**

1. Dòng kết thúc bằng dấu hai chấm — `Thông số cơ bản:`
2. Dòng VIẾT HOA TOÀN BỘ — `✨ ĐẶC ĐIỂM NỔI BẬT`
3. Dòng Viết Hoa Đầu Mỗi Từ — `💤 Thiết Kế Hoàn Hảo`

Emoji đứng trước không ảnh hưởng gì.

Nếu một mô tả **không có đề mục nào** trong ba kiểu trên, web lấy các dòng ngắn có emoji làm đề
mục — `🌳 Chất liệu`, `📏 Kích thước`. Nhờ vậy gần như mọi sản phẩm đều chia được.

**Web không sửa, không bỏ, không đảo chữ nào anh/chị viết** — chỉ nhóm lại. Có bài test kiểm tra
điều này trên toàn bộ mô tả thật của 51 sản phẩm.

### Hai sản phẩm hiện chưa chia được

- **Đèn ngủ chất liệu Acrylic** — mô tả trong Sapo chỉ là dòng chữ "Điều chỉnh mức sáng" lặp lại
  rất nhiều lần. Đây là lỗi nội dung trong Sapo, cần viết lại mô tả.
- **Máy xông tinh dầu** — mô tả là một danh sách `- Thương hiệu: ...`, `- Model: ...` phẳng,
  không có đề mục nào. Vẫn hiện bình thường, chỉ là không chia mục.

## 5f. Biểu tượng phòng trên sơ đồ trang chủ

Các hình trong ô phòng được vẽ lại ngày 26/11/2026 theo **góc nhìn ngang** (giường, bếp, sofa, bàn làm việc, bồn rửa, ghế băng) thay cho kiểu nhìn từ trên xuống — kiểu cũ bắt người xem phải đoán. Muốn thay bằng ảnh thật: đặt **ảnh đại diện cho nhóm sản phẩm (collection)** trong Sapo, website sẽ tự ưu tiên ảnh đó. Ảnh cần sạch, không có chữ quảng cáo.

## 6b. Ưu đãi thêm ở trang thanh toán (upsale)

Khi khách đang điền thông tin đặt hàng, website gợi ý thêm **một sản phẩm nữa**. Nếu khách đồng ý:

- sản phẩm đó được **giảm 40%** so với giá gốc, thay vì 30% như bình thường;
- **cả đơn được miễn phí giao hàng**, kể cả khi chưa đạt 300.000 ₫.

Mỗi đơn chỉ có **một** ưu đãi. Một nửa số lần, website mời lấy **2 cái** cùng sản phẩm đó (cả 2 đều giảm 40%); nửa còn lại mời lấy **1 cái**.

**Sản phẩm nào được gợi ý.** Ưu tiên sản phẩm **cùng danh mục** với món khách đang mua. Phải còn hàng, đang giảm giá, và **giá gốc từ 100.000 ₫ trở lên** — món rẻ hơn không được gợi ý, vì giảm 40% cộng miễn phí ship thì không còn lãi. Nếu danh mục đó không có món nào đủ điều kiện, website mới tìm trong toàn bộ cửa hàng.

**Tiền.** Mỗi đơn có upsale, anh/chị mất thêm 10% giá gốc của món đó cộng tiền ship. Đổi lại là một món bán được mà lẽ ra không bán được. Nên theo dõi vài tuần rồi quyết định giữ hay bỏ.

**Tắt hoàn toàn:** thêm biến môi trường `UPSELL_ENABLED` = `false` trong Hostinger rồi deploy lại. Không cần sửa mã.

**Nếu ưu đãi không hiện:** mở `ovianvietnam.com/api/checkout/upsell` không xem được bằng tay, nhưng khi báo tôi, tôi đọc được lý do website trả về — `disabled` (đã tắt bằng biến môi trường), `no-candidates` (không sản phẩm nào đủ điều kiện), `cart-unknown` (không đọc được giỏ hàng). Nhờ vậy không phải đoán mò rồi deploy lại nhiều lần.

**Đổi mức giảm hoặc giá sàn:** sửa `UPSELL_DISCOUNT` và `UPSELL_MIN_COMPARE_AT` trong `src/lib/checkout/upsell.ts`.

**Trong Google Sheet**, dòng hàng của món upsale có ghi `(ưu đãi thêm -40%)` để anh/chị biết vì sao giá dòng đó thấp hơn bình thường. Phần này cần **deploy lại `Code.gs`** mới hiện.

**Giá luôn do máy chủ tính.** Trình duyệt chỉ nói "khách đồng ý lấy ưu đãi này"; số tiền thì máy chủ đọc lại giá Sapo rồi tự tính. Khách không thể sửa giá, không thể tự nhận ưu đãi cho món khác, và ưu đãi hết hạn sau 6 tiếng.

## 6c. Chăm sóc khách hàng: Zalo và Messenger

Nút "Hỗ trợ" nổi ở góc phải dưới, trên mọi trang. Bấm vào xổ ra hai lựa chọn: **Nhắn qua
Messenger** và **Nhắn Zalo 0909651935**. Trang thanh toán, trang tra cứu đơn và trang sau khi
đặt hàng cũng có cả hai.

### Vì sao không nhúng khung chat thẳng vào web

Khung chat Messenger nhúng trong trang (**Customer Chat Plugin**) đã bị **Meta tắt từ 9/5/2024**.
Tài liệu chính thức của Meta giờ không còn mô tả nó nữa, chỉ còn liên kết `m.me`. Code cũ kiểu
`customerchat.js` dán vào web cũng không hiện gì. Nếu ai đó chỉ anh/chị dán đoạn code như vậy,
hãy xem ngày của bài hướng dẫn đó.

Vậy nên khách bấm Messenger sẽ mở **app Messenger** (trên điện thoại) hoặc **messenger.com**
(trên máy tính), vào thẳng hộp thư fanpage.

### Đổi fanpage

Mã trang nằm ở `messengerPageId` trong `src/lib/cms/ovian-content.ts`, hiện là
`61558891335204` — chính là con số trong link Facebook của OVIAN. Đổi mã là đổi fanpage nhận tin.

### Hai điều nên biết

**Nút này không thêm JavaScript nào.** Nó chỉ là một liên kết, không nạp mã của Facebook, không
ảnh hưởng tốc độ và không ảnh hưởng Meta Pixel.

**Bảng xổ không tự đóng khi bấm ra chỗ khác** — phải bấm lại vào nút "Hỗ trợ". Đây là cái giá
của việc không dùng JavaScript. Bảng nhỏ, nằm sát góc, che rất ít. Muốn nó tự đóng thì phải thêm
JavaScript, báo người làm web.

### Giờ hỗ trợ

Web **không** ghi giờ làm việc vì chủ shop chưa cho biết. Khách nhắn lúc nửa đêm vẫn tưởng được
trả lời ngay. Nếu anh/chị cho giờ cụ thể, nên ghi vào.

## 6d. Đánh giá sản phẩm lấy từ Shopee

Sapo không có chỗ chứa đánh giá, và API đánh giá của Shopee thì chưa được duyệt. Nên hiện
tại đánh giá trên web được **chép tay từ ảnh chụp màn hình Shopee** vào các file trong thư mục
`content/reviews/`, mỗi sản phẩm một file.

### Thêm đánh giá cho một sản phẩm mới

1. Chụp màn hình phần đánh giá trên Shopee, **phải thấy tên sản phẩm** hoặc nói rõ sản phẩm nào.
2. Gửi cho người làm web. File mới sẽ được tạo trong `content/reviews/`, đặt tên đúng bằng mã
   sản phẩm trên web (phần cuối đường dẫn, ví dụ `.../products/man-ngu-co-cua-1-be-...`).
3. Deploy. Đánh giá hiện ngay trên trang sản phẩm đó.

Sản phẩm không có file thì mục đánh giá vẫn hiện câu "Sản phẩm chưa có đánh giá." như cũ.
Không cần làm gì thêm.

### Bốn quy tắc, và lý do

**Chép đúng nguyên văn, giữ cả lỗi chính tả.** Khách viết "Vk ck mình mới sinh em bé" thì web
hiện đúng như vậy. Sửa cho đẹp là tự viết hộ khách, và người đọc nhận ra ngay — một mục đánh giá
mà câu nào cũng tròn trịa thì ai cũng đoán là shop tự gõ.

**Giữ nguyên tên bị che.** `n*****2` để nguyên. Không bịa tên đầy đủ.

**Không ghi mã đơn hàng.** Ảnh chụp từ trang quản lý người bán có mã đơn; đó là số giao dịch
của khách.

**Không xoá đánh giá chê.** Một lời chê thật giữa những lời khen làm cả mục đáng tin hơn hẳn.

### Hai điều web cố tình không làm

**Không khai báo số sao với Google.** Sao vẫn hiện cho khách xem, nhưng phần dữ liệu có cấu trúc
gửi Google thì không có `aggregateRating`. Google có quy định riêng về đánh giá lấy từ sàn khác;
khai báo vào có thể bị phạt cả website.

**Không hiện ảnh khách chụp.** Ảnh và video khách đính kèm không lấy được từ ảnh chụp màn hình.
Khi nào Shopee duyệt API thì mới có — đó là lý do đáng chờ, vì ảnh khách chụp thật bán hàng
tốt hơn mọi câu chữ.

### Nếu một file bị sai

Web không sập. File sai sẽ bị bỏ qua, sản phẩm đó hiện "chưa có đánh giá", và dòng cảnh báo
ghi vào log máy chủ. Các sản phẩm khác không ảnh hưởng.

## 6e. Web nói chuyện được với trợ lý AI

Ngày càng nhiều người hỏi ChatGPT, Gemini… thay vì tự tìm trên Google. Những trợ lý đó đọc web
bằng máy, không bằng mắt. Phần này làm cho chúng đọc đúng.

### Web đang cung cấp những gì

- **`ovianvietnam.com/llms.txt`** — toàn bộ shop trong một trang chữ: liên hệ, danh mục, **giá
  thật của từng sản phẩm**, các trang chính sách. Tự sinh ra từ Sapo nên không bao giờ lỗi thời.
- **Bản Markdown của mọi trang.** Trợ lý nào xin bản gọn thì nhận được bản chữ. Trang sản phẩm
  nặng 191 KB ở dạng web, còn bản chữ chỉ 5 KB — nhẹ hơn 98%. Khách dùng trình duyệt vẫn thấy
  web bình thường, không ảnh hưởng gì.
- **Thông tin doanh nghiệp dạng máy đọc** trên mọi trang: tên pháp nhân, địa chỉ, số điện thoại,
  link Facebook và TikTok. Nhờ vậy trợ lý trả lời "OVIAN ở đâu, gọi số nào" mà không đoán bừa.
- **Giá sản phẩm dạng máy đọc** ngay trên trang chủ, kèm đơn vị tiền và còn hàng hay hết.
- **Sơ đồ trang có ngày sửa thật** của từng sản phẩm, lấy từ Sapo. Máy tìm kiếm biết sản phẩm nào
  vừa đổi mà không phải quét lại cả web.

### Chủ shop cần làm gì

Không cần làm gì thường xuyên. Nhưng hai thứ này nếu có thì tốt hơn:

1. **Mã số thuế / số đăng ký hộ kinh doanh.** Hiện chưa có nên web bỏ trống — không bịa. Khi
   anh/chị đưa, nó sẽ vào cả chân trang lẫn phần máy đọc.
2. **Đường dẫn gian hàng Shopee và TikTok Shop.** Hiện mới có Facebook và TikTok. Thêm Shopee
   giúp trợ lý xác nhận shop trên sàn và web này là cùng một OVIAN.

### Những gì cố tình không làm

**Không đóng dấu ngày "hôm nay" cho mọi trang trong sơ đồ.** Các trang chính sách nằm trong mã
nguồn, không có ngày sửa thật. Khai ngày giả thì máy tìm kiếm quét lại cả web mỗi ngày vô ích,
và lần sau nó không tin nữa. Trang nào không biết ngày thì bỏ trống.

**Bản Markdown không cho lưu đệm (cache).** Web nằm sau CDN — nếu CDN lỡ lưu bản chữ rồi trả cho
khách thật thì khách thấy một đống chữ thô thay vì cửa hàng. Có bài test riêng kiểm tra trình
duyệt luôn nhận đúng bản web.

## 6f. Voucher ở trang thanh toán

Khách đến trang thanh toán là thấy ngay một thẻ ưu đãi, không cần biết mã, bấm một cái là áp dụng.

**Điều kiện hiện tại:** giảm **10%** giá trị đơn, **tối đa 12.000 đ**, đơn **từ 100.000 đ**.
Mã là `GIAM10` — khách không cần gõ, nhưng ai biết mã vẫn gõ được ở trang giỏ hàng.

### Thẻ hiện ba kiểu, tuỳ giỏ hàng

| Giỏ hàng | Khách thấy |
|---|---|
| Từ 100.000 đ | "Dùng ngay, bớt 11.200 đ" — bấm là áp dụng |
| Đã áp dụng | "Đã giảm 11.200 đ" kèm nút bỏ |
| Dưới 100.000 đ | "Mua thêm 44.000 đ nữa để dùng được ưu đãi này" |

Dòng cuối là cố ý: thay vì ẩn ưu đãi đi, web nói cho khách biết còn thiếu bao nhiêu.

### Cộng dồn với ưu đãi mua thêm

Có. Khách nhận ưu đãi mua thêm sẽ được **cả ba**: sản phẩm thêm giảm 40%, miễn phí giao hàng,
và 10% trên toàn đơn. Đây là quyết định của chủ shop ngày 2026-11-27.

Ví dụ thật: đơn 100.000 đ + mua thêm sản phẩm 200.000 đ
→ sản phẩm thêm còn 120.000 đ → tạm tính 220.000 đ
→ giảm 12.000 đ (10% bị chặn ở mức tối đa) → **miễn ship** → tổng **208.000 đ**.

### Đổi điều kiện hoặc tắt hẳn

- **Tắt ngay, không cần deploy:** thêm biến `HOUSE_VOUCHER_ENABLED=false` trong Hostinger.
  Thẻ biến mất, và mã `GIAM10` cũng hết hiệu lực luôn.
- **Đổi phần trăm / mức tối đa / đơn tối thiểu:** sửa trong `src/lib/checkout/voucher.ts`, cần
  deploy. Báo người làm web.

### Điều quan trọng về tiền

Số tiền giảm **luôn do máy chủ tính lại**, không lấy từ trình duyệt. Khách có sửa gì trong trình
duyệt cũng không giảm được nhiều hơn mức trên. Mã và số tiền giảm được ghi vào Google Sheet ở
hai cột **"Mã giảm giá"** và **"Giảm giá"** như mọi mã khác.

## 6g. Lời hứa bán hàng hiện khắp web

Mục tiêu: khách vào tới trang thanh toán rồi thì phải chốt đơn.

### Hiện ở đâu

| Nơi | Nội dung |
|---|---|
| Thanh xanh trên cùng **mọi trang** | Ship 5.000 đ · Miễn ship từ 2 sản phẩm · Giảm thêm 10% ở bước thanh toán |
| **Trang sản phẩm**, ngay dưới nút mua | Năm dòng: ba dòng trên + **Giao trong 1–3 ngày** + **Đổi trả 60 ngày, không cần lý do** |
| **Giỏ hàng**, dưới nút thanh toán | Năm dòng như trên |
| **Trang thanh toán** | Thời gian giao theo miền + khối "Mua ở OVIAN yên tâm" |

Tất cả đọc từ **cùng một chỗ cấu hình** mà máy chủ dùng để tính tiền. Tắt voucher thì dòng
voucher tự biến mất; đổi phí ship, số ngày giao hay số ngày đổi trả thì mọi nơi đổi theo.

Năm dòng này nằm **dưới** hai nút mua chứ không phải trên. Đặt ở trên thì chúng đẩy nút "Mua
ngay" rơi khỏi màn hình điện thoại — lý do để mua chẳng ích gì nếu khách phải cuộn mới thấy
chỗ bấm mua.

### Hai nút mua

- **Mua ngay** (nút xanh đậm): thêm vào giỏ rồi đi **thẳng** tới trang thanh toán. Khách từ
  quảng cáo thường chỉ muốn một món, nên bắt họ mở giỏ xem trước là một bước thừa làm rơi khách.
- **Thêm vào giỏ** (nút viền): như cũ, mở ngăn giỏ hàng để mua tiếp món khác.
- Thanh dính dưới màn hình điện thoại (hiện khi cuộn xuống) dùng **Mua ngay**.

Cả hai đều bắn sự kiện `AddToCart` cho Meta như nhau — "Mua ngay" không làm mất dữ liệu quảng cáo.

### Miễn ship từ 2 sản phẩm

Tính theo **tổng số lượng**, không phải số món khác nhau. Mua 2 cái cùng một món vẫn được.
Sản phẩm mua thêm (upsale) cũng tính, vì nằm cùng kiện hàng.

### Thời gian giao

Mỗi vùng tự khai số ngày ngay cạnh mức phí của vùng đó, trong `src/lib/cms/ovian-content.ts`:

- **Phía Nam**: 1–2 ngày · **Phía Bắc và miền Trung**: 2–3 ngày

Trang sản phẩm chưa biết giao đi đâu nên ghi khoảng rộng nhất, **1–3 ngày**. Trang thanh toán
khi khách đã chọn tỉnh thì ghi đúng con số của miền đó.

### Đổi trả 60 ngày

Số ngày nằm ở `returnDays` trong `src/lib/cms/ovian-content.ts`. Nó xuất hiện ở dòng cam kết
trên trang sản phẩm, ở tên ngăn "Đổi trả 60 ngày", trong nội dung ngăn đó, và ở khối cam kết
trang thanh toán — sửa một chỗ là đổi hết.

**Trang chính sách đổi trả vẫn phải sửa tay** nếu anh/chị đổi số ngày: nó là văn bản, nằm riêng.

## 6h. Ưu đãi mua nhiều (giá rẻ hơn khi mua từ N cái)

Đang chạy: **đèn cắm ngủ 0.3W (SKU `DEN-ST-LN04`) — mua từ 2 cái, mỗi cái 79.000 đ** thay vì
99.000. Chạy liên tục cho tới khi chủ shop bảo dừng.

### Khách thấy gì

| Nơi | Nội dung |
|---|---|
| Trang sản phẩm, ngay dưới giá | Khung viền vàng: "Mua từ 2 cái: 79.000 ₫/cái — tiết kiệm 40.000 ₫" |
| Giỏ hàng và trang thanh toán | Dòng sản phẩm ghi "Đã áp ưu đãi mua nhiều", giá đã là 79.000 |
| Trang thanh toán | Thẻ voucher biến mất, thay bằng câu giải thích |

### Không cộng với voucher

Theo quyết định ngày 30/11/2026: đơn đã hưởng ưu đãi mua nhiều thì **không dùng thêm mã giảm
giá**. Thay vì để khách bấm voucher rồi chẳng thấy gì thay đổi, trang thanh toán ẩn thẻ voucher
đi và ghi rõ: *"Đơn này đang hưởng ưu đãi mua nhiều, nên không cộng thêm mã giảm giá."*

Ví dụ: 2 đèn = **158.000 đ**, miễn ship, khách trả đúng 158.000.

### Thêm, sửa hoặc dừng ưu đãi

Tất cả nằm trong một bảng ở `src/lib/checkout/quantity-breaks.ts`:

```
{ sku: "DEN-ST-LN04", minQuantity: 2, unitPrice: 79_000 },
```

- **Thêm sản phẩm khác**: thêm một dòng, điền đúng SKU trong Sapo.
- **Đổi giá hoặc số lượng**: sửa số trong dòng đó.
- **Dừng**: xoá dòng đó đi.

Ba việc này đều **cần deploy**. Báo người làm web.

### Hai điều đã tính sẵn

**Không bao giờ bán đắt hơn vì mua nhiều.** Nếu sau này anh/chị hạ giá bán xuống dưới 79.000,
ưu đãi tự ngừng áp thay vì đẩy giá khách lên.

**Giá do máy chủ tính.** Trình duyệt chỉ gửi số lượng; giá 79.000 được tra ở máy chủ. Khách
nghịch trong trình duyệt không mua rẻ hơn được.

### ⚠️ Một điểm cần anh/chị để ý

Giá mới **99.000 đ** thiếu đúng **1.000 đ** so với mức tối thiểu **100.000 đ** của voucher giảm
10%. Nghĩa là khách mua **một** đèn sẽ thấy dòng *"Mua thêm 1.000 ₫ nữa để dùng được ưu đãi này"*
— trông hơi kỳ.

Hai cách xử lý, anh/chị chọn: để giá **100.000 đ** thay vì 99.000, hoặc hạ mức tối thiểu của
voucher xuống 99.000. Cách thứ hai cần deploy.

## 6i. Ô chứng nhận trên trang sản phẩm

Trang sản phẩm có mục **"Chứng nhận an toàn điện của sản phẩm"**, nằm **ngay dưới dòng mã sản
phẩm**, cạnh chỗ khách quyết định mua. Mỗi giấy là một thẻ chữ nhật nhỏ ghi loại giấy và hai
chữ tóm tắt; bấm vào mở ảnh đầy đủ ở tab mới, khách phóng to đọc được. Tên đầy đủ và phạm vi
chứng nhận nằm trong tooltip khi rê chuột, và trình đọc màn hình đọc được.

**Sản phẩm không có giấy thì không hiện mục này** — không phải ô trống. Một ô trống làm khách
nghi ngờ hơn là không có ô.

### Đang gắn cho 7 sản phẩm

Toàn bộ đèn cảm biến hàng mới, trừ `[Hàng 99%]` theo đúng yêu cầu ngày 01/12/2026. Khai báo
trong `src/lib/product/certificates.ts`, khớp theo **mã SKU** trước, nếu sản phẩm chưa có SKU
thì khớp theo **đường dẫn web**.

### Bốn giấy, và mỗi giấy thực chất chứng nhận gì

| Thẻ | Giấy | Chứng nhận điều gì |
|---|---|---|
| `CE` | Công bố hợp chuẩn EU (model GY005) | **An toàn điện (LVD)** + EMC + RoHS |
| `ETL` | Intertek, UL 1786 / CSA C22.2 #256 | **An toàn điện** |
| `EMC` | Waltek (model GY063–GY140) | Chỉ nhiễu điện từ |
| `EMC` | Waltek (model BBL-TW-UK) | Chỉ nhiễu điện từ |

**EMC không phải an toàn điện** — nó là chống nhiễu sóng. Nên mỗi thẻ ghi rõ loại của mình,
không gộp chung thành "an toàn". Nói quá về chứng nhận an toàn của thiết bị cắm điện là chỗ
rủi ro nhất, nên web nói đúng từng giấy.

### Đã che những gì

Theo yêu cầu giữ kín nhà cung cấp:

- **Giấy Waltek GY**: tên và địa chỉ công ty xin cấp.
- **Giấy Waltek BBL**: tên + địa chỉ công ty xin cấp và nhà sản xuất.
- **Giấy Intertek**: hai khối địa chỉ (tên đã được che sẵn từ ảnh gốc).
- **Công bố EU**: địa chỉ và email của đại diện uỷ quyền tại EU.

**Vẫn còn hiện** (cố ý): số hiệu giấy, tên phòng thí nghiệm, danh sách model, và dòng
"Zhongshan City, Guangdong Province" — đây là tỉnh thành, không phải địa chỉ đường. Che nốt
những thứ này thì giấy không còn kiểm chứng được và trông như bị chỉnh sửa.

### Về việc đối chiếu model

Đã tra trên trang của nhà cung cấp ngày 02/12/2026: **đèn 0.3W là model GY005**.

| Giấy | Model ghi trên giấy | Có GY005 không |
|---|---|---|
| CE — Công bố hợp chuẩn EU | GY005 series | **Có** |
| ETL — Intertek | danh sách dài, có GY005 | **Có** |
| EMC — Waltek (GY) | GY063–GY140 | Không |
| EMC — Waltek (BBL) | BBL-TW-UK | Không, nhưng **cùng nhà máy** |

Nhà máy trên giấy BBL đúng là nhà cung cấp của OVIAN — điều này đã xác minh, không còn nghi vấn.
Chỉ có số model là khác.

**Chủ shop quyết định ngày 02/12/2026: giữ cả 4 giấy cho cả 7 sản phẩm.** Ghi lại ở đây để sau
này ai đọc cũng biết đây là lựa chọn có cân nhắc, không phải sót.

Model của 6 sản phẩm còn lại chưa tra. Khi có, muốn thu hẹp lại cho mỗi sản phẩm chỉ hiện giấy
đúng model thì sửa `CERTIFICATES_BY_PRODUCT` trong `src/lib/product/certificates.ts`, mỗi sản
phẩm một dòng.

### Thêm giấy mới hoặc sản phẩm mới

Gửi ảnh cho người làm web kèm: sản phẩm nào, và cần che chỗ nào. Ảnh càng nét càng tốt —
**file PDF gốc là tốt nhất**; ảnh chụp màn hình nhỏ thì khách phóng to sẽ mờ.

## 7. Sửa nội dung

Nội dung các trang (Câu chuyện OVIAN, chính sách giao hàng, đổi trả, bảo mật, điều khoản, câu hỏi thường gặp, phí giao hàng theo vùng, số điện thoại, mạng xã hội) nằm trong một file mã nguồn duy nhất: `src/lib/cms/ovian-content.ts`. Muốn sửa, báo người quản trị website; sau khi sửa phải build và khởi động lại.

Hai mục bật/tắt nhanh trong file đó:
- `store: null` → ẩn trang Cửa hàng. Điền thông tin cửa hàng vào đây nếu sau này mở cửa hàng đón khách.
- `showJournal: false` → ẩn mục Nhật ký. Đổi thành `true` khi đã có bài thật trong `ovianJournal`.

Một phòng chưa có sản phẩm nào sẽ tự ẩn khỏi menu và trang chủ, và hiện lại ngay khi anh/chị thêm sản phẩm vào phòng đó trong Sapo.

### 7b. Sửa nội dung bằng Sanity (chưa dùng)

Trong Sanity Studio: Trang chủ, Bộ sưu tập, Bài nhật ký, Trang thông tin (slug: `about`, `giao-hang`, `doi-tra`, `bao-mat`, `dieu-khoan`), Câu hỏi thường gặp, Cửa hàng. Mỗi trường có ô Tiếng Việt (bắt buộc) và English (không bắt buộc). Bấm Publish; website cập nhật trong vài phút (ngay lập tức nếu đã cài webhook `/api/revalidate`).

## 8. Khi có sự cố

| Hiện tượng | Kiểm tra |
|---|---|
| Website báo "Cửa hàng tạm gián đoạn" | Sapo có hoạt động không; token còn hiệu lực không; log máy chủ dòng `commerce unavailable` |
| Nút Đặt hàng bị khoá ở chế độ Thật | `ORDERS_ENABLED` chưa bật, hoặc thiếu URL/mã bí mật Google Sheet |
| Khách báo "chưa xác nhận được kết quả" | Tìm đơn trong Sapo theo tag `ck-…`/số điện thoại trước khi tạo đơn hộ — đơn có thể đã được tạo |
| Sản phẩm mới chưa lên | Sản phẩm có đang hoạt động trong Sapo không, có tag `an-web` không; đợi 5 phút |
| `/api/health` không trả về `ok` | Máy chủ không chạy — khởi động lại container |
