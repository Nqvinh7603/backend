import { profile } from "@/features/about/profile";
import { getStrings, type Locale } from "@/lib/i18n";
import { SITE_HOST } from "@/lib/seo";
import { purchaseEn, purchaseVi } from "./purchase";

// Điều khoản sử dụng, Quyền riêng tư và Chính sách mua và hoàn tiền (purchase.ts), viết theo đúng những gì code đang làm (apps/api, apps/web).
// Đổi cách thu, lưu hay xoá dữ liệu (bảng mới, cookie mới, thời hạn mới) thì sửa trang này và ngày cập nhật cùng lúc.
// Markdown được dựng bằng renderMarkdown (cùng prose với bài viết) ở route.

export type LegalKind = "terms" | "privacy" | "purchase";
export type LegalDoc = { title: string; lead: string; updated: string; body: string };

export const LEGAL_PATHS: Record<LegalKind, string> = { terms: "/terms/", privacy: "/privacy/", purchase: "/purchase-policy/" };
// Địa chỉ liên hệ công khai ở trang Giới thiệu: xin xoá tài khoản, bản sao dữ liệu, câu hỏi về điều khoản.
export const CONTACT_EMAIL = profile.links.email;

// Tên site theo ngôn ngữ (bản tiếng Anh không mang tên tiếng Việt).
const SITE_NAME = { vi: getStrings("vi").siteTitle, en: getStrings("en").siteTitle };
const UPDATED = { vi: "Cập nhật: 26/12/2026", en: "Updated: 26 December 2026" };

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
- **Đăng nhập GitHub:** site nhận từ GitHub mã định danh tài khoản, tên đăng nhập, tên, ảnh đại diện và email chính đã xác minh. Site không đọc kho code của bạn.
- **Email và mật khẩu:** site lưu email, họ tên và mật khẩu đã băm bằng bcrypt. Không ai, kể cả người vận hành, đọc được mật khẩu gốc.
- Kèm theo tài khoản: thời điểm tạo, lần đăng nhập gần nhất, vai trò, trạng thái (đang dùng hay bị khoá), ngôn ngữ, lựa chọn của bạn về email (bật hay tắt email bài mới, thời điểm và nơi bạn bật, thời điểm bạn tắt email nhắc học và ưu đãi), và nơi bạn biết tới SteelReed (ví dụ threads, google hay link mời).

Dữ liệu này chỉ dùng để đăng nhập, lưu tiến độ, gửi những email nói ở dưới và biết kênh nào đưa người học tới site. Site không bán, không cho thuê, không chia sẻ dữ liệu của bạn để quảng cáo.

## Tiến độ học

Khi bạn đăng nhập, dữ liệu trong \`vinhnq-progress\` được đồng bộ lên máy chủ để học tiếp trên máy khác: bài đã đọc và đọc tới đâu, lịch ôn thẻ, câu phỏng vấn đã học, điểm tự chấm khi phỏng vấn thử, bước bài tập đã tick, mục đã lưu, kế hoạch học và số việc đã làm mỗi ngày.

**Câu hỏi đã đọc.** Khi bạn đã đăng nhập và để trang một câu hỏi phỏng vấn (miễn phí hay Pro) mở khoảng 10 giây, máy chủ ghi: tài khoản, câu hỏi, ngày và giờ (mỗi câu một lần mỗi ngày). Không ghi IP hay trình duyệt. Dùng để biết bạn đã học thật, ví dụ khi tính phần thưởng mời bạn bè; không tính vào giới hạn câu Pro mỗi ngày. Tự xoá sau 90 ngày.

**Khoá học.** Khi bạn tham gia một khoá, hoặc đăng nhập rồi mở một chương của khoá trả phí, máy chủ ghi: tài khoản, khoá học, ngày tham gia, cách tham gia (miễn phí, đã mua, qua Pro Max hay học thử), chương đã xong, chương mở gần nhất và lúc mở. Người vận hành site xem được danh sách này để biết khoá nào có người học và hỗ trợ đúng người. Giữ tới khi bạn xoá tài khoản.

## Pro

Có bốn mức: **khách** (chưa đăng nhập), **thành viên** (mọi tài khoản), **Pro** và **Pro Max**. Mỗi câu hỏi phỏng vấn được đánh dấu **miễn phí**, **Pro** hoặc **Pro Max**. Câu miễn phí (kiến thức phổ biến) hiện đầy đủ đáp án cho mọi thành viên. Câu Pro là bí kíp riêng của người vận hành (tình huống, kinh nghiệm dự án thật, số đo thực tế, đánh đổi, câu hỏi nối tiếp khó, bài thiết kế hệ thống): người chưa có Pro chỉ thấy tiêu đề và chủ đề, trừ vài câu mở bằng lượt thử mỗi ngày. Câu Pro Max chỉ mở với Pro Max và người mua sớm (xem [Điều khoản](/terms/)). Đáp án câu Pro, phỏng vấn thử và chạy code bài tập cần Pro hoặc một lượt thử trong ngày; ôn thẻ thì ai cũng ôn được câu miễn phí, câu Pro chỉ dành cho Pro. Quản trị viên có quyền tương ứng xem được tất cả.

**Xin dùng thử Pro.** Bạn gửi link LinkedIn hoặc GitHub (bắt buộc) và mục tiêu (không bắt buộc), tối đa 500 ký tự. Người vận hành đọc và duyệt bằng tay. Mỗi tài khoản chỉ có một yêu cầu đang chờ, và số lần gửi mỗi ngày có giới hạn. Site lưu nội dung yêu cầu, link, trạng thái, ghi chú khi duyệt hay từ chối, ai duyệt và các mốc thời gian. Pro cũng có thể được quản trị viên tặng trực tiếp hoặc đi kèm lời mời.

**Mua Pro, Pro Max, combo hay sổ tay.** Khi bạn tạo đơn, site lưu mã đơn (cũng là nội dung chuyển khoản), gói, số tiền, trạng thái, các mốc thời gian (tạo, báo đã chuyển, xác nhận, huỷ) và cách xác nhận (tự động hay người xác nhận). Bạn chuyển khoản trong ứng dụng ngân hàng hoặc MoMo của mình bằng mã VietQR; site không thu thẻ hay mật khẩu ngân hàng của bạn. Khi tiền về, dịch vụ báo giao dịch SePay gửi cho site số tiền, nội dung chuyển khoản và mã giao dịch để tự xác nhận đơn. Giao dịch không khớp đơn nào được lưu lại (số tiền, nội dung, mã giao dịch, thời điểm) để quản trị viên đối soát. Đơn được giữ chừng nào còn cần cho việc đối soát, kế toán và giải quyết khiếu nại, tối đa 5 năm. Quyền Pro, Pro Max (nguồn, ngày bắt đầu, ngày hết hạn, người cấp, ghi chú) và sổ tay đã mua được giữ cùng tài khoản.

**Nhật ký xem đáp án Pro.** Mỗi khi bạn mở đáp án của một câu Pro, máy chủ ghi: tài khoản, câu hỏi, ngày và giờ, mã băm có khoá của địa chỉ IP, quốc gia do Cloudflare báo (\`cf-ipcountry\`), mã băm của trình duyệt (user-agent) và của phiên đăng nhập. Site không lưu IP gốc. Nhật ký dùng để:

- tính giới hạn **60 câu Pro khác nhau mỗi ngày** (mở lại câu đã xem trong ngày không tính thêm; đếm lại từ 0 giờ theo giờ Việt Nam);
- phát hiện dùng chung tài khoản hay tải nội dung hàng loạt (nhiều quốc gia hay nhiều phiên trong một ngày, mở quá nhiều câu trong vài phút). Khi có dấu hiệu, quản trị viên nhận cảnh báo, xem được lịch sử xem của tài khoản đó và có thể thu hồi Pro.

Nhật ký tự xoá sau 90 ngày.

**Dấu bảo vệ.** Vùng đáp án câu Pro hiện mờ email của người đang xem và ngày xem, cả khi in. Trong vùng này không bôi đen và chép chữ được; khối code vẫn chép được bằng nút Chép, và đoạn chép kèm một dòng ghi nguồn có email của bạn.

## Cookie và bộ nhớ trình duyệt

Site dùng cookie cho đăng nhập, bảo mật, ghi nhận lời mời và đếm lượt vào theo nguồn. Không có cookie quảng cáo.

| Tên | Để làm gì |
| --- | --- |
| \`SESSION\` | Giữ bạn đăng nhập. HttpOnly, nên mã JavaScript không đọc được. Phiên hết hạn sau 30 ngày không dùng. |
| \`XSRF-TOKEN\` | Chống giả mạo yêu cầu (CSRF) khi bạn gửi form. |
| \`sob_next\` | Nhớ trang bạn định mở trước khi đăng nhập bằng Google hay GitHub, tự hết hạn sau 10 phút (1 ngày khi bạn đăng ký bằng email). |
| \`sr_onb\` | Ghi nhận bạn vừa xong (hoặc bỏ qua) bước làm quen, để không bị đưa lại bước đó; tự hết hạn sau 1 ngày. |
| \`sr_src\` | Nơi dẫn bạn tới site lần đầu (ví dụ threads, google), để đếm lượt vào theo nguồn và ghi vào tài khoản mới; tự hết hạn sau 30 ngày. |
| \`sr_land\`, \`sr_ret\` | Để đếm mỗi lượt vào một lần: \`sr_land\` hết hạn sau 10 phút; \`sr_ret\` chỉ có khi bạn mở link trong email của SteelReed, hết hạn sau 1 ngày. |
| \`sr_rf\`, \`sr_ltby\` | Chỉ khi bạn mở link mời hay link kết quả kiểm tra trình độ của người khác: nhớ mã của người đó để ghi nhận nếu bạn đăng ký; hết hạn sau 30 ngày. |
| \`sr_rr\` | Mã mời của chính bạn, đặt khi trang của bạn tải link mời, để không tính thưởng khi mời tài khoản khác trên cùng trình duyệt; hết hạn sau 1 năm. |
| localStorage \`sr-banner-dismissed\` | Banner thông báo trên đầu trang bạn đã đóng, để không hiện lại. |
| localStorage \`vinhnq-progress\` | Tiến độ học. |
| localStorage \`book-reading\` | Chương sách đang đọc dở và vị trí cuộn. |
| localStorage \`sr-reader\` | Mã ngẫu nhiên để một lượt đọc bài chỉ được đếm một lần mỗi ngày. |
| localStorage \`theme\`, \`sidebar\` | Giao diện sáng hay tối, menu bên đang thu gọn hay mở. |
| Các khoá localStorage khác | Bảng mời hay gợi ý bạn đã đóng, bài làm dở, bài SQL đã thử, đoạn trò chuyện với Otto. Nằm trên máy bạn. |

Cloudflare, nơi mọi lượt truy cập đi qua, có thể đặt thêm cookie kỹ thuật của họ để chống bot.

## Email

- **Thư về tài khoản:** xác nhận email, đặt lại mật khẩu, lời mời tham gia, một thư chào khi email được xác nhận, và thư báo đã xoá tài khoản.
- **Thư về gói và đơn hàng:** yêu cầu Pro được duyệt hay bị từ chối, Pro được tặng hay bị thu hồi, Pro sắp hết hạn (7 ngày trước; khoảng 2 ngày với kỳ dưới 4 tuần), nhắc đơn chưa thanh toán và xác nhận đã nhận tiền. Khi bạn gửi yêu cầu Pro hay báo đã chuyển khoản, người vận hành nhận một thư kèm email của bạn.
- **Thư nhắc học, tin mới và ưu đãi:** nếu email của bạn đã được xác nhận, SteelReed gửi cho bạn email nhắc học và nhắc lịch ôn, bài viết mới, tính năng mới và ưu đãi Pro, kể cả mã giảm giá. Bạn không cần bật mới nhận được các thư này. Riêng thư báo từng bài mới gửi khi mục đó đang bật ở trang [Tiến độ](/me/).
- **Tắt bất cứ lúc nào:** mỗi thư nhắc học, tin mới và ưu đãi đều có link huỷ nhận bằng một cú bấm (theo chuẩn RFC 8058, huỷ được ngay trong ứng dụng email), hoặc tắt ở mục Email trên trang [Tiến độ](/me/). Sau khi bạn tắt, SteelReed không gửi các thư này nữa. Thư về tài khoản, gói và đơn hàng ở trên vẫn được gửi.
- Thư đi qua dịch vụ gửi thư Amazon SES (máy chủ ở Singapore) hoặc Resend. Bên gửi xử lý địa chỉ email của bạn và nội dung thư, và giữ danh sách địa chỉ không nhận được thư hoặc đã báo spam để không gửi lại. Bản sao mỗi thư nằm trong hàng đợi gửi 40 ngày rồi bị xoá.

## Đóng góp

Góp ý và câu hỏi bạn đề xuất ở cuối bài được lưu cùng tài khoản của bạn. Câu hỏi được duyệt sẽ hiện công khai dưới bài, kèm tên bạn.

Với [chương trình đóng góp](/contribute/), site lưu thêm chủ đề, bối cảnh bạn ghi (bị hỏi ở đâu, khi nào), tên ghi công, phiên bản điều khoản người đóng góp và thời điểm bạn đồng ý. Trên nội dung được nhận chỉ hiện tên ghi công bạn chọn (hoặc không tên nếu ẩn danh), không bao giờ hiện email. Bối cảnh chỉ biên tập viên đọc.

Khi bạn đăng ký nói chuyện về [Mentor 1:1](/mentor/), site lưu những gì bạn điền (mục tiêu, thời gian bạn cần, email, tài khoản nhắn tin, link hồ sơ) cùng loại trình duyệt và cỡ màn hình, chỉ để liên hệ lại với bạn. Muốn xoá, gửi email cho người vận hành.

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

- Site chạy trên nhiều máy chủ: một máy chạy web và API, cơ sở dữ liệu PostgreSQL ở máy riêng. Code bạn nộp được chạy trên máy khác, trong môi trường cách ly không có mạng. Một máy nữa chạy Redis, chỉ giữ dữ liệu tạm như bộ đếm chống lạm dụng và trận đấu đang diễn ra. Mọi lượt truy cập web đi qua Cloudflare Tunnel.
- **Cloudflare** đứng trước site (CDN, chống tấn công), nên xử lý địa chỉ IP và thông tin của mọi lượt truy cập theo chính sách của Cloudflare.
- **Google** và **GitHub** xử lý việc đăng nhập bằng tài khoản của họ. Ảnh đại diện của bạn được tải thẳng từ máy chủ của bên đó.
- **Amazon SES** và **Resend** gửi email của site (mục Email ở trên).
- **SePay** báo cho site khi có tiền chuyển vào tài khoản nhận thanh toán (mục [Pro](#pro) ở trên).
- **Anthropic** (Claude): khi bạn dùng Phỏng vấn với AI chấm, câu hỏi, đáp án của SteelReed và câu trả lời bạn gõ được gửi tới API của Anthropic để chấm. Site không gửi tên, email hay mã tài khoản của bạn. Câu trả lời và kết quả chấm được lưu trong lịch sử của bạn; bạn tự xoá được từng lượt ở trang Phỏng vấn với AI chấm (xoá tài khoản cũng xoá hết).
- **Anthropic** (Claude), cho Hỏi Otto: khi bạn hỏi Otto, câu hỏi, vài tin nhắn trước đó trong cuộc trò chuyện và trích đoạn bài SteelReed liên quan được gửi tới API của Anthropic để trả lời. Site không gửi tên, email hay mã tài khoản. Câu hỏi và câu trả lời được lưu 30 ngày rồi tự xoá (xoá tài khoản cũng xoá ngay). Quản trị viên xem được chúng để cải thiện chất lượng và xử lý lạm dụng, kèm tên tài khoản nếu câu hỏi được gửi từ khung chat có ghi điều này (từ 25/12/2026); câu hỏi trước đó chỉ chủ site xem được kèm tên, quản trị viên khác thấy ẩn danh. Tin nhắn chửi thề khiến bạn bị cảnh cáo hay khoá tài khoản được lưu cùng tài khoản để làm căn cứ (xem [Điều khoản](/terms/)).

## Lưu bao lâu

- Thông báo ở chuông (tiêu đề email đã gửi cho bạn, trả lời bình luận): 90 ngày, hoặc tới khi bạn xoá.
- Tài khoản, tiến độ, đóng góp và bình luận: tới khi bạn tự xoá tài khoản (bình luận thì bạn tự xoá riêng được). Báo cáo bình luận: cùng thời gian với bình luận đó.
- Phiên đăng nhập: hết hạn sau 30 ngày không dùng.
- Lượt đăng nhập bằng mật khẩu (email, địa chỉ IP, đúng hay sai): xoá sau 1 ngày. Dùng để chặn đoán mật khẩu.
- Mã trong link xác nhận và đặt lại mật khẩu: chỉ lưu dạng băm, xoá 7 ngày sau khi hết hạn.
- Thư đã gửi: 40 ngày.
- Yêu cầu Pro, quyền Pro và Pro Max, sổ tay đã mua: cùng thời gian với tài khoản. Đơn thanh toán: chừng nào còn cần cho kế toán và khiếu nại, tối đa 5 năm; khi tài khoản bị xoá, đơn chỉ còn mã đơn, gói, số tiền, ngày và trạng thái, không còn gắn với bạn.
- Nhật ký xem đáp án Pro: 90 ngày.
- Câu hỏi đã đọc khi đăng nhập: 90 ngày.
- Thao tác quản trị (đổi vai trò, duyệt hay thu hồi Pro, xác nhận đơn, khoá tài khoản, duyệt đóng góp…) được ghi nhật ký để kiểm tra lại khi cần.
- Người vận hành site xem được bản tóm tắt hoạt động của một tài khoản (đăng nhập, tiến độ, thanh toán; với bảng cá nhân chỉ là số lượng, không xem nội dung) để hỗ trợ và chống lạm dụng; mỗi lần xem đều được ghi nhật ký.
- Để hỗ trợ và xử lý sự cố, người vận hành site có thể đăng nhập vào tài khoản của bạn (tối đa 30 phút mỗi lần, không đổi được email, mật khẩu hay thanh toán); mỗi phiên như vậy đều được ghi nhật ký.

## Quyền của bạn

- **Xem và mang đi:** tiến độ nằm sẵn trong trình duyệt của bạn. Muốn bản sao mọi dữ liệu site giữ về bạn, gửi email cho người vận hành.
- **Sửa:** tắt hay bật lại email nhắc học, tin mới và ưu đãi ở trang [Tiến độ](/me/). Muốn đổi tên hay email, gửi email cho người vận hành.
- **Xoá tài khoản:** tự xoá ở cuối trang [Tiến độ](/me/#delete-account): gõ XOA, rồi nhập mật khẩu (tài khoản có mật khẩu) hoặc đăng nhập lại bằng Google hay GitHub trong 10 phút trước đó. Việc xoá có hiệu lực ngay và không hoàn tác được:
  - Bị xoá: tài khoản, tiến độ đã đồng bộ, câu đã lưu, bảng cá nhân, hồ sơ dự án, đóng góp, bình luận (cùng các trả lời dưới bình luận đó), thông báo, lượt chạy code, lượt dùng thử, lịch sử phỏng vấn với AI chấm, câu đã hỏi Otto, kết quả kiểm tra trình độ, bài Review PR, sự cố và AWS lab đã làm, mã giới thiệu, khoá IDE, sổ tay đã mua, mọi phiên đăng nhập và cookie phiên trên trình duyệt đang dùng.
  - Thời hạn Pro, Pro Max còn lại (kể cả trọn đời) và sổ tay đã mua bị huỷ, không hoàn tiền. Tạo lại tài khoản cũng không lấy lại được.
  - Được giữ nhưng không còn gắn với bạn: đơn thanh toán (cho kế toán, như mục Lưu bao lâu), lượt giới thiệu đã thưởng cho người mời bạn, dòng nhật ký quản trị (bỏ email trong đó), góp ý, báo lỗi và đăng ký Mentor 1:1 bạn đã gửi. Trong đó có email hay thông tin bạn tự điền thì gửi email cho người vận hành để xoá.
  - Bạn nhận một email xác nhận đã xoá. Chủ site và quản trị viên phải được hạ vai trò trước khi tự xoá.
  - Không tự xoá được thì gửi email từ chính địa chỉ của tài khoản tới [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}). Tiến độ trong trình duyệt thì bạn tự xoá bằng cách xoá dữ liệu site.
- **Từ chối email:** tắt email nhắc học, tin mới và ưu đãi bất cứ lúc nào như ở mục Email.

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
- **Sign in with GitHub:** the site receives your GitHub account ID, username, name, profile picture and verified primary email. It does not read your repositories.
- **Email and password:** the site stores your email, name and a bcrypt hash of your password. Nobody, the operator included, can read the original password.
- Alongside the account: when it was created, your last sign-in, your role, its status (active or disabled), your language, your email choices (new-post emails on or off, when and where you turned emails on, and when you turned study and offer emails off), and where you found SteelReed (for example threads, google or an invite link).

This data is used only to sign you in, save your progress, send the emails below and see which channels bring learners to the site. It is never sold, rented or shared for advertising.

## Learning progress

When you are signed in, the data in \`vinhnq-progress\` syncs to the server so you can continue on another device: posts read and how far, the review-card schedule, interview questions learned, self-scores from mock interviews, exercise steps ticked, saved items, your study plan and a daily activity count.

**Questions read.** When you are signed in and keep an interview question page (free or Pro) open for about 10 seconds, the server records your account, the question, the day and the time (each question once per day). No IP or browser data is stored. It shows that you really studied, for example when settling invite rewards, and never counts toward the daily Pro limit. Deleted automatically after 90 days.

**Courses.** When you join a course, or open a chapter of a paid course while signed in, the server records your account, the course, the day you joined, how you joined (free, bought, through Pro Max or trying it), the chapters you finished, the last chapter you opened and when. The people who run the site can see this list, to know which courses are used and to help the right person. Kept until you delete your account.

## Pro

There are four tiers: **guest** (signed out), **member** (any account), **Pro** and **Pro Max**. Each interview question is marked **free**, **Pro** or **Pro Max**. Free questions (common knowledge) show the full answer to every member. Pro questions are the operator's own playbook (scenarios, real-project experience, measured numbers, trade-offs, tricky follow-ups, system-design cases): without Pro you see only the title and topic, except for a few you can open with daily trials. Pro Max questions open only with Pro Max and for early buyers (see the [Terms](/en/terms/)). Pro answers, mock interviews and running exercise code need Pro or a trial of the day; card review covers free questions for everyone and Pro questions for Pro members. Admins with the matching permission can see everything.

**Asking for a Pro trial.** You send a LinkedIn or GitHub link (required) and your goal (optional), 500 characters at most. The operator reads and decides by hand. Each account has at most one pending request, and the number of requests per day is limited. The site stores the request text, the link, its status, the note given on approval or rejection, who decided and the timestamps. Pro can also be gifted directly by an admin or come with an invitation.

**Buying Pro, Pro Max, the combo or notebooks.** When you create an order, the site stores the order code (which is also the transfer memo), the plan, the amount, the status, the timestamps (created, marked as paid, confirmed, cancelled) and how it was confirmed (automatically or by whom). You pay in your own banking app or MoMo with a VietQR code; the site never collects your card or banking password. When the money arrives, the transaction-notice service SePay sends the site the amount, the transfer memo and the transaction reference so the order is confirmed automatically. A transfer that matches no order is stored (amount, memo, reference, time) for an admin to reconcile. Orders are kept as long as needed for reconciliation, accounting and disputes, at most 5 years. Your Pro and Pro Max periods (source, start date, end date, who granted them, note) and the notebooks you bought are kept with your account.

**Pro answer view log.** Each time you open the answer of a Pro question, the server records: your account, the question, the day and time, a keyed hash of your IP address, the country reported by Cloudflare (\`cf-ipcountry\`), a hash of your browser's user-agent and a hash of your session. The raw IP is not stored. The log is used to:

- enforce the limit of **60 different Pro questions per day** (reopening a question you already viewed that day does not count again; the count resets at midnight Vietnam time);
- detect shared accounts or bulk downloading (several countries or sessions in one day, many questions within a few minutes). When that happens, an admin is alerted, can see that account's view history and may revoke Pro.

The log is deleted automatically after 90 days.

**Protection marks.** Pro answer areas show a faint overlay of the viewer's email and the date, also when printed. Text in these areas cannot be selected or copied; code blocks can still be copied with the Copy button, and the copied code carries a source line with your email.

## Cookies and browser storage

The site uses cookies for signing in, security, crediting invites and counting visits by source. There are no advertising cookies.

| Name | What it is for |
| --- | --- |
| \`SESSION\` | Keeps you signed in. HttpOnly, so JavaScript cannot read it. The session ends after 30 days without use. |
| \`XSRF-TOKEN\` | Protects forms against cross-site request forgery (CSRF). |
| \`sob_next\` | Remembers the page you were opening before signing in with Google or GitHub; expires after 10 minutes (1 day when you sign up by email). |
| \`sr_onb\` | Notes that you just finished (or skipped) the onboarding steps, so you are not sent back to them; expires after 1 day. |
| \`sr_src\` | Where your first visit came from (for example threads, google), to count visits by source and note it on a new account; expires after 30 days. |
| \`sr_land\`, \`sr_ret\` | Count each visit once: \`sr_land\` expires after 10 minutes; \`sr_ret\` is set only when you open a link in a SteelReed email and expires after 1 day. |
| \`sr_rf\`, \`sr_ltby\` | Only when you open someone's invite link or level test result link: remember that person's code to credit them if you sign up; expire after 30 days. |
| \`sr_rr\` | Your own invite code, set when a page loads your invite link, so inviting another account in the same browser earns no reward; expires after 1 year. |
| localStorage \`sr-banner-dismissed\` | The top-of-page notice you closed, so it does not come back. |
| localStorage \`vinhnq-progress\` | Learning progress. |
| localStorage \`book-reading\` | The book chapter you are reading and your scroll position. |
| localStorage \`sr-reader\` | A random id so a post read counts once per day. |
| localStorage \`theme\`, \`sidebar\` | Light or dark theme, and whether the side menu is collapsed. |
| Other localStorage keys | Prompts and tips you closed, unfinished work, SQL attempts and your chat with Otto. Kept on your device. |

Cloudflare, which every request passes through, may set its own technical cookies to fight bots.

## Email

- **Account emails:** email confirmation, password reset, invitations, one welcome email once your address is confirmed, and a notice when your account is deleted.
- **Plan and order emails:** your Pro request approved or rejected, Pro gifted or revoked, Pro expiring (7 days before; about 2 days for periods under 4 weeks), a reminder of an unpaid order and payment confirmed. When you request Pro or mark an order as paid, the operator gets an email with your address.
- **Study reminders, news and offers:** if your email address is verified, SteelReed emails you study and review reminders, new posts, new features and Pro offers, discount codes included. You do not have to turn these on to receive them. Only the email announcing a single new post depends on its own switch on the [Progress](/en/me/) page.
- **Turn them off any time:** every study, news and offer email has a one-click unsubscribe link (RFC 8058, so it works from your mail app), or turn them off under Email on the [Progress](/en/me/) page. After you turn them off, SteelReed sends no more of them. The account, plan and order emails above are still sent.
- Mail goes out through the email services Amazon SES (servers in Singapore) or Resend. The sending service processes your email address and the content of the email, and keeps a list of addresses that bounced or reported spam so that they are not mailed again. A copy of each email stays in the send queue for 40 days, then is deleted.

## Contributions

Feedback and questions you suggest at the end of a post are stored with your account. Accepted questions are shown publicly under the post, with your name.

For the [contributor program](/en/contribute/), the site also stores the topic, the context you write (where and when you were asked), the credit name, the contributor terms version and when you accepted it. Accepted content shows only the credit name you chose (or no name if anonymous), never your email. Only editors read the context.

When you ask for a [Mentor 1:1](/en/mentor/) talk, the site stores what you fill in (your goal, when you need it, email, messaging account, profile link) with your browser type and screen size, only to get back to you. To have it deleted, email the operator.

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

- The site runs on several servers: one runs the web app and the API, and the PostgreSQL database has its own. Code you submit runs on another machine, in an isolated environment with no network. One more runs Redis, which holds only temporary data such as abuse counters and duels in progress. All web traffic goes through a Cloudflare Tunnel.
- **Cloudflare** sits in front of the site (CDN, attack protection), so it processes the IP address and request details of every visit under Cloudflare's own policies.
- **Google** and **GitHub** handle sign-in with their accounts. Your profile picture loads directly from their servers.
- **Amazon SES** and **Resend** send the site's email (see Email above).
- **SePay** tells the site when money arrives in the payment account (see [Pro](#pro) above).
- **Anthropic** (Claude): when you use the AI-graded mock interview, the question, SteelReed's answer and the answer you type are sent to Anthropic's API for grading. The site sends no name, email or account ID. Your answers and their grading are kept in your history; you can delete each interview on the AI-graded mock interview page (deleting your account removes them all).
- **Anthropic** (Claude), for Ask Otto: when you ask Otto, your question, a few earlier messages of the conversation and excerpts of related SteelReed articles are sent to Anthropic's API to answer it. The site sends no name, email or account ID. Questions and answers are kept 30 days, then deleted automatically (deleting your account deletes them at once). Admins can read them to improve quality and handle abuse, with your account name if the question was sent from a chat that says so (from 25 December 2026); on earlier questions only the site owner sees the name, other admins see them anonymously. A message with swearing that gets you a warning or a locked account is kept with the account as the record of why (see the [Terms](/en/terms/)).

## How long data is kept

- Notifications under the bell (subjects of emails sent to you, replies to comments): 90 days, or until you delete them.
- Account, progress, contributions and comments: until you delete your account (you can delete single comments yourself). Comment reports: as long as the comment.
- Sign-in sessions: end after 30 days without use.
- Password sign-in attempts (email, IP address, success or failure): deleted after 1 day. They are used to block password guessing.
- Codes in confirmation and password-reset links: stored only as hashes, deleted 7 days after they expire.
- Sent emails: 40 days.
- Pro requests, Pro and Pro Max periods, and notebooks you bought: as long as the account. Payment orders: as long as needed for accounting and disputes, at most 5 years; once the account is deleted an order keeps only its code, plan, amount, dates and status, no longer linked to you.
- Pro answer view log: 90 days.
- Questions read while signed in: 90 days.
- Admin actions (role changes, approving or revoking Pro, confirming orders, disabling accounts, reviewing contributions…) are logged so they can be checked later.
- The site operator can view a summary of an account's activity (sign-ins, progress, payments; for personal boards only the counts, never the content) for support and abuse prevention; every view is logged.
- For support and troubleshooting, the site operator may sign in as your account (at most 30 minutes at a time, without access to your email, password or payments); every such session is logged.

## Your rights

- **See and take your data:** your progress is already in your browser. For a copy of everything the site holds about you, email the operator.
- **Correct it:** turn study, news and offer emails off, or back on, on the [Progress](/en/me/) page. To change your name or email, email the operator.
- **Delete your account:** do it yourself at the bottom of the [Progress](/en/me/#delete-account) page: type DELETE, then enter your password (password accounts) or sign in again with Google or GitHub within the 10 minutes before. Deletion takes effect at once and cannot be undone:
  - Deleted: the account, synced progress, saved items, personal boards, project dossiers, contributions, comments (with the replies under them), notifications, code runs, trial uses, AI-graded interview history, questions you asked Otto, level test results, Review PR, incident and AWS lab work, your referral code, IDE tokens, notebooks you bought, every sign-in session and the session cookies in the browser you use.
  - Any remaining Pro or Pro Max time (lifetime included) and the notebooks you bought are forfeited, with no refund. Signing up again does not bring them back.
  - Kept but no longer linked to you: payment orders (for accounting, as in How long data is kept), the referral reward already paid to whoever invited you, admin log lines (with any email removed), feedback, bug reports and Mentor 1:1 requests you sent. If they hold your email or other details you typed in, email the operator to have them removed.
  - You get one email confirming the deletion. Site owners and admins must be demoted before they can delete themselves.
  - If you cannot do it yourself, email [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}) from the account's own address. Progress kept in your browser you can clear yourself by clearing the site's data.
- **Refuse emails:** turn study, news and offer emails off at any time, as described under Email.

## Applicable law

The site handles personal data under Vietnamese personal data protection law, including Decree 13/2023/ND-CP. This is a small site; this page describes what the site actually does and is not legal advice.

## Changes

When the way data is handled changes, this page and the date above change with it. See also the [Terms of use](/en/terms/).
`;

const termsVi = `
## Site này là gì

${SITE_NAME.vi} là site giúp ôn phỏng vấn Java backend: bài viết, lộ trình, câu hỏi phỏng vấn, mô phỏng hệ thống và bài tập. Site do đội ngũ SteelReed vận hành. Khi dùng site, bạn đồng ý với các điều dưới đây.

## Tài khoản

- Phần đọc mở cho mọi người; lộ trình, phỏng vấn, mô phỏng và bài tập cần đăng nhập (miễn phí). Một số phần cần Pro, Pro Max hoặc sổ tay mua riêng (xem dưới).
- Mỗi người một tài khoản, dùng email thật của bạn. Giữ mật khẩu cho riêng mình.
- Có lúc site chỉ nhận người được mời.
- Tài khoản dùng site sai mục đích có thể bị khoá (xem dưới).

## Pro, Pro Max và sổ tay

- **Miễn phí:** câu hỏi miễn phí hiện đáp án đầy đủ cho mọi thành viên. Mỗi ngày, tài khoản miễn phí thử được một số câu Pro, bài viết Pro, bài code Pro và phỏng vấn thử; số lượt ghi ở [Chính sách gói & nâng cấp](/pro/chinh-sach/).
- **Pro:** mở đáp án câu Pro và bài viết Pro, phỏng vấn thử, chạy code và chấm bài tập, ôn thẻ câu Pro. Mỗi ngày tối đa 60 đáp án Pro khác nhau, và tối đa 200 lượt chạy code trong 24 giờ. Pro không gồm câu chỉ có ở Pro Max và sổ tay.
- **Pro Max:** mọi thứ của Pro, cộng câu chỉ có ở Pro Max, mọi bài Review PR, mọi lab xử lý sự cố và huy hiệu kỹ năng. Giới hạn mỗi ngày ở trên cũng áp dụng cho Pro Max.
- **Sổ tay:** mua một lần từng cuốn hoặc trọn bộ, dùng vĩnh viễn trong tài khoản đã mua. **Combo** gồm 3 tháng Pro và trọn bộ sổ tay.
- Có Pro bằng ba cách: mua; xin **dùng thử 1 ngày** kèm link LinkedIn hoặc GitHub (người vận hành duyệt bằng tay, có thể từ chối mà không cần nêu lý do); hoặc được quản trị viên tặng hay kèm lời mời.
- **Giá:** giá niêm yết của mọi gói, combo, sổ tay và ưu đãi đang chạy ghi ở trang [Gói](/pro/), [Chính sách gói & nâng cấp](/pro/chinh-sach/) và trang thanh toán. Giá có thể đổi; đơn đã tạo giữ nguyên giá lúc tạo tới khi hết hạn.
- **Thanh toán:** chuyển khoản qua mã VietQR (mọi ứng dụng ngân hàng hoặc MoMo) tới tài khoản NGUYEN QUANG VINH, ghi đúng mã đơn ở nội dung chuyển khoản. Đơn chưa trả hết hạn sau 24 giờ. Khi ngân hàng báo tiền về đúng số tiền và nội dung, đơn được xác nhận tự động và gói mở, thường trong khoảng một phút. Chuyển sai số tiền hay nội dung thì người vận hành đối soát bằng tay.
- **Đang có Pro mà mua Pro Max:** phần Pro còn lại, dù mua, trong combo, được tặng hay được cấp, tạm dừng khi Pro Max chạy và chạy tiếp đủ số ngày khi Pro Max hết. Tiền Pro không trừ vào giá Pro Max. Pro trọn đời giữ nguyên.
- **Mua thêm Pro:** thời hạn mới cộng nối tiếp sau Pro và Pro Max đang có.
- **Người mua sớm:** từ 22/12/2026, một số câu chỉ mở với Pro Max. Nếu bạn đặt mua Pro hay combo trước 00:00 ngày 22/12/2026 (giờ Việt Nam) và đơn đó đã được thanh toán, bạn giữ quyền đọc các câu này mỗi khi đang có Pro, kể cả khi gia hạn, lên trọn đời hay dùng Pro được tặng. Quyền này không còn nếu Pro đó bị thu hồi.
- **Hoàn tiền:** thanh toán là cuối cùng, site không cam kết hoàn tiền. Chuyển trùng hay chuyển nhầm (sai số tiền, sai nội dung): gửi email tới [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}) kèm mã đơn trong 7 ngày kể từ khi chuyển; mỗi trường hợp được xem xét riêng.
- **Không tự gia hạn:** trả một lần cho cả kỳ, không trừ tiền định kỳ. Hết kỳ, tài khoản trở về thành viên thường (hoặc về Pro đang tạm dừng, nếu có).
- **Gói là của riêng bạn:** không cho người khác dùng chung tài khoản, không tải hàng loạt, chép lại hay đăng lại đáp án và sổ tay ở nơi khác. Đáp án câu Pro hiện mờ email của bạn và chặn chép chữ, để truy được nguồn khi nội dung bị đăng lại.
- Site ghi nhật ký xem đáp án Pro như ở trang [Quyền riêng tư](/privacy/). Khi có dấu hiệu dùng chung hay tải hàng loạt, người vận hành có thể thu hồi Pro; thu hồi vì lạm dụng thì không hoàn tiền.
- Site gửi email về gói và đơn hàng, email nhắc học, tin mới và ưu đãi như ở trang [Quyền riêng tư](/privacy/); các email nhắc học, tin mới và ưu đãi tắt được bất cứ lúc nào.

## Dùng site cho đúng

- Không tấn công, dò lỗ hổng hay làm quá tải site.
- Không tải hàng loạt nội dung bằng công cụ tự động. Site giới hạn số trang khách xem trong một khoảng thời gian, và số câu Pro mỗi ngày.
- Không gửi đóng góp rác, quảng cáo, hoặc nội dung vi phạm pháp luật hay quyền của người khác.
- **Không chửi thề với Otto.** Lần đầu, bạn nhận cảnh cáo trong khung chat và qua email. Sau cảnh cáo mà còn lặp lại, hệ thống tự khoá tài khoản: bạn mất quyền dùng mọi gói, sổ tay và khoá học đang có, không hoàn tiền. Áp dụng cho tin nhắn gửi từ khi có quy tắc này (25/12/2026). Nếu bạn cho là nhầm, gửi email tới [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}) để được xem lại.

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

Bạn ngừng dùng site bất cứ lúc nào, và có thể tự xoá tài khoản (thời hạn Pro, Pro Max còn lại và sổ tay đã mua bị huỷ, không hoàn tiền) như ở trang [Quyền riêng tư](/privacy/).

## Luật áp dụng và thay đổi

Điều khoản này theo pháp luật Việt Nam. Khi điều khoản thay đổi, ngày cập nhật ở trên đổi theo; tiếp tục dùng site nghĩa là bạn đồng ý với bản mới.

## Liên hệ

[${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL})
`;

const termsEn = `
## What this site is

${SITE_NAME.en} is a site for Java backend interview prep: posts, a roadmap, interview questions, system simulations and exercises. It is run by the SteelReed team. By using the site, you agree to the terms below.

## Accounts

- Reading is open to everyone; the roadmap, interview practice, simulations and exercises need a (free) account. Some parts need Pro, Pro Max or notebooks bought separately (see below).
- One account per person, with your real email. Keep your password to yourself.
- At times the site only accepts invited people.
- Accounts that misuse the site may be locked (see below).

## Pro, Pro Max and notebooks

- **Free:** free questions show the full answer to every member. Each day a free account can try some Pro questions, Pro posts, Pro code exercises and a mock interview; the numbers are in the [Plan & upgrade policy](/en/pro/policy/).
- **Pro:** opens Pro answers and Pro posts, mock interviews, running and grading exercise code, and reviewing Pro cards. At most 60 different Pro answers a day, and at most 200 code runs in 24 hours. Pro does not include the questions only in Pro Max, or notebooks.
- **Pro Max:** everything in Pro, plus the questions only in Pro Max, every Review PR exercise, every incident lab and skill badges. The daily limits above apply to Pro Max too.
- **Notebooks:** bought once, one by one or as a full set, yours for good in the account that bought them. The **combo** is 3 months of Pro plus all notebooks.
- You get Pro in one of three ways: buy it; ask for a **1-day trial** with your LinkedIn or GitHub link (the operator decides by hand and may decline without giving a reason); or receive it from an admin or with an invitation.
- **Prices:** the list price of every plan, the combo and the notebooks, and any running offer, are on the [Plans](/en/pro/) page, in the [Plan & upgrade policy](/en/pro/policy/) and at checkout. Prices may change; an order keeps the price it was created with until it expires.
- **Payment:** bank transfer with a VietQR code (any banking app or MoMo) to the account NGUYEN QUANG VINH, with the order code exactly as the transfer memo. Unpaid orders expire after 24 hours. When the bank reports the transfer with the right amount and memo, the order is confirmed automatically and the plan opens, usually within a minute. A transfer with a wrong amount or memo is matched by hand.
- **Buying Pro Max when you have Pro:** the Pro you have left, whether bought, part of a combo, gifted or granted, pauses while Pro Max runs and resumes with the same number of days when Pro Max ends. No Pro value is taken off the Pro Max price. Lifetime Pro stays as it is.
- **Buying more Pro:** the new period is added after the Pro and Pro Max you already have.
- **Early buyers:** since 22 December 2026, some questions open only with Pro Max. If you ordered Pro or the combo before 00:00 on 22 December 2026 (Vietnam time) and that order was paid, you keep access to these questions whenever you have any active Pro: after renewing, after moving to Lifetime Pro, or while gifted Pro runs. This ends if that Pro is revoked.
- **Refunds:** payments are final; the site does not promise refunds. Paid twice or by mistake (wrong amount or memo): email [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}) with the order code within 7 days of the transfer; each case is handled individually.
- **No auto-renewal:** one payment per period, no recurring charge. When the period ends, the account goes back to a regular membership (or to your paused Pro, if any).
- **Your plan is personal:** do not share your account, bulk-download, copy or republish answers or notebooks elsewhere. Pro answers carry a faint overlay of your email and block text copying, so republished content can be traced.
- The site keeps a Pro answer view log as described in the [Privacy policy](/en/privacy/). When there are signs of account sharing or bulk downloading, the operator may revoke Pro; Pro revoked for abuse is not refunded.
- The site sends plan and order emails, and study, news and offer emails, as described in the [Privacy policy](/en/privacy/); the study, news and offer emails can be turned off at any time.

## Fair use

- Do not attack, probe for vulnerabilities or overload the site.
- Do not bulk-download content with automated tools. The site limits how many pages guests can view in a period of time, and how many Pro answers each account opens per day.
- Do not send spam, ads, or content that breaks the law or other people's rights as contributions.
- **No swearing at Otto.** The first time, you get a warning in the chat and by email. If it happens again after the warning, the system locks the account: you lose access to every plan, notebook and course you have, with no refund. This covers messages sent since the rule began (25 December 2026). If you think it is a mistake, email [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}) to have it reviewed.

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

You can stop using the site at any time, and delete your account yourself (any remaining Pro or Pro Max time and the notebooks you bought are forfeited, with no refund) as described on the [Privacy policy](/en/privacy/) page.

## Governing law and changes

These terms are governed by Vietnamese law. When they change, the date above changes too; continuing to use the site means you accept the new version.

## Contact

[${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL})
`;

const docs: Record<Locale, Record<LegalKind, LegalDoc>> = {
  vi: {
    terms: { title: "Điều khoản sử dụng", lead: "Những điều cần biết khi dùng site, tài khoản và Pro.", updated: UPDATED.vi, body: termsVi },
    privacy: { title: "Quyền riêng tư", lead: "Site lưu gì về bạn, để làm gì, giữ bao lâu và cách xin xoá.", updated: UPDATED.vi, body: privacyVi },
    purchase: { title: "Chính sách mua và hoàn tiền", lead: "Giá, cách trả tiền, nhận gói, hoàn tiền và khiếu nại.", updated: UPDATED.vi, body: purchaseVi },
  },
  en: {
    terms: { title: "Terms of use", lead: "What to know when using the site, your account and Pro.", updated: UPDATED.en, body: termsEn },
    privacy: { title: "Privacy policy", lead: "What the site stores about you, why, for how long, and how to have it deleted.", updated: UPDATED.en, body: privacyEn },
    purchase: { title: "Purchase and refund policy", lead: "Prices, payment, getting your plan, refunds and complaints.", updated: UPDATED.en, body: purchaseEn },
  },
};

export function legalDoc(locale: Locale, kind: LegalKind): LegalDoc {
  return docs[locale][kind];
}

// Nhãn ngắn cho link ở chân trang và dòng nhỏ ở màn đăng nhập / đăng ký.
const labels = {
  vi: { nav: "Pháp lý", terms: "Điều khoản", privacy: "Quyền riêng tư", purchase: "Mua và hoàn tiền", consent: ["Khi tạo tài khoản, bạn đồng ý với ", " và ", "."] },
  en: { nav: "Legal", terms: "Terms", privacy: "Privacy", purchase: "Purchases and refunds", consent: ["By creating an account, you agree to the ", " and ", "."] },
} satisfies Record<Locale, { nav: string; terms: string; privacy: string; purchase: string; consent: [string, string, string] }>;

export function legalLabels(locale: Locale) {
  return labels[locale];
}
