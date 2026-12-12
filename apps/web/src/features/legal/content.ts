import { profile } from "@/features/about/profile";
import { getStrings, type Locale } from "@/lib/i18n";
import { SITE_HOST } from "@/lib/seo";

// Điều khoản sử dụng và Quyền riêng tư, viết theo đúng những gì code đang làm (apps/api, apps/web).
// Đổi cách thu, lưu hay xoá dữ liệu (bảng mới, cookie mới, thời hạn mới) thì sửa trang này và ngày cập nhật cùng lúc.
// Markdown được dựng bằng renderMarkdown (cùng prose với bài viết) ở route.

export type LegalKind = "terms" | "privacy";
export type LegalDoc = { title: string; lead: string; updated: string; body: string };

export const LEGAL_PATHS: Record<LegalKind, string> = { terms: "/terms/", privacy: "/privacy/" };
// Địa chỉ liên hệ công khai ở trang Giới thiệu: xin xoá tài khoản, bản sao dữ liệu, câu hỏi về điều khoản.
export const CONTACT_EMAIL = profile.links.email;

// Tên site theo ngôn ngữ (bản tiếng Anh không mang tên tiếng Việt).
const SITE_NAME = { vi: getStrings("vi").siteTitle, en: getStrings("en").siteTitle };
const UPDATED = { vi: "Cập nhật: 12/12/2026", en: "Updated: 12 December 2026" };

const privacyVi = `
## Ai vận hành site

${SITE_NAME.vi} (${SITE_HOST}) là site ôn phỏng vấn Java backend do đội ngũ SteelReed vận hành tại Việt Nam. Câu hỏi về dữ liệu của bạn, gửi tới [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}).

## Khi bạn chỉ đọc

- Đọc bài viết, thư viện và trang Giới thiệu không cần tài khoản.
- Site không dùng công cụ phân tích của bên thứ ba, không quảng cáo, không gắn mã theo dõi của bên thứ ba. Ngoài nhật ký xem đáp án Pro (mục [Pro](#pro) bên dưới) và câu hỏi đã đọc khi bạn đăng nhập (mục Tiến độ học bên dưới), site chỉ đếm lượt đọc ẩn danh của từng bài.
- **Lượt đọc bài:** khi bạn ở lại một bài khoảng 10 giây hoặc cuộn xuống, trình duyệt gửi tên bài kèm một mã ngẫu nhiên (localStorage \`sr-reader\`), để mỗi người chỉ được đếm một lần mỗi bài mỗi ngày. Máy chủ lưu tên bài, ngày và mã băm có khoá (đổi theo từng ngày) của mã đó và của IP, không lưu IP gốc, và xoá sau 3 ngày. Chỉ con số tổng của mỗi bài được giữ lại.
- Tiến độ (bài đã đọc, thẻ ôn, mục đã lưu…) nằm trong trình duyệt của bạn, ở localStorage với khoá \`vinhnq-progress\`. Khi chưa đăng nhập, dữ liệu này không rời máy bạn.
- Để chống lạm dụng, máy chủ đếm số trang mỗi địa chỉ IP xem trong 10 phút. Bộ đếm chỉ nằm trong bộ nhớ, không ghi xuống đĩa.

## Khi bạn tạo tài khoản

- **Đăng nhập Google:** site nhận từ Google mã định danh tài khoản, email, tên và địa chỉ ảnh đại diện. Site không đọc Gmail, Drive hay danh bạ của bạn.
- **Email và mật khẩu:** site lưu email, họ tên và mật khẩu đã băm bằng bcrypt. Không ai, kể cả người vận hành, đọc được mật khẩu gốc.
- Kèm theo tài khoản: thời điểm tạo, lần đăng nhập gần nhất, vai trò, trạng thái (đang dùng hay bị khoá), ngôn ngữ, lựa chọn nhận email bài mới, và việc bạn đồng ý hay từ chối nhận email ưu đãi (thời điểm và nơi bạn chọn: lúc đăng ký, lời hỏi trên trang hay trang cài đặt).

Dữ liệu này chỉ dùng để đăng nhập, lưu tiến độ và gửi những email nói ở dưới. Site không bán, không cho thuê, không chia sẻ dữ liệu của bạn để quảng cáo.

## Tiến độ học

Khi bạn đăng nhập, dữ liệu trong \`vinhnq-progress\` được đồng bộ lên máy chủ để học tiếp trên máy khác: bài đã đọc và đọc tới đâu, lịch ôn thẻ, câu phỏng vấn đã học, điểm tự chấm khi phỏng vấn thử, bước bài tập đã tick, mục đã lưu, kế hoạch học và số việc đã làm mỗi ngày.

**Câu hỏi đã đọc.** Khi bạn đã đăng nhập và để trang một câu hỏi phỏng vấn (miễn phí hay Pro) mở khoảng 10 giây, máy chủ ghi: tài khoản, câu hỏi, ngày và giờ (mỗi câu một lần mỗi ngày). Không ghi IP hay trình duyệt. Dùng để biết bạn đã học thật, ví dụ khi tính phần thưởng mời bạn bè; không tính vào giới hạn câu Pro mỗi ngày. Tự xoá sau 90 ngày.

## Pro

Tài khoản có ba mức: **khách** (chưa đăng nhập), **thành viên** (mọi tài khoản) và **Pro**. Mỗi câu hỏi phỏng vấn được đánh dấu **miễn phí** hoặc **Pro**. Câu miễn phí (kiến thức phổ biến) hiện đầy đủ đáp án cho mọi thành viên. Câu Pro là bí kíp riêng của người vận hành (tình huống, kinh nghiệm dự án thật, số đo thực tế, đánh đổi, câu hỏi nối tiếp khó, bài thiết kế hệ thống): người chưa có Pro chỉ thấy tiêu đề và chủ đề. Đáp án câu Pro, phỏng vấn thử và chạy code bài tập cần Pro; ôn thẻ thì ai cũng ôn được câu miễn phí, câu Pro chỉ dành cho Pro. Quản trị viên có quyền tương ứng xem được tất cả.

**Xin mở Pro (miễn phí).** Bạn có thể gửi yêu cầu kèm mục tiêu và link LinkedIn hay GitHub (đều không bắt buộc, tối đa 500 ký tự). Người vận hành đọc và duyệt bằng tay. Mỗi tài khoản chỉ có một yêu cầu đang chờ, và số lần gửi mỗi ngày có giới hạn. Site lưu nội dung yêu cầu, link, trạng thái, ghi chú khi duyệt hay từ chối, ai duyệt và các mốc thời gian. Pro cũng có thể được quản trị viên tặng trực tiếp hoặc đi kèm lời mời.

**Mua Pro.** Khi bạn tạo đơn, site lưu mã đơn (cũng là nội dung chuyển khoản), gói, số tiền, trạng thái, các mốc thời gian (tạo, báo đã chuyển, xác nhận, huỷ) và người xác nhận. Bạn chuyển khoản trong ứng dụng ngân hàng hoặc MoMo của mình bằng mã VietQR; site không thu, không thấy và không lưu thẻ, số tài khoản hay mật khẩu ngân hàng của bạn. Đơn được giữ chừng nào còn cần cho việc đối soát, kế toán và giải quyết khiếu nại, tối đa 5 năm. Quyền Pro (nguồn, ngày bắt đầu, ngày hết hạn, người cấp, ghi chú) được giữ cùng tài khoản.

**Nhật ký xem đáp án Pro.** Mỗi khi bạn mở đáp án của một câu Pro, máy chủ ghi: tài khoản, câu hỏi, ngày và giờ, mã băm có khoá của địa chỉ IP, quốc gia do Cloudflare báo (\`cf-ipcountry\`), mã băm của trình duyệt (user-agent) và của phiên đăng nhập. Site không lưu IP gốc. Nhật ký dùng để:

- tính giới hạn **60 câu Pro khác nhau mỗi ngày** (mở lại câu đã xem trong ngày không tính thêm; đếm lại từ 0 giờ theo giờ Việt Nam);
- phát hiện dùng chung tài khoản hay tải nội dung hàng loạt (nhiều quốc gia hay nhiều phiên trong một ngày, mở quá nhiều câu trong vài phút). Khi có dấu hiệu, quản trị viên nhận cảnh báo, xem được lịch sử xem của tài khoản đó và có thể thu hồi Pro.

Nhật ký tự xoá sau 90 ngày.

**Dấu bảo vệ.** Vùng đáp án câu Pro hiện mờ email của người đang xem và ngày xem, cả khi in. Trong vùng này không bôi đen và chép chữ được; khối code vẫn chép được bằng nút Chép, và đoạn chép kèm một dòng ghi nguồn có email của bạn.

## Cookie và bộ nhớ trình duyệt

Site chỉ dùng cookie cần cho đăng nhập và bảo mật, không dùng cookie quảng cáo.

| Tên | Để làm gì |
| --- | --- |
| \`SESSION\` | Giữ bạn đăng nhập. HttpOnly, nên mã JavaScript không đọc được. Phiên hết hạn sau 30 ngày không dùng. |
| \`XSRF-TOKEN\` | Chống giả mạo yêu cầu (CSRF) khi bạn gửi form. |
| \`sob_next\` | Nhớ trang bạn định mở trước khi đi đăng nhập Google, tự hết hạn sau 10 phút. |
| \`sr_onb\` | Ghi nhận bạn vừa xong (hoặc bỏ qua) bước làm quen, để không bị đưa lại bước đó; tự hết hạn sau 1 ngày. |
| \`sr_mc\` | Chỉ khi bạn tích ô nhận email ưu đãi rồi đăng ký bằng Google: mang lựa chọn đó qua bước Google, tự hết hạn sau 10 phút và bị xoá ngay khi tài khoản được tạo. |
| localStorage \`sr-banner-dismissed\` | Banner thông báo trên đầu trang bạn đã đóng, để không hiện lại. |
| localStorage \`vinhnq-progress\` | Tiến độ học. |
| localStorage \`book-reading\` | Chương sách đang đọc dở và vị trí cuộn. |
| localStorage \`sr-reader\` | Mã ngẫu nhiên để một lượt đọc bài chỉ được đếm một lần mỗi ngày. |
| localStorage \`theme\`, \`sidebar\` | Giao diện sáng hay tối, menu bên đang thu gọn hay mở. |

Cloudflare, nơi mọi lượt truy cập đi qua, có thể đặt thêm cookie kỹ thuật của họ để chống bot.

## Email

- **Thư về tài khoản:** xác nhận email, đặt lại mật khẩu, lời mời tham gia. Những thư này luôn được gửi khi bạn yêu cầu.
- **Thư về Pro:** yêu cầu Pro được duyệt hay bị từ chối, Pro bị thu hồi, Pro sắp hết hạn (7 ngày trước) và xác nhận đã nhận tiền. Khi bạn gửi yêu cầu Pro hay báo đã chuyển khoản, người vận hành nhận một thư kèm email của bạn.
- **Email ưu đãi (voucher, ưu đãi Pro, bài mới) chỉ gửi khi bạn đồng ý trước.** Bạn đồng ý bằng cách tự tích ô "Nhận voucher, ưu đãi Pro và bài mới qua email" lúc đăng ký (ô luôn để trống sẵn), bấm "Nhận ưu đãi" ở lời hỏi trên trang Hôm nay, hoặc bật ở trang [Tiến độ](/me/). Không trả lời, hay đóng lời hỏi, không bao giờ được tính là đồng ý. Site lưu thời điểm và nơi bạn đồng ý.
- **Tối đa 2 email ưu đãi mỗi tháng** cho mỗi người (tính theo tháng dương lịch), kể cả thư nhắc học. Thư về tài khoản và về Pro ở trên không tính vào số này.
- **Rút lại đồng ý bất cứ lúc nào:** bấm link hủy nhận ở cuối mỗi thư (hỗ trợ hủy một chạm theo chuẩn RFC 8058 ngay trong ứng dụng email), tắt "Email ưu đãi" ở trang [Tiến độ](/me/), hoặc bấm "Không, cảm ơn" ở lời hỏi. Sau đó site không gửi email ưu đãi nào nữa và không hỏi lại.
- **Thư báo bài mới:** chỉ khi bạn tự bật; bật nó cũng là đồng ý nhận email ưu đãi. Bạn tắt riêng được ở trang [Tiến độ](/me/).
- Thư đi qua máy chủ gửi thư của Gmail (Google). Bản sao mỗi thư nằm trong hàng đợi gửi 30 ngày rồi bị xoá.

## Đóng góp

Góp ý và câu hỏi bạn đề xuất ở cuối bài được lưu cùng tài khoản của bạn. Câu hỏi được duyệt sẽ hiện công khai dưới bài, kèm tên bạn.

Với [chương trình đóng góp](/contribute/), site lưu thêm chủ đề, bối cảnh bạn ghi (bị hỏi ở đâu, khi nào), tên ghi công, phiên bản điều khoản người đóng góp và thời điểm bạn đồng ý. Trên nội dung được nhận chỉ hiện tên ghi công bạn chọn (hoặc không tên nếu ẩn danh), không bao giờ hiện email. Bối cảnh chỉ biên tập viên đọc.

## Bình luận

- Viết bình luận dưới bài viết và câu hỏi phỏng vấn cần đăng nhập. Bình luận hiện ngay, kèm tên (chữ đầu tiên của họ tên), ảnh đại diện và thời điểm đăng. Bình luận dưới bài viết ai cũng đọc được; dưới câu hỏi phỏng vấn thì chỉ người đã đăng nhập.
- Site lưu nội dung bình luận, bài hay câu hỏi nó thuộc về, thời điểm đăng và sửa. Để chống spam, site đếm số bình luận mỗi tài khoản gửi trong 20 giây và trong một giờ.
- Khi bạn bấm **Báo cáo**, site lưu tài khoản của bạn, lý do và ghi chú kèm bình luận đó. Người bị báo cáo không thấy ai báo cáo. Bình luận có 3 người báo cáo sẽ tạm ẩn để quản trị xem lại.
- Quản trị viên (người có quyền kiểm duyệt) xem được email của người viết bình luận bị báo cáo, có thể giữ lại, xoá bình luận, hoặc chặn tài khoản không cho bình luận nữa. Mọi quyết định đều ghi nhật ký.
- Bạn sửa được bình luận của mình trong 15 phút và xoá bất cứ lúc nào. Bình luận đã xoá bị xoá nội dung ngay, chỉ còn dòng "đã bị xoá" nếu nó có trả lời.

## Hồ sơ công khai và Bảng xếp hạng

- Hồ sơ học **mặc định riêng tư**. Chỉ khi bạn tự chọn tên người dùng và bật **Công khai hồ sơ** ở trang [Tiến độ](/me/), trang \`/u/<tên>\` mới mở cho mọi người: tên, ảnh đại diện, ngày tham gia, chuỗi ngày học, số câu phỏng vấn đã học, số chặng xong, số thuật ngữ đã ôn và hoạt động 14 ngày gần đây. Email và nội dung chi tiết của tiến độ không bao giờ hiện ra. Trang hồ sơ công khai có thể được máy tìm kiếm (Google…) lập chỉ mục; tắt công khai thì trang thành "không tìm thấy" và rơi khỏi kết quả tìm kiếm sau một thời gian.
- Các số này do máy chủ tính từ tiến độ đã đồng bộ, lưu tạm trong bảng số liệu và tính lại vài phút một lần.
- Thành viên có học trong kỳ có mặt trên [Bảng xếp hạng](/leaderboard/) của SteelReed (theo tuần và mọi lúc, theo chuỗi ngày, số câu hỏi và điểm Thử thách), tính lại 15 phút một lần; trang bảng không cho máy tìm kiếm lập chỉ mục. Ảnh đại diện và tên rút gọn của thành viên đang học (tên gọi + chữ cái đầu của họ, vd. "Nguyễn Phương Duy" hiện là "Duy N.") được hiện công khai trên bảng, không kèm email; chỉ hồ sơ công khai mới hiện tên đầy đủ và có link tới trang hồ sơ. Tài khoản quản trị (chủ site, quản trị viên) không lên bảng. Bạn tắt được bất cứ lúc nào: bật **Ẩn tôi khỏi bảng xếp hạng** ở trang [Tiến độ](/me/) (hoặc "Ẩn tôi" trên thanh báo lần đầu), bạn rời mọi bảng ngay. Tắt công khai thì trang hồ sơ trả "không tìm thấy" và trên bảng chỉ còn tên rút gọn, không link.

## Máy chủ và bên thứ ba

- Site chạy trên một máy chủ ảo (VPS): Next.js, Spring Boot và cơ sở dữ liệu PostgreSQL. Máy chủ không mở cổng ra Internet, mà nhận truy cập qua Cloudflare Tunnel.
- **Cloudflare** đứng trước site (CDN, chống tấn công), nên xử lý địa chỉ IP và thông tin của mọi lượt truy cập theo chính sách của Cloudflare.
- **Google** xử lý việc đăng nhập Google và gửi email. Ảnh đại diện Google của bạn được tải thẳng từ máy chủ của Google.
- **Anthropic** (Claude): khi bạn dùng Phỏng vấn với AI chấm, câu hỏi, đáp án của SteelReed và câu trả lời bạn gõ được gửi tới API của Anthropic để chấm. Site không gửi tên, email hay mã tài khoản của bạn. Câu trả lời và kết quả chấm được lưu trong lịch sử của bạn; bạn tự xoá được từng lượt ở trang Phỏng vấn với AI chấm (xoá tài khoản cũng xoá hết).
- **Anthropic** (Claude), cho Hỏi Otto: khi bạn hỏi Otto, câu hỏi, vài tin nhắn trước đó trong cuộc trò chuyện và trích đoạn bài SteelReed liên quan được gửi tới API của Anthropic để trả lời. Site không gửi tên, email hay mã tài khoản. Câu hỏi và câu trả lời được lưu 30 ngày để quản trị viên xem mẫu ẩn danh nhằm cải thiện chất lượng, rồi tự xoá (xoá tài khoản cũng xoá ngay).

## Lưu bao lâu

- Tài khoản, tiến độ, đóng góp và bình luận: tới khi bạn tự xoá tài khoản (bình luận thì bạn tự xoá riêng được). Báo cáo bình luận: cùng thời gian với bình luận đó.
- Phiên đăng nhập: hết hạn sau 30 ngày không dùng.
- Lượt đăng nhập bằng mật khẩu (email, địa chỉ IP, đúng hay sai): xoá sau 1 ngày. Dùng để chặn đoán mật khẩu.
- Mã trong link xác nhận và đặt lại mật khẩu: chỉ lưu dạng băm, xoá 7 ngày sau khi hết hạn.
- Thư đã gửi: 30 ngày.
- Yêu cầu Pro và quyền Pro: cùng thời gian với tài khoản. Đơn thanh toán: chừng nào còn cần cho kế toán và khiếu nại, tối đa 5 năm; khi tài khoản bị xoá, đơn chỉ còn mã đơn, gói, số tiền, ngày và trạng thái, không còn gắn với bạn.
- Nhật ký xem đáp án Pro: 90 ngày.
- Câu hỏi đã đọc khi đăng nhập: 90 ngày.
- Thao tác quản trị (đổi vai trò, duyệt hay thu hồi Pro, xác nhận đơn, khoá tài khoản, duyệt đóng góp…) được ghi nhật ký để kiểm tra lại khi cần.
- Người vận hành site xem được bản tóm tắt hoạt động của một tài khoản (đăng nhập, tiến độ, thanh toán; với bảng cá nhân chỉ là số lượng, không xem nội dung) để hỗ trợ và chống lạm dụng; mỗi lần xem đều được ghi nhật ký.
- Để hỗ trợ và xử lý sự cố, người vận hành site có thể đăng nhập vào tài khoản của bạn (tối đa 30 phút mỗi lần, không đổi được email, mật khẩu hay thanh toán); mỗi phiên như vậy đều được ghi nhật ký.

## Quyền của bạn

- **Xem và mang đi:** tiến độ nằm sẵn trong trình duyệt của bạn. Muốn bản sao mọi dữ liệu site giữ về bạn, gửi email cho người vận hành.
- **Sửa:** bật hay tắt email ưu đãi và email bài mới ở trang [Tiến độ](/me/). Muốn đổi tên hay email, gửi email cho người vận hành.
- **Xoá tài khoản:** tự xoá ở cuối trang [Tiến độ](/me/#delete-account): gõ XOA, rồi nhập mật khẩu (tài khoản có mật khẩu) hoặc đăng nhập lại bằng Google trong 10 phút trước đó. Việc xoá có hiệu lực ngay và không hoàn tác được:
  - Bị xoá: tài khoản, tiến độ đã đồng bộ, câu đã lưu, bảng cá nhân, hồ sơ dự án, đóng góp, bình luận (cùng các trả lời dưới bình luận đó), lượt chạy code, lượt dùng thử, mã giới thiệu, khoá IDE, mọi phiên đăng nhập và cookie phiên trên trình duyệt đang dùng.
  - Thời hạn Pro còn lại bị huỷ, không hoàn tiền.
  - Được giữ nhưng không còn gắn với bạn: đơn thanh toán (cho kế toán, như mục Lưu bao lâu), lượt giới thiệu đã thưởng cho người mời bạn, dòng nhật ký quản trị (bỏ email trong đó).
  - Bạn nhận một email xác nhận đã xoá. Chủ site và quản trị viên phải được hạ vai trò trước khi tự xoá.
  - Không tự xoá được thì gửi email từ chính địa chỉ của tài khoản tới [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}). Tiến độ trong trình duyệt thì bạn tự xoá bằng cách xoá dữ liệu site.
- Bạn có thể rút lại sự đồng ý bất cứ lúc nào bằng cách hủy nhận email hoặc xoá tài khoản.

## Luật áp dụng

Site xử lý dữ liệu cá nhân theo pháp luật Việt Nam về bảo vệ dữ liệu cá nhân, trong đó có Nghị định 13/2023/NĐ-CP. Đây là site nhỏ, trang này mô tả đúng những gì site đang làm, không phải tư vấn pháp lý.

## Thay đổi

Khi cách xử lý dữ liệu thay đổi, trang này và ngày cập nhật ở trên đổi theo. Xem thêm [Điều khoản sử dụng](/terms/).
`;

const privacyEn = `
## Who runs this site

${SITE_NAME.en} (${SITE_HOST}) is a Java backend interview-prep site run by the SteelReed team in Vietnam. Send questions about your data to [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}).

## When you only read

- Posts, the library and the About page need no account.
- The site uses no third-party analytics, no ads and no third-party tracking code. Besides the Pro answer view log (under [Pro](#pro) below) and the questions you read while signed in (under Learning progress below), it only counts anonymous reads per post.
- **Post reads:** when you stay on a post for about 10 seconds or scroll down, your browser sends the post name with a random id (localStorage \`sr-reader\`), so each reader counts once per post per day. The server stores the post name, the day and keyed hashes (changing every day) of that id and of your IP, never the raw IP, and deletes them after 3 days. Only each post's total is kept.
- Your progress (posts read, review cards, saved items…) lives in your browser, in localStorage under the key \`vinhnq-progress\`. While you are signed out, it never leaves your device.
- To prevent abuse, the server counts how many pages each IP address views in a 10-minute window. The counter lives in memory only and is never written to disk.

## When you create an account

- **Sign in with Google:** the site receives your Google account ID, email, name and profile picture URL. It cannot read your Gmail, Drive or contacts.
- **Email and password:** the site stores your email, name and a bcrypt hash of your password. Nobody, the operator included, can read the original password.
- Alongside the account: when it was created, your last sign-in, your role, its status (active or disabled), your language, whether you want new-post emails, and whether you agreed to or declined offer emails (when, and where you chose: at sign-up, from the on-site prompt or in settings).

This data is used only to sign you in, save your progress and send the emails below. It is never sold, rented or shared for advertising.

## Learning progress

When you are signed in, the data in \`vinhnq-progress\` syncs to the server so you can continue on another device: posts read and how far, the review-card schedule, interview questions learned, self-scores from mock interviews, exercise steps ticked, saved items, your study plan and a daily activity count.

**Questions read.** When you are signed in and keep an interview question page (free or Pro) open for about 10 seconds, the server records your account, the question, the day and the time (each question once per day). No IP or browser data is stored. It shows that you really studied, for example when settling invite rewards, and never counts toward the daily Pro limit. Deleted automatically after 90 days.

## Pro

Accounts come in three tiers: **guest** (signed out), **member** (any account) and **Pro**. Each interview question is marked **free** or **Pro**. Free questions (common knowledge) show the full answer to every member. Pro questions are the operator's own playbook (scenarios, real-project experience, measured numbers, trade-offs, tricky follow-ups, system-design cases): without Pro you see only the title and topic. Pro answers, mock interviews and running exercise code need Pro; card review covers free questions for everyone and Pro questions for Pro members. Admins with the matching permission can see everything.

**Request Pro (free).** You can send a request with a goal and a LinkedIn or GitHub link (both optional, 500 characters at most). The operator reads and decides by hand. Each account has at most one pending request, and the number of requests per day is limited. The site stores the request text, the link, its status, the note given on approval or rejection, who decided and the timestamps. Pro can also be gifted directly by an admin or come with an invitation.

**Buy Pro.** When you create an order, the site stores the order code (which is also the transfer memo), the plan, the amount, the status, the timestamps (created, marked as paid, confirmed, cancelled) and who confirmed it. You pay in your own banking app or MoMo with a VietQR code; the site never collects, sees or stores your card, account number or banking password. Orders are kept as long as needed for reconciliation, accounting and disputes, at most 5 years. Your Pro entitlement (source, start date, end date, who granted it, note) is kept with your account.

**Pro answer view log.** Each time you open the answer of a Pro question, the server records: your account, the question, the day and time, a keyed hash of your IP address, the country reported by Cloudflare (\`cf-ipcountry\`), a hash of your browser's user-agent and a hash of your session. The raw IP is not stored. The log is used to:

- enforce the limit of **60 different Pro questions per day** (reopening a question you already viewed that day does not count again; the count resets at midnight Vietnam time);
- detect shared accounts or bulk downloading (several countries or sessions in one day, many questions within a few minutes). When that happens, an admin is alerted, can see that account's view history and may revoke Pro.

The log is deleted automatically after 90 days.

**Protection marks.** Pro answer areas show a faint overlay of the viewer's email and the date, also when printed. Text in these areas cannot be selected or copied; code blocks can still be copied with the Copy button, and the copied code carries a source line with your email.

## Cookies and browser storage

The site only uses cookies needed for signing in and security, no advertising cookies.

| Name | What it is for |
| --- | --- |
| \`SESSION\` | Keeps you signed in. HttpOnly, so JavaScript cannot read it. The session ends after 30 days without use. |
| \`XSRF-TOKEN\` | Protects forms against cross-site request forgery (CSRF). |
| \`sob_next\` | Remembers the page you were opening before signing in with Google; expires after 10 minutes. |
| \`sr_onb\` | Notes that you just finished (or skipped) the onboarding steps, so you are not sent back to them; expires after 1 day. |
| \`sr_mc\` | Only when you tick the offer-email box and sign up with Google: carries that choice through the Google step, expires after 10 minutes and is deleted as soon as the account is created. |
| localStorage \`sr-banner-dismissed\` | The top-of-page notice you closed, so it does not come back. |
| localStorage \`vinhnq-progress\` | Learning progress. |
| localStorage \`book-reading\` | The book chapter you are reading and your scroll position. |
| localStorage \`sr-reader\` | A random id so a post read counts once per day. |
| localStorage \`theme\`, \`sidebar\` | Light or dark theme, and whether the side menu is collapsed. |

Cloudflare, which every request passes through, may set its own technical cookies to fight bots.

## Email

- **Account emails:** email confirmation, password reset and invitations. These are sent whenever you ask for them.
- **Pro emails:** your Pro request approved or rejected, Pro revoked, Pro expiring (7 days before) and payment confirmed. When you request Pro or mark an order as paid, the operator gets an email with your address.
- **Offer emails (vouchers, Pro offers, new posts) are sent only with your prior consent.** You agree by ticking "Get vouchers, Pro offers and new posts by email" at sign-up (the box is always unticked), pressing "Get offers" on the prompt on the Today page, or turning it on on the [Progress](/en/me/) page. Not answering, or closing the prompt, never counts as consent. The site records when and where you agreed.
- **At most 2 offer emails a month** per person (calendar month), study reminders included. Account and Pro emails above do not count toward this.
- **Withdraw any time:** use the unsubscribe link at the end of every email (RFC 8058 one-click unsubscribe works from your mail app), turn "Offer emails" off on the [Progress](/en/me/) page, or press "No, thanks" on the prompt. After that the site sends no offer emails and does not ask again.
- **New-post emails:** only if you turn them on; turning them on also counts as agreeing to offer emails. You can turn them off on their own on the [Progress](/en/me/) page.
- Mail goes out through Gmail's mail servers (Google). A copy of each email stays in the send queue for 30 days, then is deleted.

## Contributions

Feedback and questions you suggest at the end of a post are stored with your account. Accepted questions are shown publicly under the post, with your name.

For the [contributor program](/en/contribute/), the site also stores the topic, the context you write (where and when you were asked), the credit name, the contributor terms version and when you accepted it. Accepted content shows only the credit name you chose (or no name if anonymous), never your email. Only editors read the context.

## Comments

- Writing comments under posts and interview questions needs an account. Comments appear right away with your name (the first word of it), profile picture and the time posted. Comments under posts are readable by anyone; under interview questions only by signed-in members.
- The site stores the comment, the post or question it belongs to, and when it was posted and edited. To fight spam, it counts how many comments each account sends within 20 seconds and within an hour.
- When you press **Report**, the site stores your account, the reason and any note with that comment. The author never sees who reported them. A comment reported by 3 people is hidden until a moderator reviews it.
- Moderators (accounts with the moderation permission) can see the email of the author of a reported comment, keep or delete it, or stop an account from commenting. Every decision is logged.
- You can edit your own comment for 15 minutes and delete it at any time. A deleted comment loses its text at once; only a "deleted" line stays if it has replies.

## Public profile and leaderboard

- Your learning profile is **private by default**. Only when you choose a username and turn on **Make my profile public** on the [Progress](/en/me/) page does \`/u/<name>\` open to everyone: your name, profile picture, join date, day streak, interview questions learned, stages completed, terms reviewed and the last 14 days of activity. Your email and the details of your progress are never shown. A public profile page may be indexed by search engines (Google…); make it private and the page answers "not found" and drops out of search results over time.
- The server computes these numbers from your synced progress, keeps them in a stats table and recomputes them every few minutes.
- Members who studied in the period appear on the SteelReed [Leaderboard](/en/leaderboard/) (weekly and all time, by streak, by questions and by challenge points), recomputed every 15 minutes; the board itself is not indexed by search engines. The profile pictures and short names of active members (given name plus the initial of the family name, e.g. "Nguyễn Phương Duy" shows as "Duy N.") are shown publicly on the board, never emails; only a public profile shows the full name and gets a link to its profile page. Admin accounts (owner, administrators) are not on the board. You can opt out at any time: turn on **Hide me from the leaderboard** on the [Progress](/en/me/) page (or "Hide me" on the first-time notice) and you leave every board at once. Make the profile private and the page answers "not found" and the board shows only your short name, without a link.

## Hosting and third parties

- The site runs on one virtual private server (VPS): Next.js, Spring Boot and a PostgreSQL database. The server opens no ports to the Internet; traffic reaches it through a Cloudflare Tunnel.
- **Cloudflare** sits in front of the site (CDN, attack protection), so it processes the IP address and request details of every visit under Cloudflare's own policies.
- **Google** handles Google sign-in and sends email. Your Google profile picture loads directly from Google's servers.
- **Anthropic** (Claude): when you use the AI-graded mock interview, the question, SteelReed's answer and the answer you type are sent to Anthropic's API for grading. The site sends no name, email or account ID. Your answers and their grading are kept in your history; you can delete each interview on the AI-graded mock interview page (deleting your account removes them all).
- **Anthropic** (Claude), for Ask Otto: when you ask Otto, your question, a few earlier messages of the conversation and excerpts of related SteelReed articles are sent to Anthropic's API to answer it. The site sends no name, email or account ID. Questions and answers are kept 30 days so admins can review anonymous samples to improve quality, then deleted automatically (deleting your account deletes them at once).

## How long data is kept

- Account, progress, contributions and comments: until you delete your account (you can delete single comments yourself). Comment reports: as long as the comment.
- Sign-in sessions: end after 30 days without use.
- Password sign-in attempts (email, IP address, success or failure): deleted after 1 day. They are used to block password guessing.
- Codes in confirmation and password-reset links: stored only as hashes, deleted 7 days after they expire.
- Sent emails: 30 days.
- Pro requests and entitlements: as long as the account. Payment orders: as long as needed for accounting and disputes, at most 5 years; once the account is deleted an order keeps only its code, plan, amount, dates and status, no longer linked to you.
- Pro answer view log: 90 days.
- Questions read while signed in: 90 days.
- Admin actions (role changes, approving or revoking Pro, confirming orders, disabling accounts, reviewing contributions…) are logged so they can be checked later.
- The site operator can view a summary of an account's activity (sign-ins, progress, payments; for personal boards only the counts, never the content) for support and abuse prevention; every view is logged.
- For support and troubleshooting, the site operator may sign in as your account (at most 30 minutes at a time, without access to your email, password or payments); every such session is logged.

## Your rights

- **See and take your data:** your progress is already in your browser. For a copy of everything the site holds about you, email the operator.
- **Correct it:** turn offer emails and new-post emails on or off on the [Progress](/en/me/) page. To change your name or email, email the operator.
- **Delete your account:** do it yourself at the bottom of the [Progress](/en/me/#delete-account) page: type DELETE, then enter your password (password accounts) or sign in again with Google within the 10 minutes before. Deletion takes effect at once and cannot be undone:
  - Deleted: the account, synced progress, saved items, personal boards, project dossiers, contributions, comments (with the replies under them), code runs, trial uses, your referral code, IDE tokens, every sign-in session and the session cookies in the browser you use.
  - Any remaining Pro time is forfeited, with no refund.
  - Kept but no longer linked to you: payment orders (for accounting, as in How long data is kept), the referral reward already paid to whoever invited you, admin log lines (with any email removed).
  - You get one email confirming the deletion. Site owners and admins must be demoted before they can delete themselves.
  - If you cannot do it yourself, email [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}) from the account's own address. Progress kept in your browser you can clear yourself by clearing the site's data.
- You can withdraw consent at any time by unsubscribing or deleting your account.

## Applicable law

The site handles personal data under Vietnamese personal data protection law, including Decree 13/2023/ND-CP. This is a small site; this page describes what the site actually does and is not legal advice.

## Changes

When the way data is handled changes, this page and the date above change with it. See also the [Terms of use](/en/terms/).
`;

const termsVi = `
## Site này là gì

${SITE_NAME.vi} là site giúp ôn phỏng vấn Java backend: bài viết, lộ trình, câu hỏi phỏng vấn, mô phỏng hệ thống và bài tập. Site do đội ngũ SteelReed vận hành. Khi dùng site, bạn đồng ý với các điều dưới đây.

## Tài khoản

- Phần đọc mở cho mọi người; lộ trình, phỏng vấn, mô phỏng và bài tập cần đăng nhập (miễn phí). Một số phần cần Pro (xem dưới).
- Mỗi người một tài khoản, dùng email thật của bạn. Giữ mật khẩu cho riêng mình.
- Có lúc site chỉ nhận người được mời.
- Người vận hành có thể khoá tài khoản dùng site sai mục đích (xem dưới).

## Pro

- Mỗi câu hỏi phỏng vấn là **miễn phí** (đáp án đầy đủ cho mọi thành viên) hoặc **Pro** (chưa có Pro chỉ thấy tiêu đề và chủ đề). Đáp án câu Pro, phỏng vấn thử, chạy code bài tập và ôn thẻ câu Pro cần **Pro**.
- Có Pro bằng ba cách: gửi **Xin mở Pro** (miễn phí, người vận hành duyệt bằng tay, có thể từ chối mà không cần nêu lý do), được quản trị viên tặng hay kèm lời mời, hoặc mua.
- **Giá:** từ 00:00 ngày 13/12/2026 (giờ Việt Nam): gói 7 ngày 19.000đ, 1 tháng 45.000đ, 3 tháng 109.000đ, 12 tháng 199.000đ, trọn đời 299.000đ. Trước đó, giá và ưu đãi ra mắt ghi ở trang [Gói và quyền lợi](/pro/); gói 3 tháng trả tiền trước 13/12/2026 được tặng thêm 1 tháng. Giá có thể đổi; đơn đã tạo giữ nguyên giá lúc tạo.
- **Thanh toán:** chuyển khoản qua mã VietQR (mọi ứng dụng ngân hàng hoặc MoMo) tới tài khoản NGUYEN QUANG VINH, ghi đúng mã đơn ở nội dung chuyển khoản. Đơn chưa trả hết hạn sau 24 giờ. Pro bắt đầu sau khi người vận hành xác nhận đã nhận tiền (bằng tay, thường trong ngày); đang có Pro thì thời hạn được cộng nối tiếp.
- **Hoàn tiền:** thanh toán là cuối cùng, site không cam kết hoàn tiền. Chuyển trùng hay chuyển nhầm (sai số tiền, sai nội dung): gửi email tới [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}) kèm mã đơn trong 7 ngày kể từ khi chuyển; mỗi trường hợp được xem xét riêng.
- **Gia hạn, nâng cấp, mã giảm giá:** xem [Chính sách gói & nâng cấp](/pro/chinh-sach/).
- **Không tự gia hạn:** trả một lần cho cả kỳ, không trừ tiền định kỳ. Hết kỳ, tài khoản trở về thành viên thường.
- **Pro là của riêng bạn:** không cho người khác dùng chung tài khoản, không tải hàng loạt, chép lại hay đăng lại đáp án ở nơi khác. Mỗi ngày mở được tối đa 60 câu Pro khác nhau. Đáp án câu Pro hiện mờ email của bạn và chặn chép chữ, để truy được nguồn khi nội dung bị đăng lại.
- Site ghi nhật ký xem đáp án Pro như ở trang [Quyền riêng tư](/privacy/). Khi có dấu hiệu dùng chung hay tải hàng loạt, người vận hành có thể thu hồi Pro; thu hồi vì lạm dụng thì không hoàn tiền.
- Site gửi email khi yêu cầu Pro được duyệt hay bị từ chối, khi Pro bị thu hồi, 7 ngày trước khi Pro hết hạn và khi xác nhận đã nhận tiền.

## Dùng site cho đúng

- Không tấn công, dò lỗ hổng hay làm quá tải site.
- Không tải hàng loạt nội dung bằng công cụ tự động. Site giới hạn số trang khách xem trong một khoảng thời gian, và số câu Pro mỗi ngày.
- Không gửi đóng góp rác, quảng cáo, hoặc nội dung vi phạm pháp luật hay quyền của người khác.

## Bản quyền nội dung

- Bài viết, câu hỏi và đáp án, sơ đồ, mô phỏng và bài tập trên site thuộc bản quyền tác giả.
- Khi trích dẫn, xin ghi nguồn kèm liên kết tới trang gốc. Không chép lại toàn bộ hay phần lớn nội dung để đăng nơi khác hoặc bán.
- Đoạn code trong bài, bạn dùng thoải mái để học và làm bài tập.
- Tên và logo công nghệ (Java, Spring, Kafka…) thuộc chủ sở hữu của chúng.

## Đóng góp của bạn

Bạn giữ quyền với góp ý và câu hỏi mình gửi. Khi gửi, bạn cho phép site hiển thị công khai câu hỏi được duyệt dưới bài, kèm tên bạn. Bình luận cũng vậy: bạn giữ quyền với bình luận của mình và cho phép site hiển thị nó dưới bài hay câu hỏi. Người vận hành có quyền không duyệt hoặc gỡ bất kỳ đóng góp nào.

## Người đóng góp

Khi gửi câu hỏi hay bài qua [chương trình đóng góp](/contribute/) (điều khoản người đóng góp, phiên bản 2026-12-07):

- Bạn xác nhận mình là tác giả của nội dung: không chép từ trang, sách hay khoá học khác và không dán nguyên đầu ra AI.
- Bạn cho SteelReed quyền không độc quyền, không thời hạn và miễn phí để đăng, biên tập, dịch và hiển thị nội dung đó trên site và các kênh của SteelReed. Bạn vẫn giữ quyền tác giả và được dùng nội dung của mình ở nơi khác.
- Ghi công: nội dung được nhận ghi "Đóng góp bởi" tên hiển thị bạn chọn, hoặc không ghi tên nếu bạn chọn ẩn danh.
- Phần thưởng: mỗi đóng góp được nhận cộng 30 ngày Pro vào tài khoản đã gửi, nối sau thời hạn Pro hiện tại. Pro thưởng không đổi thành tiền và không chuyển cho người khác.
- Người vận hành có quyền không nhận, biên tập hoặc gỡ nội dung. Gỡ nội dung không thu lại Pro đã cộng, trừ khi nội dung hoá ra chép hoặc vi phạm quyền của người khác.
- Lúc gửi, site lưu phiên bản điều khoản và thời điểm bạn đồng ý.

## Quy tắc cộng đồng

Bình luận, câu hỏi và góp ý trên SteelReed là để cùng học. Khi viết, bạn đồng ý:

- **Không spam:** không quảng cáo, không rải link (tối đa 2 link mỗi bình luận), không link rút gọn, không mời vào nhóm chat, không đăng lại một nội dung nhiều lần.
- **Không thù ghét, xúc phạm hay quấy rối:** không công kích người khác vì giới tính, dân tộc, tôn giáo, xu hướng tính dục, khuyết tật hay bất kỳ đặc điểm nào; không doạ dẫm, không bôi nhọ.
- **Không đăng thông tin riêng** của người khác, mã bí mật, mật khẩu hay khoá API (kể cả của chính bạn).
- **Không vi phạm pháp luật** hay bản quyền: đừng dán nguyên bài của người khác, trích ngắn và ghi nguồn.
- Đúng chủ đề, góp ý vào ý chứ không vào người.

Site giới hạn tốc độ bình luận (một bình luận mỗi 20 giây, tối đa 10 bình luận mỗi giờ). Bình luận bị 3 người báo cáo sẽ tạm ẩn chờ xem lại. **Người vận hành có thể gỡ bất kỳ nội dung nào** và chặn tài khoản không cho bình luận khi vi phạm các quy tắc trên, không cần báo trước. Thấy bình luận vi phạm, hãy bấm **Báo cáo**.

## Không bảo đảm

- Nội dung viết để học, dựa trên kinh nghiệm và tài liệu của tác giả. Nội dung có thể sai, thiếu, hoặc lỗi thời khi thư viện và phiên bản thay đổi.
- Site không bảo đảm bạn đậu phỏng vấn. Hãy tự kiểm tra trước khi đưa code hay cấu hình vào hệ thống thật.
- Site có thể tạm dừng, thay đổi hoặc ngừng hẳn mà không báo trước. Trong phạm vi pháp luật cho phép, người vận hành không chịu trách nhiệm cho thiệt hại phát sinh từ việc dùng site.

## Liên kết ngoài

Bài viết có link tới site khác. Site không kiểm soát và không chịu trách nhiệm cho nội dung ở đó.

## Ngừng dùng

Bạn ngừng dùng site bất cứ lúc nào, và có thể tự xoá tài khoản (thời hạn Pro còn lại bị huỷ) như ở trang [Quyền riêng tư](/privacy/).

## Luật áp dụng và thay đổi

Điều khoản này theo pháp luật Việt Nam. Khi điều khoản thay đổi, ngày cập nhật ở trên đổi theo; tiếp tục dùng site nghĩa là bạn đồng ý với bản mới.

## Liên hệ

[${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL})
`;

const termsEn = `
## What this site is

${SITE_NAME.en} is a site for Java backend interview prep: posts, a roadmap, interview questions, system simulations and exercises. It is run by the SteelReed team. By using the site, you agree to the terms below.

## Accounts

- Reading is open to everyone; the roadmap, interview practice, simulations and exercises need a (free) account. Some parts need Pro (see below).
- One account per person, with your real email. Keep your password to yourself.
- At times the site only accepts invited people.
- The operator may disable accounts that misuse the site (see below).

## Pro

- Each interview question is either **free** (full answer for every member) or **Pro** (without Pro you see only the title and topic). Pro answers, mock interviews, running exercise code and reviewing Pro cards need **Pro**.
- You get Pro in one of three ways: send a **Request Pro** (free; the operator decides by hand and may decline without giving a reason), receive it from an admin or with an invitation, or buy it.
- **Prices:** from 00:00 on 13 December 2026 (Vietnam time): 7 days for 19,000 VND, 1 month for 45,000 VND, 3 months for 109,000 VND, 12 months for 199,000 VND, lifetime for 299,000 VND. Before then, prices and the launch offer are on the [Plans](/en/pro/) page; a 3-month plan paid before 13 December 2026 gets 1 extra month. Prices may change; an order keeps the price it was created with.
- **Payment:** bank transfer with a VietQR code (any banking app or MoMo) to the account NGUYEN QUANG VINH, with the order code exactly as the transfer memo. Unpaid orders expire after 24 hours. Pro starts once the operator confirms the money arrived (by hand, usually the same day); if you already have Pro, the new period is added on top.
- **Refunds:** payments are final; the site does not promise refunds. Paid twice or by mistake (wrong amount or memo): email [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}) with the order code within 7 days of the transfer; each case is handled individually.
- **Renewals, upgrades, discount codes:** see the [Plan & upgrade policy](/en/pro/policy/).
- **No auto-renewal:** one payment per period, no recurring charge. When the period ends, the account goes back to a regular membership.
- **Pro is personal:** do not share your account, bulk-download, copy or republish answers elsewhere. You can open at most 60 different Pro questions per day. Pro answers carry a faint overlay of your email and block text copying, so republished content can be traced.
- The site keeps a Pro answer view log as described in the [Privacy policy](/en/privacy/). When there are signs of account sharing or bulk downloading, the operator may revoke Pro; Pro revoked for abuse is not refunded.
- The site emails you when your Pro request is approved or rejected, when Pro is revoked, 7 days before Pro expires and when a payment is confirmed.

## Fair use

- Do not attack, probe for vulnerabilities or overload the site.
- Do not bulk-download content with automated tools. The site limits how many pages guests can view in a period of time, and how many Pro answers each account opens per day.
- Do not send spam, ads, or content that breaks the law or other people's rights as contributions.

## Content copyright

- Posts, questions and answers, diagrams, simulations and exercises on the site are the author's copyright.
- When quoting, please credit and link to the original page. Do not republish or sell all or most of the content elsewhere.
- Code snippets in posts are yours to use freely for learning and exercises.
- Technology names and logos (Java, Spring, Kafka…) belong to their owners.

## Your contributions

You keep the rights to the feedback and questions you send. By sending them, you let the site show accepted questions publicly under the post, with your name. The same goes for comments: you keep the rights to your comments and let the site show them under the post or question. The operator may decline or remove any contribution.

## Contributors

When you send a question or a post through the [contributor program](/en/contribute/) (contributor terms, version 2026-12-07):

- You confirm you are the author: it is not copied from another site, book or course, and it is not raw AI output.
- You grant SteelReed a non-exclusive, perpetual, free licence to publish, edit, translate and show it on the site and SteelReed's channels. You keep your copyright and may use your content elsewhere.
- Credit: accepted content shows "Contributed by" the display name you chose, or no name if you chose anonymous.
- Reward: each accepted contribution adds 30 days of Pro to the account that sent it, after the current Pro period. Reward Pro cannot be exchanged for money or moved to someone else.
- The operator may decline, edit or remove content. Removing content does not take back Pro already added, unless the content turns out to be copied or to break someone else's rights.
- When you send, the site stores the terms version and when you accepted it.

## Community rules

Comments, questions and feedback on SteelReed are here so we can learn together. When you write, you agree to:

- **No spam:** no ads, no link dumping (at most 2 links per comment), no link shorteners, no invitations to chat groups, no posting the same thing over and over.
- **No hate, abuse or harassment:** do not attack anyone for their gender, ethnicity, religion, sexual orientation, disability or any other trait; no threats, no defamation.
- **No private information** about others, and no secrets, passwords or API keys (your own included).
- **Nothing illegal or infringing:** do not paste other people's work wholesale; quote briefly and credit the source.
- Stay on topic, and argue with ideas, not people.

The site rate-limits comments (one every 20 seconds, at most 10 per hour). A comment reported by 3 people is hidden until it is reviewed. **The operator may remove any content** and stop an account from commenting when these rules are broken, without notice. If you see a comment that breaks them, press **Report**.

## No warranty

- Content is written for learning, from the author's experience and sources. It can be wrong, incomplete or out of date as libraries and versions change.
- The site does not guarantee that you will pass an interview. Check things yourself before putting code or configuration into a real system.
- The site may pause, change or shut down without notice. To the extent the law allows, the operator is not liable for damage arising from using the site.

## External links

Posts link to other sites. This site does not control and is not responsible for their content.

## Stopping

You can stop using the site at any time, and delete your account yourself (any remaining Pro time is forfeited) as described on the [Privacy policy](/en/privacy/) page.

## Governing law and changes

These terms are governed by Vietnamese law. When they change, the date above changes too; continuing to use the site means you accept the new version.

## Contact

[${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL})
`;

const docs: Record<Locale, Record<LegalKind, LegalDoc>> = {
  vi: {
    terms: { title: "Điều khoản sử dụng", lead: "Những điều cần biết khi dùng site, tài khoản và Pro.", updated: UPDATED.vi, body: termsVi },
    privacy: { title: "Quyền riêng tư", lead: "Site lưu gì về bạn, để làm gì, giữ bao lâu và cách xin xoá.", updated: UPDATED.vi, body: privacyVi },
  },
  en: {
    terms: { title: "Terms of use", lead: "What to know when using the site, your account and Pro.", updated: UPDATED.en, body: termsEn },
    privacy: { title: "Privacy policy", lead: "What the site stores about you, why, for how long, and how to have it deleted.", updated: UPDATED.en, body: privacyEn },
  },
};

export function legalDoc(locale: Locale, kind: LegalKind): LegalDoc {
  return docs[locale][kind];
}

// Nhãn ngắn cho link ở chân trang và dòng nhỏ ở màn đăng nhập / đăng ký.
const labels = {
  vi: { nav: "Pháp lý", terms: "Điều khoản", privacy: "Quyền riêng tư", consent: ["Khi tạo tài khoản, bạn đồng ý với ", " và ", "."] },
  en: { nav: "Legal", terms: "Terms", privacy: "Privacy", consent: ["By creating an account, you agree to the ", " and ", "."] },
} satisfies Record<Locale, { nav: string; terms: string; privacy: string; consent: [string, string, string] }>;

export function legalLabels(locale: Locale) {
  return labels[locale];
}
