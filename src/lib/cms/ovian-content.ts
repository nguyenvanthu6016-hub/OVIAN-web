/**
 * OVIAN's real content, supplied by the owner on 2026-11-17 (the filled-in
 * OVIAN_noi_dung_website.docx) and used in production (CONTENT_MODE=ovian, the default).
 *
 * Everything here is the owner's own words, lightly edited for the page. Nothing is invented:
 * what the owner has not supplied yet is marked TODO below and simply left out of the site.
 *
 * TODO (owner): the tax code for the footer (held back on purpose, see ovian-business.ts); English translations (pages fall back to Vietnamese, marked lang="vi"); journal posts.
 */
import type { Locale } from "@/lib/i18n/config";
import type { LocalizedText } from "@/lib/commerce/types";
import type { ShippingRuleSet } from "@/lib/checkout/shipping";
import { OVIAN_ADDRESS, OVIAN_EMAIL, OVIAN_LEGAL_NAME, OVIAN_PHONE, OVIAN_SUPPORT_HOURS, OVIAN_SUPPORT_HOURS_EN } from "./ovian-business";
import { ovianPolicies } from "./ovian-policies";
import type { ContentBlock, ContentPage, Faq, HomeContent, JournalPost, SiteSettings } from "./types";

const L = (vi: string, en: string | undefined, locale: Locale): LocalizedText =>
  locale === "en" && en ? { value: en, lang: "en" } : { value: vi, lang: "vi" };

type Bi = { vi: ContentBlock[]; en?: ContentBlock[] };
const B = (b: Bi, locale: Locale) => (locale === "en" && b.en ? { blocks: b.en, lang: "en" as const } : { blocks: b.vi, lang: "vi" as const });

export { OVIAN_PHONE };

export function ovianSiteSettings(locale: Locale): SiteSettings {
  return {
    // The address is a workplace, not a shop customers visit, so there is no store page.
    store: null,
    showJournal: false,
    contactPhone: OVIAN_PHONE,
    contactEmail: OVIAN_EMAIL,
    supportHours: L(OVIAN_SUPPORT_HOURS, OVIAN_SUPPORT_HOURS_EN, locale),
    zaloPhone: OVIAN_PHONE,
    // The id in OVIAN's own Facebook link below; m.me/<id> opens the Page's Messenger inbox.
    messengerPageId: "61558891335204",
    returnDays: 60,
    legal: { name: L(OVIAN_LEGAL_NAME, undefined, locale), address: OVIAN_ADDRESS },
    social: [
      { label: "Facebook", url: "https://www.facebook.com/profile.php?id=61558891335204" },
      { label: "TikTok", url: "https://www.tiktok.com/@oviansd" },
    ],
  };
}

export function ovianHome(locale: Locale): HomeContent {
  return {
    // Dropped at the owner's request on 2026-11-26: the heading already says this, and the
    // homepage reads better going straight to the rooms. Put a line back here to show one again.
    intro: null,
    collections: [],
    story: {
      title: L("Ít đồ hơn, mỗi món dùng được lâu hơn", "Fewer things, each one used for longer", locale),
      body: L(
        "OVIAN chọn đồ theo nơi bạn sống: kích thước vừa góc bếp nhỏ, chất liệu chịu được ẩm phòng tắm, màu sắc không làm rối phòng khách.",
        "OVIAN chooses by where you live: sizes that fit a small kitchen corner, materials that handle bathroom humidity, colours that keep a living room calm.",
        locale,
      ),
    },
  };
}

/* ---------------------------------------------------------------- shipping */

const SOUTH = ["ho-chi-minh", "dong-nai", "tay-ninh", "can-tho", "an-giang", "dong-thap", "vinh-long", "ca-mau"];
const REST = [
  "ha-noi", "hai-phong", "bac-ninh", "hung-yen", "ninh-binh", "quang-ninh", "phu-tho", "thai-nguyen",
  "tuyen-quang", "lang-son", "cao-bang", "lao-cai", "lai-chau", "dien-bien", "son-la",
  "thanh-hoa", "nghe-an", "ha-tinh", "quang-tri", "hue", "da-nang", "quang-ngai", "gia-lai",
  "khanh-hoa", "dak-lak", "lam-dong",
];
const FREE_OVER = 300_000;

/**
 * Two zones, agreed with the owner on 2026-11-17: the central provinces are charged the
 * northern rate. Together the lists cover all 34 provinces, so no order is ever left
 * without a fee — there is no fallback on purpose.
 */
export const ovianShippingRules: ShippingRuleSet = {
  // Ongoing promotion agreed with the owner on 2026-11-24: every order pays 5.000 đ, and the
  // zone fee below is shown struck through. Both are stated on the delivery policy page.
  promoFee: 5_000,
  // Agreed with the owner on 2026-11-28: two items in the basket ship free, however cheap they
  // are. Counted on quantity, because that is how the shop says it and how a customer reads it.
  freeFromItems: 2,
  sample: false,
  rules: [
    { id: "zone-south", label: "Phía Nam", provinceCodes: SOUTH, fee: 10_000, freeOver: FREE_OVER, deliveryDays: [1, 2] },
    { id: "zone-north", label: "Phía Bắc", provinceCodes: REST, fee: 15_000, freeOver: FREE_OVER, deliveryDays: [2, 3] },
  ],
  fallback: null,
};

/* ------------------------------------------------------------------- pages */

const pages: Record<string, { title: [string, string]; summary?: [string, string]; body: Bi }> = {
  about: {
    title: ["Câu chuyện OVIAN", "The OVIAN story"],
    summary: ["Trọn vẹn không gian sống.", "A complete living space."],
    body: {
      vi: [
        { type: "p", text: "Hạnh phúc đôi khi bắt đầu từ những điều giản dị nhất." },
        { type: "p", text: "Một ngôi nhà không cần phải có thật nhiều thứ để trở nên đủ đầy. Đôi khi, sự thoải mái đến từ một góc bếp gọn gàng, những vật dụng được sắp xếp ngăn nắp, hay đơn giản là khi những công việc thường ngày trở nên nhẹ nhàng hơn một chút." },
        { type: "p", text: "Chính những điều tưởng chừng nhỏ bé ấy lại góp phần tạo nên cảm giác bình yên và hạnh phúc trong mỗi gia đình." },
        { type: "p", text: "Ra đời vào năm 2023, OVIAN mang theo một mong muốn giản dị: giúp cuộc sống hằng ngày trở nên thuận tiện, dễ dàng và trọn vẹn hơn thông qua những sản phẩm gia dụng thiết thực." },
        { type: "p", text: "Chúng tôi tin rằng, một sản phẩm tốt không nhất thiết phải cầu kỳ hay phô trương. Giá trị thực sự nằm ở cách sản phẩm đáp ứng nhu cầu, mang lại sự tiện lợi và đồng hành cùng người sử dụng qua thời gian." },
        { type: "p", text: "Bởi vậy, OVIAN luôn hướng đến sự hài hòa giữa thiết kế tinh tế, công năng hữu ích, chất lượng bền bỉ và mức giá hợp lý. Mỗi sản phẩm được lựa chọn với sự quan tâm đến chất liệu, tính an toàn và trải nghiệm sử dụng, để không chỉ phù hợp với không gian sống mà còn thực sự có ích trong sinh hoạt hằng ngày." },
        { type: "h2", text: "Thấu hiểu bắt đầu từ những điều nhỏ nhất" },
        { type: "p", text: "Chúng tôi hiểu rằng, giữa nhịp sống bận rộn, thời gian dành cho bản thân và những người thân yêu luôn đáng quý. Một món đồ tiện dụng có thể giúp tiết kiệm vài phút mỗi ngày. Một giải pháp sắp xếp hợp lý có thể khiến việc chăm sóc nhà cửa bớt vất vả. Và khi những điều nhỏ bé ấy được cải thiện, cuộc sống cũng dần trở nên thoải mái hơn." },
        { type: "p", text: "Không chỉ quan tâm đến trải nghiệm khi lựa chọn sản phẩm, OVIAN còn mong muốn khách hàng cảm thấy an tâm trong quá trình sử dụng. Chính sách đổi trả trong 60 ngày sử dụng được áp dụng cho mọi sản phẩm của OVIAN, như một phần trong cam kết đồng hành và đặt sự hài lòng của khách hàng lên hàng đầu." },
        { type: "p", text: "Chúng tôi không mong mỗi ngôi nhà đều giống nhau, bởi mỗi gia đình có một nếp sống, một thói quen và một cách cảm nhận hạnh phúc riêng. Điều OVIAN hướng đến là mang lại những lựa chọn phù hợp, để mỗi người có thể chăm chút cho tổ ấm theo cách của mình." },
        { type: "h2", text: "Trọn vẹn không gian sống" },
        { type: "p", text: "Với chúng tôi, sự trọn vẹn không đến từ những điều lớn lao. Đó là khi một vật dụng nhỏ thực hiện tốt vai trò của nó, khi không gian sống trở nên dễ chịu hơn, khi những công việc thường ngày bớt đi một chút nhọc nhằn và khi mỗi người có thêm thời gian tận hưởng những khoảnh khắc ý nghĩa." },
        { type: "p", text: "Bởi một cuộc sống trọn vẹn được tạo nên từ những điều nhỏ bé, giản dị và đáng trân trọng mỗi ngày." },
      ],
    },
  },

  ...ovianPolicies,
};

export function ovianPage(slug: string, locale: Locale): ContentPage | null {
  const p = pages[slug];
  if (!p) return null;
  return {
    slug,
    title: L(p.title[0], p.title[1], locale),
    summary: p.summary ? L(p.summary[0], p.summary[1], locale) : null,
    body: B(p.body, locale),
  };
}

/** No journal posts yet: the owner will write them, and the section stays hidden until then. */
export function ovianJournal(_locale: Locale): JournalPost[] {
  void _locale;
  return [];
}

export function ovianFaqs(locale: Locale): Faq[] {
  const f: [string, string, string, string][] = [
    [
      "Phí giao hàng bao nhiêu?",
      "Đang đồng giá 5.000 ₫ toàn quốc. Miễn phí giao hàng khi mua từ 2 sản phẩm hoặc đơn từ 300.000 ₫.",
      "How much is delivery?",
      "Currently 5,000 ₫ anywhere in Vietnam. Free when you buy 2 or more items, or from 300,000 ₫.",
    ],
    [
      "Bao lâu thì tôi nhận được hàng?",
      "TP. Hồ Chí Minh 1,5 – 2 ngày, Hà Nội 2 – 3 ngày, các tỉnh khác 3 – 5 ngày. Đơn đặt trước 14h được gửi đi trong ngày.",
      "How long does delivery take?",
      "Ho Chi Minh City 1.5 – 2 days, Hanoi 2 – 3 days, other provinces 3 – 5 days. Orders placed before 2pm ship the same day.",
    ],
    [
      "Tôi có được kiểm tra hàng trước khi trả tiền không?",
      "Có. Bạn kiểm tra hàng rồi mới trả tiền mặt cho người giao.",
      "Can I check the parcel before paying?",
      "Yes. You check the parcel first, then pay the courier in cash.",
    ],
    [
      "Đổi trả thế nào?",
      "Đổi trả trong 60 ngày kể từ khi nhận hàng, không cần nêu lý do. Trong 30 ngày đầu OVIAN chịu phí vận chuyển. Hàng lỗi hoặc giao sai, OVIAN chịu phí trong cả 60 ngày.",
      "How do returns work?",
      "Within 60 days of delivery, no reason needed. OVIAN pays the shipping in the first 30 days, and for all 60 if the item is faulty or wrong.",
    ],
    [
      "Làm sao tra cứu đơn hàng?",
      "Vào trang Tra cứu đơn hàng, nhập số điện thoại bạn dùng khi đặt.",
      "How do I track my order?",
      "Open Track an order and enter the phone number used when ordering.",
    ],
    [
      "Có cần tạo tài khoản không?",
      "Không. Bạn đặt hàng chỉ với họ tên và số điện thoại.",
      "Do I need an account?",
      "No. You can order with just your name and phone number.",
    ],
  ];
  return f.map(([qv, av, qe, ae]) => ({ question: L(qv, qe, locale), answer: L(av, ae, locale) }));
}
