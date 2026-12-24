/**
 * OVIAN's policies, agreed with the owner on 2026-12-25 and written to cover what Decree
 * 248/2026/NĐ-CP asks an online shop to publish. The article each page answers is noted on it.
 *
 * The same text is filed with the authorities. Changing a condition here means the shop has to
 * update its filing within 20 working days (Article 23.3.d), so tell the owner before editing.
 * Current promotions sit under the PROMO_HEADING section, which is left out of the filing.
 */
import type { ContentBlock } from "./types";
import { OVIAN_ADDRESS, OVIAN_EMAIL, OVIAN_LEGAL_NAME, OVIAN_OWNER, OVIAN_PHONE, OVIAN_SUPPORT_HOURS } from "./ovian-business";

const h2 = (text: string): ContentBlock => ({ type: "h2", text });
const h3 = (text: string): ContentBlock => ({ type: "h3", text });
const p = (text: string): ContentBlock => ({ type: "p", text });
const ul = (...items: string[]): ContentBlock => ({ type: "ul", items });

export const PROMO_HEADING = "Ưu đãi đang áp dụng";

const effective = p("Áp dụng cho đơn hàng đặt từ ngày 30/11/2026. Cập nhật ngày 25/12/2026.");

export interface PolicyPage {
  title: [string, string];
  body: { vi: ContentBlock[] };
}

export const ovianPolicies: Record<string, PolicyPage> = {
  // Article 8
  gia: {
    title: ["Chính sách giá", "Pricing policy"],
    body: {
      vi: [
        effective,
        h2("Giá sản phẩm"),
        ul(
          "Giá niêm yết bằng đồng Việt Nam, hiển thị trên trang từng sản phẩm.",
          "Giá đã gồm thuế theo quy định.",
          "Giá chưa gồm phí giao hàng.",
          "Ngoài giá sản phẩm và phí giao hàng, bạn không phải trả thêm chi phí nào cho đơn hàng.",
        ),
        h2("Phí giao hàng"),
        ul(
          "TP. Hồ Chí Minh, Đồng Nai, Tây Ninh, Cần Thơ, An Giang, Đồng Tháp, Vĩnh Long, Cà Mau: tối đa 10.000 ₫ mỗi đơn.",
          "Các tỉnh, thành phố còn lại: tối đa 15.000 ₫ mỗi đơn.",
          "Đơn từ 300.000 ₫: miễn phí.",
        ),
        p("OVIAN có thể áp dụng mức thấp hơn theo từng thời điểm. Phí thực thu hiện ở bước thanh toán, trước khi bạn đặt hàng. Phí gửi hàng khi đổi trả theo Chính sách đổi trả."),
        h2("Khuyến mãi"),
        p("Mức giảm, điều kiện và giá sau giảm hiện trên trang sản phẩm hoặc ở bước thanh toán, trước khi bạn đặt hàng."),
        h2("Tổng tiền phải trả"),
        p("Trước khi đặt, bạn thấy đủ tiền hàng, khoản giảm, phí giao hàng và tổng tiền. Giá và tồn kho được kiểm tra lại ngay trước khi đặt. Nếu có sai sót, OVIAN báo bạn trước khi giao và bạn có quyền huỷ đơn. Giá thay đổi sau khi đặt không áp dụng cho đơn đã xác nhận."),
        h2("Phí sử dụng website"),
        p("Website chỉ bán sản phẩm của OVIAN, không có người bán khác. OVIAN không thu phí mở tài khoản, phí đặt hàng hay phí sử dụng website."),
      ],
    },
  },

  // Article 10
  "thanh-toan": {
    title: ["Chính sách thanh toán", "Payment policy"],
    body: {
      vi: [
        effective,
        h2("Phương thức thanh toán"),
        p("OVIAN áp dụng một phương thức: thanh toán tiền mặt khi nhận hàng (COD)."),
        ul(
          "Bạn không phải trả trước hay đặt cọc.",
          "Khi hàng đến, bạn kiểm tra hàng rồi trả tiền mặt cho người giao hàng.",
          "Số tiền phải trả là tổng tiền hiện ở bước thanh toán và được OVIAN xác nhận qua điện thoại.",
        ),
        p(`Website không nhận thanh toán trực tuyến và không yêu cầu số thẻ, mật khẩu hay mã OTP ngân hàng. Nếu có người nhân danh OVIAN yêu cầu chuyển khoản trước, vui lòng gọi ${OVIAN_PHONE} để kiểm tra.`),
        h2("Hoàn tiền"),
        ul(
          "OVIAN hoàn tiền bằng chuyển khoản vào tài khoản ngân hàng bạn cung cấp.",
          "Thời hạn: 5 ngày làm việc từ khi OVIAN nhận lại hàng.",
          "Bạn chỉ cần cung cấp tên ngân hàng, số tài khoản và tên chủ tài khoản.",
        ),
        p("Điều kiện và chi phí đổi trả theo Chính sách đổi trả."),
        h2("Điểm thưởng"),
        p("Website không có chương trình tích điểm, hoàn điểm hay ví điện tử. Mã giảm giá (nếu có) chỉ dùng để trừ vào đơn hàng, không đổi thành tiền mặt."),
      ],
    },
  },

  // Article 13
  "giao-hang": {
    title: ["Chính sách giao hàng", "Delivery policy"],
    body: {
      vi: [
        effective,
        h2("Phương thức giao hàng"),
        p("OVIAN giao tận nơi trên toàn quốc qua Shopee Express, Viettel Post và GHN."),
        h2("Phí giao hàng"),
        p("Phí thực thu hiện ở bước thanh toán, trước khi bạn đặt hàng. Mức tối đa:"),
        ul(
          "TP. Hồ Chí Minh, Đồng Nai, Tây Ninh, Cần Thơ, An Giang, Đồng Tháp, Vĩnh Long, Cà Mau: 10.000 ₫.",
          "Các tỉnh, thành phố còn lại: 15.000 ₫.",
          "Đơn từ 300.000 ₫: miễn phí giao hàng.",
        ),
        h3(PROMO_HEADING),
        ul("Đồng giá 5.000 ₫ mỗi đơn trên toàn quốc.", "Miễn phí giao hàng khi mua từ 2 sản phẩm. Gói pin ưu đãi mua kèm đồng hồ không tính vào số này."),
        h2("Thời gian giao hàng dự kiến"),
        p("Tính từ khi OVIAN gửi hàng:"),
        ul("TP. Hồ Chí Minh: 1,5 đến 2 ngày.", "Hà Nội: 2 đến 3 ngày.", "Các tỉnh, thành phố khác: 3 đến 5 ngày."),
        p("Đơn chỉ được gửi sau khi OVIAN gọi xác nhận. Đơn đặt trước 14h00 được gửi đi trong ngày. Đơn đặt sau 14h00 được gửi đi trước 12h00 ngày hôm sau."),
        h2("Phạm vi giao hàng"),
        p("OVIAN giao tại 34 tỉnh, thành phố của Việt Nam và không giao ra nước ngoài. Nếu đơn vị vận chuyển không phục vụ địa chỉ của bạn, OVIAN báo khi gọi xác nhận."),
        h2("Trách nhiệm của đơn vị vận chuyển"),
        ul(
          "Cập nhật tình trạng đơn hàng trong quá trình giao.",
          "Liên hệ với bạn trước khi giao.",
          "Báo cho OVIAN khi giao chậm, giao không thành công, mất hoặc hư hỏng hàng.",
        ),
        p("OVIAN là đầu mối trả lời bạn và chịu trách nhiệm về đơn hàng cho đến khi bạn nhận hàng."),
        h2("Kiểm tra hàng"),
        p("Bạn được kiểm tra hàng trước khi trả tiền. Nếu hàng sai, thiếu hoặc hư hỏng, bạn có quyền từ chối nhận và không phải trả tiền."),
        h2("Khi có sự cố"),
        ul(
          "Giao không thành công: OVIAN đóng gói lại và gửi lại cho đơn vị vận chuyển.",
          "Thiếu hàng trong kiện: báo cho OVIAN trong 7 ngày từ ngày nhận hàng.",
          "Hàng hư hỏng: xử lý theo Chính sách đổi trả.",
        ),
      ],
    },
  },

  // Article 14
  "doi-tra": {
    title: ["Chính sách đổi trả", "Returns and exchanges"],
    body: {
      vi: [
        effective,
        h2("Điều kiện"),
        p("Mọi sản phẩm của OVIAN được đổi trả, không cần nêu lý do. Hàng gửi trả cần đủ sản phẩm và phụ kiện đã nhận, không cần còn tem hay hộp."),
        p("Nếu hàng không đúng như đã giới thiệu trên website, OVIAN nhận lại hàng."),
        h2("Thời hạn"),
        p("60 ngày từ ngày nhận hàng. Thiếu hàng trong kiện: báo trong 7 ngày từ ngày nhận hàng."),
        h2("Các bước đổi trả"),
        ul(
          `Bước 1: Bạn nhắn Zalo ${OVIAN_PHONE} hoặc Messenger của OVIAN, kèm mã đơn hàng hoặc số điện thoại đặt hàng, và ảnh nếu hàng lỗi.`,
          "Bước 2: OVIAN phản hồi trong 24 giờ và hướng dẫn gửi hàng.",
          `Bước 3: Bạn gửi hàng về ${OVIAN_ADDRESS}, qua đơn vị vận chuyển.`,
          "Bước 4: OVIAN nhận và kiểm tra hàng, sau đó gửi hàng đổi trong 7 ngày làm việc hoặc hoàn tiền trong 5 ngày làm việc, tính từ khi nhận lại hàng.",
        ),
        h2("Phương thức"),
        p("Bạn chọn đổi sản phẩm hoặc trả hàng nhận lại tiền. Tiền hoàn được chuyển khoản vào tài khoản ngân hàng của bạn."),
        h2("Phí vận chuyển đổi trả"),
        ul(
          "Trong 30 ngày đầu từ ngày nhận hàng: OVIAN chịu toàn bộ.",
          "Từ ngày 31 đến ngày 60: bạn chịu phí vận chuyển.",
          "Hàng lỗi, giao sai, giao thiếu hoặc không đúng như giới thiệu: OVIAN chịu toàn bộ trong cả 60 ngày.",
        ),
        h2("Bảo hành"),
        p("Tất cả sản phẩm của OVIAN được bảo hành 60 ngày từ ngày nhận hàng. OVIAN chịu chi phí sửa chữa và vận chuyển khi bảo hành."),
      ],
    },
  },

  // Article 9
  "dieu-kien": {
    title: ["Điều kiện mua hàng", "Ordering conditions"],
    body: {
      vi: [
        effective,
        p("Trang này nêu các điều kiện và hạn chế trong việc cung cấp hàng hoá trên website."),
        h2("Thời gian"),
        ul(
          "Bạn đặt hàng trên website được 24 giờ mỗi ngày, 7 ngày mỗi tuần.",
          "Đơn đặt trước 14h00 được gửi đi trong ngày. Đơn đặt sau 14h00 được gửi đi trước 12h00 ngày hôm sau.",
          "Đơn chỉ được gửi sau khi OVIAN gọi xác nhận.",
          "Ngày lễ, Tết: OVIAN tạm nghỉ. Đơn được xử lý khi OVIAN làm việc trở lại.",
        ),
        h2("Phạm vi địa lý"),
        p("OVIAN giao hàng tại 34 tỉnh, thành phố của Việt Nam và không giao ra nước ngoài. Nếu đơn vị vận chuyển không phục vụ địa chỉ của bạn, OVIAN báo khi gọi xác nhận. Bạn có thể đổi địa chỉ hoặc huỷ đơn."),
        h2("Đối tượng khách hàng"),
        p("OVIAN không giới hạn khách hàng theo độ tuổi hay khu vực sinh sống. Bạn cần có số điện thoại liên hệ được và địa chỉ nhận hàng tại Việt Nam."),
        h2("Số lượng"),
        ul(
          "Tối thiểu: 1 sản phẩm mỗi đơn.",
          "Tối đa khi đặt trên website: 20 sản phẩm và 5.000.000 ₫ mỗi đơn.",
          "Mỗi số điện thoại đặt tối đa 3 đơn trong 24 giờ.",
          "Số lượng còn phụ thuộc hàng tồn kho.",
        ),
        p(`Nếu cần mua nhiều hơn, bạn gọi hoặc nhắn Zalo ${OVIAN_PHONE}.`),
        h2("Khi hàng hoá hoặc website bị gián đoạn"),
        ul(
          "Hết hàng hoặc ngừng bán: website không nhận đơn cho sản phẩm đó. Nếu hết hàng sau khi bạn đã đặt, OVIAN gọi báo để bạn đổi sản phẩm hoặc huỷ đơn.",
          "Bảo trì, lỗi kỹ thuật: bạn có thể đặt hàng qua điện thoại, Zalo hoặc Messenger.",
          "Thiên tai, dịch bệnh hoặc sự kiện bất khả kháng khác: OVIAN báo thời gian giao mới. Bạn có quyền chờ hoặc huỷ đơn.",
          "Đơn có dấu hiệu giả mạo hoặc không xác nhận được qua điện thoại: OVIAN có quyền không gửi hàng.",
        ),
      ],
    },
  },

  // Article 7
  "khieu-nai": {
    title: ["Tiếp nhận và giải quyết khiếu nại", "Complaints and requests"],
    body: {
      vi: [
        effective,
        p("Trang này nêu cách OVIAN tiếp nhận và giải quyết phản ánh, yêu cầu, khiếu nại của khách hàng."),
        h2("Kênh tiếp nhận"),
        ul(
          `Điện thoại và Zalo: ${OVIAN_PHONE}`,
          `Email: ${OVIAN_EMAIL}`,
          "Messenger: fanpage Facebook OVIAN",
          `Giờ làm việc: ${OVIAN_SUPPORT_HOURS}`,
        ),
        h2("Các bước xử lý"),
        ul(
          "Bước 1: Bạn gửi yêu cầu, kèm số điện thoại đặt hàng hoặc mã đơn, nội dung sự việc, và ảnh hoặc video nếu hàng lỗi, thiếu hoặc nhầm.",
          "Bước 2: OVIAN xác nhận đã nhận yêu cầu và báo thời hạn giải quyết.",
          "Bước 3: OVIAN đối chiếu đơn hàng, làm việc với đơn vị vận chuyển khi cần, và hỏi thêm bạn nếu thiếu thông tin.",
          "Bước 4: OVIAN đề xuất cách giải quyết. Tuỳ trường hợp: gửi bù, đổi hàng, bảo hành, hoàn tiền hoặc giải thích.",
          "Bước 5: OVIAN thực hiện cách hai bên đã thống nhất và báo lại kết quả cho bạn.",
        ),
        h2("Thời hạn"),
        p("OVIAN phản hồi lần đầu trong 24 giờ. Thời hạn giải quyết dự kiến:"),
        ul(
          "Giao chậm, giao thiếu, giao nhầm: 3 ngày làm việc.",
          "Hàng lỗi, bảo hành, đổi trả: 7 ngày làm việc từ khi nhận lại hàng.",
          "Hoàn tiền: 5 ngày làm việc từ khi nhận lại hàng.",
          "Hỏi về giá, khuyến mãi, sản phẩm, thái độ phục vụ: 3 ngày làm việc.",
          "Thông tin cá nhân: phản hồi trong 02 ngày làm việc, thực hiện trong 10 đến 20 ngày theo Chính sách bảo mật.",
        ),
        h2("Công cụ hỗ trợ"),
        ul(
          "Trang Tra cứu đơn hàng, tra bằng số điện thoại.",
          "Nút Hỗ trợ trên website, mở thẳng Zalo hoặc Messenger.",
          "Mã đơn hàng riêng cho từng đơn để đối chiếu.",
        ),
        h2("Khi không thống nhất được"),
        p("Hai bên ưu tiên thương lượng. Nếu không đạt kết quả, bạn có quyền đề nghị cơ quan quản lý nhà nước hoặc tổ chức bảo vệ quyền lợi người tiêu dùng hỗ trợ, yêu cầu hoà giải, đưa ra trọng tài hoặc khởi kiện tại toà án theo quy định."),
      ],
    },
  },

  // Article 5; response times from Decree 356/2025/NĐ-CP, Article 5
  "bao-mat": {
    title: ["Chính sách bảo mật", "Privacy policy"],
    body: {
      vi: [
        effective,
        h2("Thông tin OVIAN thu thập"),
        p("OVIAN chỉ thu thập thông tin cần để bán và giao hàng:"),
        ul(
          "Khi đặt hàng: họ tên, số điện thoại, địa chỉ giao hàng, sản phẩm đã đặt và ghi chú (nếu có).",
          "Khi truy cập: địa chỉ IP, dùng để ngăn đặt đơn tự động và tra cứu hàng loạt.",
          "Đo quảng cáo: website dùng Meta Pixel của Facebook. Công cụ này ghi nhận trang bạn đã xem, sản phẩm thêm vào giỏ, việc đặt hàng và tổng tiền, rồi gửi cho Meta. Meta có thể lưu cookie trên trình duyệt của bạn.",
        ),
        p("OVIAN KHÔNG gửi họ tên, số điện thoại hay địa chỉ của bạn cho Meta, và đã tắt tính năng tự động đọc thông tin trong biểu mẫu của Meta. Bạn có thể chặn Meta Pixel bằng chế độ chặn theo dõi của trình duyệt, hoặc chỉnh trong phần cài đặt quảng cáo của tài khoản Facebook."),
        p("Giỏ hàng, sản phẩm đã lưu và sản phẩm vừa xem được lưu trên trình duyệt của bạn."),
        h2("Phạm vi sử dụng"),
        ul(
          "Gọi xác nhận, đóng gói, giao hàng và thu tiền khi giao.",
          "Đổi trả, bảo hành, hoàn tiền và giải quyết khiếu nại.",
          "Giúp bạn tra cứu đơn hàng.",
          "Ngăn đơn giả và đo hiệu quả quảng cáo.",
          "Cung cấp cho cơ quan nhà nước có thẩm quyền khi có yêu cầu theo quy định.",
        ),
        p("OVIAN không bán thông tin của bạn."),
        h2("Thời gian lưu trữ"),
        ul(
          "Thông tin đơn hàng: 3 năm từ ngày đặt, sau đó được xoá, trừ khi pháp luật yêu cầu lưu lâu hơn.",
          "Thông tin trên trình duyệt: đến khi bạn xoá dữ liệu trình duyệt.",
        ),
        h2("Ai được tiếp cận thông tin"),
        ul(
          "Chủ hộ kinh doanh và người được giao xử lý đơn.",
          "Đơn vị vận chuyển (Shopee Express, Viettel Post, GHN): họ tên, số điện thoại, địa chỉ, để giao đơn.",
          "Google: cung cấp Google Sheets, nơi OVIAN lưu đơn hàng.",
          "Sapo: cung cấp phần mềm quản lý bán hàng, nơi OVIAN nhập đơn hàng để xử lý.",
          "Hostinger: cung cấp máy chủ cho website.",
          "Meta: chỉ nhận dữ liệu đo quảng cáo nêu ở trên.",
        ),
        p("Máy chủ của Google, Hostinger và Meta có thể đặt ngoài Việt Nam."),
        h2("Biện pháp bảo mật"),
        ul(
          "Dữ liệu gửi qua website được mã hoá bằng HTTPS.",
          "Đơn hàng nằm trong tài khoản của OVIAN, chỉ người được giao mới mở được.",
          "Website giới hạn số lần đặt hàng và tra cứu đơn để ngăn dò tìm thông tin.",
          "OVIAN không thu thập số thẻ hay mật khẩu ngân hàng.",
        ),
        h2("Xem, sửa, xoá hoặc hạn chế sử dụng thông tin"),
        ul(
          `Bước 1: Bạn gửi yêu cầu qua điện thoại hoặc Zalo ${OVIAN_PHONE}, email ${OVIAN_EMAIL}, hoặc Messenger của OVIAN, kèm số điện thoại đã đặt hàng.`,
          "Bước 2: OVIAN phản hồi trong 02 ngày làm việc và gọi lại số đã đặt hàng để xác minh.",
          "Bước 3: OVIAN thực hiện và báo kết quả. Xem, sửa thông tin: trong 10 ngày. Rút lại sự đồng ý, hạn chế hoặc phản đối sử dụng: trong 15 ngày. Xoá thông tin: trong 20 ngày.",
        ),
        p("Khi cần gia hạn, OVIAN báo lý do cho bạn. Mỗi yêu cầu được gia hạn tối đa một lần, không quá thời hạn tương ứng ở trên. Thông tin pháp luật buộc phải lưu sẽ được giữ đến hết thời hạn đó."),
        h2("Khiếu nại về bảo mật thông tin"),
        p("Bạn gửi khiếu nại qua các kênh ở trên. OVIAN phản hồi trong 02 ngày làm việc, kiểm tra, khắc phục và báo kết quả. Nếu không đồng ý, bạn có quyền khiếu nại tới cơ quan nhà nước có thẩm quyền hoặc khởi kiện."),
        h2("Đơn vị chịu trách nhiệm"),
        p(`${OVIAN_LEGAL_NAME}, ${OVIAN_ADDRESS}.`),
      ],
    },
  },

  // Articles 4, 6, 11 and 12
  "dieu-khoan": {
    title: ["Điều khoản sử dụng", "Terms and conditions"],
    body: {
      vi: [
        effective,
        p("Khi đặt hàng trên website, bạn đồng ý với các điều khoản dưới đây và các chính sách giá, thanh toán, giao hàng, đổi trả, điều kiện mua hàng, bảo mật của OVIAN."),
        h2("Thông tin về chủ website"),
        ul(
          `Tên: ${OVIAN_LEGAL_NAME}`,
          `Chủ hộ kinh doanh: ${OVIAN_OWNER}`,
          `Địa chỉ: ${OVIAN_ADDRESS}`,
          `Điện thoại: ${OVIAN_PHONE}`,
          `Email: ${OVIAN_EMAIL}`,
          "Website: ovianvietnam.com",
          "Hàng hoá kinh doanh: đồ gia dụng và đồ dùng cho không gian sống",
        ),
        p("Website chỉ bán hàng do OVIAN cung cấp. OVIAN vừa là chủ website, vừa là người bán."),
        h2("Quyền và nghĩa vụ của OVIAN"),
        ul(
          "Công khai và thực hiện đúng các chính sách trên website.",
          "Cung cấp thông tin chính xác về sản phẩm, giá và khuyến mãi trước khi bạn đặt hàng.",
          "Bảo đảm chất lượng hàng hoá; giao hàng, bảo hành, đổi trả, hoàn tiền theo cam kết.",
          "Vận hành website an toàn, bảo vệ thông tin cá nhân của khách hàng.",
          "Tiếp nhận và giải quyết phản ánh, yêu cầu, khiếu nại.",
          "Thực hiện nghĩa vụ thuế; phối hợp và cung cấp thông tin theo yêu cầu của cơ quan nhà nước có thẩm quyền.",
          "Được từ chối đơn không xác nhận được, có dấu hiệu giả mạo hoặc vi phạm pháp luật.",
        ),
        h2("Quyền và nghĩa vụ của người mua"),
        ul(
          "Được cung cấp thông tin đầy đủ, chính xác về hàng hoá và người bán.",
          "Được chọn hàng hoá, xem lại và sửa đơn trước khi đặt.",
          "Được huỷ đơn trước khi OVIAN gửi hàng, bằng cách gọi hoặc nhắn tin cho OVIAN kèm mã đơn hàng.",
          "Được kiểm tra hàng trước khi trả tiền, được đổi trả và bảo hành theo chính sách.",
          "Được bảo vệ thông tin cá nhân và được giải quyết khiếu nại.",
          "Cung cấp họ tên, số điện thoại, địa chỉ chính xác và thanh toán đủ khi nhận hàng.",
          "Không dùng website để đặt đơn giả hoặc thực hiện hành vi vi phạm pháp luật.",
        ),
        h2("Đặt hàng và xác nhận"),
        p("Bạn chọn sản phẩm, xem giỏ hàng, điền thông tin nhận hàng, kiểm tra lại đơn và tổng tiền rồi bấm đặt hàng. Bạn không cần tạo tài khoản. OVIAN gọi điện xác nhận trước khi gửi, đơn chỉ được giao sau khi đã xác nhận. Bạn xem lại đơn tại trang Tra cứu đơn hàng."),
        h2("Thứ tự hiển thị sản phẩm"),
        p("Mặc định, sản phẩm còn hàng được xếp trước. Bạn có thể tự sắp xếp theo mới nhất, giá thấp đến cao hoặc giá cao đến thấp. OVIAN không nhận tiền để ưu tiên hiển thị sản phẩm."),
        h2("Livestream"),
        p("Website không có tính năng livestream bán hàng."),
        h2("Nội dung website"),
        p("Hình ảnh, văn bản và thiết kế trên website thuộc về OVIAN. Vui lòng không sao chép để dùng cho mục đích thương mại khi chưa có sự đồng ý của OVIAN."),
        h2("Thay đổi điều khoản"),
        p("OVIAN có thể cập nhật các điều khoản này. Bản đang hiển thị trên trang là bản có hiệu lực."),
      ],
    },
  },
};
