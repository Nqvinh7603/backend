import { profile } from "@/features/about/profile";
import { SITE_HOST } from "@/lib/seo";

// Chính sách mua và hoàn tiền (/purchase-policy/): gom vào một trang những điều người mua cần biết, đúng như PaymentService đang
// chạy. Tên mục theo Luật Thương mại điện tử 2025, Điều 11 khoản 3 và Nghị định 248/2026, Điều 8 tới 11, 15, 16; giỏ hàng trỏ thẳng
// vào từng mục (features/cart/policies.ts). Giá không chép vào đây (đổi trong admin), chỉ trỏ sang Chính sách gói. Quy tắc hoàn tiền giống hệt Điều khoản (content.ts).
const EMAIL = profile.links.email;
const MAIL = `[${EMAIL}](mailto:${EMAIL})`;

export const purchaseVi = `
## Người bán

SteelReed (${SITE_HOST}), site học và ôn phỏng vấn Java backend do đội ngũ SteelReed vận hành tại Việt Nam. Liên hệ: ${MAIL}.

SteelReed chỉ bán quyền dùng nội dung trên site: Pro, Pro Max, combo, sổ tay và khoá học. Không có hàng giao tận nơi.

## Chính sách giá

- Giá từng gói và ưu đãi đang chạy nằm ở [Chính sách gói](/pro/chinh-sach/) và ở trang thanh toán, tính bằng đồng Việt Nam. Giá khoá học ghi ở trang của khoá học.
- Giá đang hiện là toàn bộ số tiền bạn trả cho SteelReed, đã gồm thuế. Không có phí giao hàng, phí mở tài khoản hay phí nào khác. Phí chuyển khoản, nếu có, do ngân hàng của bạn thu.
- Đơn giữ nguyên giá lúc tạo trong 24 giờ. Quá 24 giờ chưa trả thì đơn hết hạn, bạn tạo đơn mới.

## Điều kiện và giới hạn

- Thời gian: đặt hàng và dùng được mọi ngày, mọi giờ, trừ lúc site bảo trì hoặc gặp sự cố.
- Khu vực: không giới hạn, dùng được ở nơi có Internet. Nội dung viết bằng tiếng Việt, một phần có bản tiếng Anh.
- Người mua cần có tài khoản SteelReed. Quyền dùng gắn với tài khoản đó, không chuyển cho người khác.
- Số lượng: mỗi đơn một món, số lượng 1. Muốn mua thêm món khác thì đặt đơn mới sau khi thanh toán đơn trước.

## Cách mua

1. Chọn gói ở trang [Gói Pro](/pro/), khoá học hoặc sổ tay. Món bạn chọn nằm trong [Giỏ hàng](/cart/), chưa cần đăng nhập.
2. Xem lại đơn trong giỏ: tên hàng, thời hạn, cách nhận, khuyến mãi, tổng tiền và cách thanh toán. Bạn đổi món, đổi thời hạn, nhập mã giảm giá, chọn cách thanh toán hoặc bỏ món ở đây.
3. Tích ô đồng ý với Điều khoản, Chính sách mua hàng và Quyền riêng tư, đăng nhập rồi bấm **Đặt hàng**. Chưa bấm thì chưa có đơn nào.
4. Quét mã VietQR để trả tiền. Đơn đã đặt xem lại được ở [Lịch sử mua hàng](/me/orders/).

## Thanh toán

- App ngân hàng: mở mục quét mã, quét mã VietQR của đơn. Số tiền và nội dung đã điền sẵn, bạn giữ nguyên.
- Ví MoMo: mở mục quét mã, quét cùng mã VietQR đó.
- Bạn trả một lần cho cả kỳ. SteelReed không lưu thẻ và không tự gia hạn.
- Khoản nào được duyệt trả lại thì SteelReed chuyển khoản về đúng tài khoản bạn đã dùng để trả.

## Cung cấp dịch vụ

- Tiền về đúng số tiền và nội dung thì gói mở ngay trong tài khoản đã mua, thường trong khoảng một phút, và bạn nhận email xác nhận.
- Chưa thấy gói mở, hoặc lỡ sửa số tiền hay nội dung: gửi mã đơn tới ${MAIL}, người vận hành đối soát bằng tay.
- Pro và Pro Max chạy đủ thời hạn ghi trên gói, tính từ lúc đơn được xác nhận. Mua thêm khi gói còn hạn thì thời gian cộng nối tiếp.
- Sổ tay mua một lần, dùng vĩnh viễn trong tài khoản đã mua.
- Khoá học mua một lần, dùng vĩnh viễn trong tài khoản đã mua, gồm cả chương thêm sau này. Khoá học mở theo gói Pro Max thì dừng khi gói đó hết hạn.
- Dùng trên trình duyệt của điện thoại, máy tính bảng hay máy tính. Bạn đăng nhập được trên nhiều thiết bị của mình, mỗi người một tài khoản.
- Mỗi ngày tối đa 60 đáp án Pro khác nhau, và tối đa 200 lượt chạy code trong 24 giờ.

## Thứ tự hiển thị

Hàng hoá xếp theo loại và thời hạn. SteelReed không nhận tiền để ưu tiên hiển thị và không bán hàng qua livestream.

## Chấm dứt dịch vụ và hoàn tiền

- Hết kỳ, gói tự dừng và tài khoản về thành viên miễn phí. Bạn không phải huỷ gì.
- Muốn dừng sớm, bạn cứ ngừng dùng, hoặc tự xoá tài khoản ở cuối trang [Tiến độ](/me/#delete-account). Hợp đồng chấm dứt ngay lúc bạn xoá; thời hạn còn lại, sổ tay và khoá học đã mua bị huỷ, không hoàn tiền.
- Thanh toán là cuối cùng, site không cam kết hoàn tiền.
- Chuyển trùng hay chuyển nhầm (sai số tiền, sai nội dung): gửi email kèm mã đơn trong 7 ngày kể từ khi chuyển. Mỗi trường hợp được xem xét riêng.
- Gói bị thu hồi vì dùng chung tài khoản hay chép hàng loạt, hoặc tài khoản bị khoá vì chửi thề với Otto sau khi đã được cảnh cáo, thì không hoàn tiền.

## Khiếu nại

1. Gửi email tới ${MAIL}, hoặc bấm **Góp ý & báo lỗi** ở chân trang. Ghi mã đơn nếu có, chuyện đã xảy ra và cách bạn muốn được xử lý.
2. Người vận hành đối chiếu đơn, giao dịch chuyển khoản và quyền đã mở trong tài khoản của bạn.
3. Kết quả gửi về email của bạn. Chưa đồng ý thì trả lời ngay thư đó.

SteelReed phản hồi lần đầu trong 2 ngày làm việc và giải quyết trong 7 ngày làm việc, tính từ lúc nhận được khiếu nại. Thời hạn này áp dụng cho lỗi thanh toán, gói chưa mở, chuyển nhầm tiền, lỗi tài khoản, dữ liệu cá nhân và nội dung.

Dữ liệu về đơn hàng được giữ thế nào, xem ở trang [Quyền riêng tư](/privacy/). Các điều còn lại nằm ở [Điều khoản](/terms/).
`;

export const purchaseEn = `
## Seller

SteelReed (${SITE_HOST}), a site for learning Java backend and preparing for interviews, run by the SteelReed team in Vietnam. Contact: ${MAIL}.

SteelReed only sells access to content on the site: Pro, Pro Max, the combo, notebooks and courses. Nothing is shipped.

## Price policy

- The price of each plan and any running offer are on the [Plan policy](/en/pro/policy/) page and at checkout, in Vietnamese dong. A course's price is on its own page.
- The price shown is all you pay SteelReed, tax included. There is no delivery fee, account fee or any other fee. A transfer fee, if any, is charged by your bank.
- An order keeps the price it was created with for 24 hours. After 24 hours without payment it expires and you create a new one.

## Conditions and limits

- Time: you can order and use the site at any hour of any day, except during maintenance or an outage.
- Place: no limit, it works wherever there is Internet. The content is in Vietnamese, part of it also in English.
- The buyer needs a SteelReed account. Access belongs to that account and cannot be passed to someone else.
- Quantity: one item per order, quantity 1. To buy another item, place a new order after you pay the first one.

## How to buy

1. Choose a plan on the [Pro plans](/en/pro/) page, a course or a notebook. It goes into your [cart](/en/cart/), no sign-in needed yet.
2. Check the order in the cart: the item, its length, how it is delivered, any discount, the total and how you pay. You can change the item or its length, enter a discount code, choose how you pay or remove the item there.
3. Tick the box to agree to the Terms, the Purchase policy and the Privacy policy, sign in and press **Place order**. There is no order until you press it.
4. Scan the VietQR code to pay. You can look at a placed order again in your [purchase history](/en/me/orders/).

## Payment

- Banking app: open its scanner and scan the VietQR code of the order. The amount and memo are filled in; leave them as they are.
- MoMo wallet: open its scanner and scan the same VietQR code.
- You pay once for the whole period. SteelReed stores no card and never renews on its own.
- When a repayment is approved, SteelReed transfers it back to the account you paid from.

## Service delivery

- When the transfer arrives with the right amount and memo, the plan opens in the account that bought it, usually within a minute, and you get a confirmation email.
- Plan not open yet, or the amount or memo was changed? Send the order code to ${MAIL} and the operator matches it by hand.
- Pro and Pro Max run for the full period named on the plan, from the moment the order is confirmed. Buying more while a plan runs adds the new period after it.
- Notebooks are bought once and stay in the account that bought them.
- A course is bought once and stays in the account that bought it, including chapters added later. A course opened by a Pro Max plan stops when that plan ends.
- Works in the browser of a phone, tablet or computer. You can sign in on several devices of your own; one account per person.
- Up to 60 different Pro answers a day, and up to 200 code runs in 24 hours.

## Display order

Items are listed by type and length. SteelReed takes no money for a better position and does not sell on livestreams.

## Ending the service and refunds

- When the period ends the plan stops by itself and the account becomes a free member. There is nothing to cancel.
- To stop early, just stop using it, or delete your account at the bottom of the [Progress](/en/me/#delete-account) page. The contract ends the moment you delete it; the time left and any notebooks or courses are lost, with no refund.
- Payments are final; the site does not promise refunds.
- Paid twice or by mistake (wrong amount or memo)? Email the order code within 7 days of the transfer. Each case is looked at individually.
- A plan revoked for account sharing or bulk copying, or an account locked for swearing at Otto after a warning, is not refunded.

## Complaints

1. Email ${MAIL}, or use **Feedback & bugs** in the footer. Include the order code if there is one, what happened and what you would like done.
2. The operator checks the order, the bank transfer and the access opened in your account.
3. You get the result by email. If you disagree, reply to that same email.

SteelReed first replies within 2 working days and settles the complaint within 7 working days of receiving it. This covers payment problems, a plan that did not open, a mistaken transfer, account problems, personal data and content.

How order data is kept is on the [Privacy](/en/privacy/) page. Everything else is in the [Terms](/en/terms/).
`;
