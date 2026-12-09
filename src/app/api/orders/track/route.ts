import { getOrderBackend } from "@/lib/orders";
import { trackRequestSchema } from "@/lib/checkout/schema";
import { maskPhone } from "@/lib/checkout/place-order";
import { provinceName } from "@/lib/checkout/provinces";
import { handleError, json, limitFor } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";

const last9 = (p: string) => p.replace(/\D/g, "").slice(-9);

/** Nhiều hơn số đơn một khách lẻ từng đặt, và đủ nhỏ để một lần gọi không kéo cả trang tính về. */
const LIST_LIMIT = 20;

/**
 * Tra cứu đơn cho khách không có tài khoản.
 *
 * Hai chế độ, cùng một đường:
 * - chỉ `phone`   → danh sách tóm tắt các đơn của số đó (mã đơn, ngày, trạng thái, tổng tiền);
 * - `phone` + `orderRef` → chi tiết một đơn, và chi tiết chỉ trả về khi số điện thoại khớp
 *   đúng đơn đó.
 *
 * Vì sao chi tiết vẫn đòi cả hai: chọn theo số điện thoại là việc của danh sách, nhưng một đơn
 * cụ thể thì vẫn phải tự chứng minh là của số đó, nên một mã đơn đoán mò không mở được đơn
 * người khác. Chi tiết cũng không bao giờ trả về họ tên hay số nhà — chỉ tỉnh/thành và số điện
 * thoại đã che bớt.
 *
 * Lưu ý về quyền riêng tư: từ 2026-12-09 chủ shop chọn cho tra bằng số điện thoại, nên ai biết
 * số của một người đều xem được lịch sử mua của người đó. Giới hạn tần suất bên dưới cản việc
 * quét hàng loạt, chứ không cản được một lần tra có chủ đích.
 */
export async function POST(req: Request) {
  const parsed = trackRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "not-found" }, 404);
  const { phone, orderRef } = parsed.data;

  // Hai thùng riêng: xem chi tiết các đơn của chính mình không được ăn vào hạn mức tra danh sách,
  // và ngược lại việc quét danh sách không bị che lấp bởi các lần xem chi tiết.
  const bucket = orderRef ? "track" : "track-list";
  const rl = rateLimit(`${bucket}:${clientIp(req)}`, limitFor(10), 10 * 60_000);
  if (!rl.ok) return json({ error: "rate-limited" }, 429, { "Retry-After": String(rl.retryAfter) });

  try {
    if (!orderRef) {
      const orders = await getOrderBackend().listOrdersByPhone(phone, LIST_LIMIT);
      // null = nguồn đơn không tra theo số điện thoại được. Nói thẳng là chưa dùng được, thay vì
      // trả danh sách rỗng khiến khách tưởng mình chưa từng đặt đơn nào.
      if (orders === null) return json({ error: "unsupported" }, 503);
      return json({ orders });
    }

    const order = await getOrderBackend().getOrder(orderRef.replace(/^#/, "").toUpperCase());
    if (!order || last9(order.customerPhone) !== last9(phone)) return json({ error: "not-found" }, 404);
    return json({
      order: {
        ref: order.ref,
        createdAt: order.createdAt,
        status: order.status,
        financialStatus: order.financialStatus,
        fulfillment: order.fulfillment,
        payment: order.payment,
        lines: order.lines.map((l) => ({ name: l.name, variantTitle: l.variantTitle, quantity: l.quantity, lineTotal: l.lineTotal })),
        subtotal: order.subtotal,
        discount: order.discount,
        shippingFee: order.shippingFee,
        total: order.total,
        phoneMasked: maskPhone(order.customerPhone),
        province: order.shippingAddress ? provinceName(order.shippingAddress.provinceCode) : null,
        simulated: order.simulated,
        shipment: order.shipment ?? null,
      },
    });
  } catch (e) {
    return handleError(e, "track");
  }
}
