---
title: "Code review: mục tiêu, checklist, quy trình và cách viết comment"
description: "Code review cho backend: review để làm gì, checklist cho Java/Spring, quy trình peer và group review, kích thước PR (và con số hay bị trích sai), cách viết comment có nhãn TODO/NIT/OPTIONAL/FYI, và những gì nên để CI tự kiểm tra."
date: 2026-11-18
area: devops-tooling
level: senior
kind: concept
series: backend-advanced
tags: [code-review, pull-request, review-comments, static-analysis, archunit]
---

> Cụm bài **Code review**: **1. Mục tiêu, quy trình và cách viết comment** · [2. Giải quyết bất đồng và review mẫu](/posts/code-review-bat-dong-va-review-mau)

Code review là việc gần như mọi team đều làm, nhưng ít team làm tốt. Hai kiểu thất bại hay gặp: review hình thức (lướt qua, bấm approve trong hai phút cho PR 1.500 dòng), và review thành chiến trường (ba mươi comment về đặt tên, tranh luận kéo dài cả tuần, người mới sợ mở PR). Cả hai đều đắt: kiểu đầu để bug lên production, kiểu sau làm chậm cả team và làm người ta ngại thay đổi code.

Bài này gom những gì cần để review có ích: review để làm gì, nhìn vào đâu, quy trình, kích thước thay đổi, cách viết comment, và công cụ. [Bài 2](/posts/code-review-bat-dong-va-review-mau) nói về cách xử lý khi reviewer và tác giả không đồng ý, kèm hai buổi review mẫu trên code thật đi kèm khoá học.

Bài liên quan: [Git và commit convention](/posts/git) cho phía tác giả; [Clean code: đặt tên, hàm và luồng điều khiển](/posts/clean-code-dat-ten-ham-va-luong-dieu-khien) cho những gì reviewer nhìn vào khi đánh giá độ dễ đọc.

## 1. Review để làm gì

Hai mục tiêu, cả hai đều quan trọng:

1. **Kiểm soát chất lượng**, ở hai tầng. Chất lượng **sản phẩm**: bug, lỗ hổng bảo mật, hành vi sai so với yêu cầu. Chất lượng **codebase**: thiết kế, khả năng bảo trì, tính nhất quán; thứ mà test không đo được nhưng quyết định tốc độ của team sau sáu tháng.
2. **Phát triển con người.** Hard skill: reviewer học phần code mình chưa biết, tác giả học cách làm tốt hơn. Soft skill: tác giả tập trình bày thay đổi của mình (viết mô tả, giải thích lựa chọn), reviewer tập lắng nghe và góp ý sao cho người ta muốn nghe.

Một hệ quả phụ có giá trị lớn: **kiến thức lan ra**. Mỗi phần code có ít nhất hai người hiểu, nên một người nghỉ phép không làm cả team đứng (tăng "bus factor").

Review **không** phải để tìm mọi bug (đó là việc của test và CI), cũng không phải để áp khẩu vị cá nhân lên code người khác.

:::tradeoff[Review trước khi merge, sau khi merge, hay pair programming]{level=senior}
- **Review trước khi merge** (mặc định của GitHub/GitLab): chặn được lỗi trước khi vào nhánh chính, để lại lịch sử thảo luận. Giá phải trả: độ trễ chờ review, dễ thành nút cổ chai nếu reviewer chậm.
- **Review sau khi merge** (ship rồi review, hay dùng cho thay đổi nhỏ của team tin nhau, có feature flag và rollback nhanh): không chặn luồng, nhưng lỗi đã vào nhánh chính và có thể đã lên production.
- **Pair/mob programming**: review diễn ra liên tục trong lúc viết, phản hồi ngay, nhưng tốn hai người cho một việc và không để lại bản ghi viết.
Nhiều team trộn: pair cho phần khó hoặc người mới, review trước merge cho mọi thứ chạm tiền, bảo mật hay schema, và cho phép "merge rồi review" với thay đổi tài liệu, cấu hình nhỏ.
:::

## 2. Review cái gì: checklist

Khoá học liệt kê bảy mục: chức năng, thiết kế, độ dễ đọc, tính nhất quán, test, tài liệu, và **khen điểm tốt**. Với backend Java/Spring, mình mở rộng thành bảng dưới, kèm câu hỏi cụ thể để hỏi khi đọc:

| Khía cạnh | Câu hỏi | Ví dụ backend |
| --- | --- | --- |
| Chức năng | Code làm đúng yêu cầu chưa? Các case biên? | Đặt phòng 0 đêm, check-in đúng hôm nay, số khách bằng sức chứa |
| Thiết kế | Đặt đúng tầng chưa? Có phức tạp hơn cần không? | Logic nghiệp vụ trong controller; interface chỉ có một implementation |
| Dễ đọc | Người khác đọc có hiểu không cần hỏi? | Tên biến `aDays`, method 200 dòng, comment nói "cái gì" thay vì "vì sao" |
| Nhất quán | Có theo convention của repo? | Response envelope, mã lỗi, cách đặt tên endpoint |
| Test | Test có kiểm tra hành vi, có case lỗi không? | Chỉ có happy path; mock cả thứ đang được test |
| Tài liệu | README, API doc, ADR có cần cập nhật? | Endpoint mới chưa có trong OpenAPI |
| Concurrency, transaction | Hai request cùng lúc thì sao? Transaction bao đến đâu? | `SELECT ... FOR UPDATE` thiếu `ORDER BY`; gọi HTTP bên trong transaction |
| Lỗi và timeout | Phụ thuộc ngoài chậm hoặc chết thì sao? | Không đặt timeout; retry không idempotent |
| Bảo mật | Input có được kiểm tra? Có lộ dữ liệu? | Nối chuỗi vào SQL; log số thẻ; thiếu kiểm tra quyền sở hữu |
| Hiệu năng | Có N+1, query không index, load cả bảng? | `findAll()` rồi lọc trong Java |
| Dữ liệu và tương thích | Migration có chạy được trên bảng lớn? API cũ còn dùng được? | Thêm cột `NOT NULL` không default; đổi tên field JSON |
| Quan sát được | Lỗi xảy ra thì có log, metric đủ để điều tra? | `catch (Exception e) {}`; log thiếu request id |
| Điểm tốt | Có gì đáng học? | Một test tái hiện race condition; một tên hàm rất rõ |

Thứ tự đọc cũng quan trọng: **mô tả PR** (để biết mục đích), **test** (để biết hành vi mong muốn), **các file lớn nhất về thiết kế** (interface, entity, migration), rồi mới đến chi tiết. Đọc từ trên xuống theo thứ tự file mà GitHub sắp xếp dễ sa vào chi tiết trước khi hiểu tổng thể.

:::pitfall[Chỉ đọc phần diff là bỏ sót bug nằm ở phần không đổi]{level=mid}
Diff chỉ cho thấy dòng thay đổi, không cho thấy những chỗ **lẽ ra phải đổi theo**. Đổi ý nghĩa giá trị trả về của một method mà không xem các chỗ gọi nó; thêm một giá trị enum mà không xem các `switch` trên enum đó; thêm cột mà không có migration; sửa entity mà không sửa DTO và API doc. Khi review thay đổi ở một method public hay một kiểu dữ liệu dùng chung, mở IDE (hoặc tính năng "find usages" của nền tảng review) để xem các chỗ dùng, không chỉ đọc trên trang diff.
:::

## 3. Quy trình

Khoá học chia hai loại:

- **Thay đổi nhỏ → peer review**: một (hoặc hai) reviewer đọc trên MR, comment bất đồng bộ.
- **Thay đổi lớn → group review**: tác giả trình bày cho cả nhóm (hoặc những người liên quan) trong một buổi, đi qua thiết kế và các điểm rủi ro. Với thay đổi kiến trúc, tốt nhất có design doc được duyệt **trước** khi viết code, để buổi review code không biến thành buổi tranh luận thiết kế.

Các bước, mình diễn đạt lại theo luồng của khoá học:

```mermaid
flowchart TD
  A[Tác giả làm xong feature/bugfix] --> B[Tự review diff, viết mô tả MR có bối cảnh]
  B --> C{Build và test trên CI xanh?}
  C -- không --> A
  C -- có --> D{Thay đổi lớn?}
  D -- không --> E[Gán reviewer: peer review]
  D -- có --> F[Hẹn buổi group review]
  E --> G[Reviewer đọc theo checklist, comment có nhãn]
  F --> G
  G --> H{Có comment chặn?}
  H -- có --> I[Tác giả sửa các điểm đã thống nhất, trả lời từng comment]
  I --> G
  H -- không --> J[Reviewer approve, merge]
```

**Phía tác giả** chịu phần lớn trách nhiệm cho một buổi review tốt:

- Tự đọc lại diff trước khi gán reviewer. Phần lớn lỗi vặt (log debug quên xoá, file thừa) được bắt ở đây.
- Viết mô tả đủ bối cảnh: vì sao thay đổi, thay đổi gì, đã test thế nào, rủi ro và cách rollback. Một template:

```markdown
## Vì sao
Booking bị tạo trùng khi client retry (ticket BOOK-142).

## Thay đổi
- Thêm UNIQUE(request_id) cho bảng booking (migration V42, tạo index CONCURRENTLY).
- Service trả về booking cũ khi gặp request_id đã tồn tại.

## Kiểm tra
- Test tích hợp: hai request cùng request_id song song -> 1 booking, 2 response giống nhau.
- Chạy migration trên bản sao dữ liệu staging: 38 giây, không khoá bảng.

## Rủi ro và rollback
- Dữ liệu cũ có 12 request_id trùng: đã gộp ở V41. Rollback: drop index, code cũ vẫn chạy.
```

- Chỉ gán reviewer khi CI đã xanh: reviewer không nên mất công đọc code chưa biên dịch.

**Phía reviewer**: đọc theo checklist, trả lời **nhanh**. Hướng dẫn của Google đặt mức tối đa là một ngày làm việc cho lần phản hồi đầu tiên; nhiều team đặt mục tiêu vài giờ. Review chậm làm tác giả chuyển sang việc khác, rồi phải nạp lại bối cảnh khi quay lại, và khuyến khích PR to (vì "đằng nào cũng chờ lâu").

## 4. Kích thước thay đổi

Thay đổi nhỏ thì review nhanh, review kỹ, và ra code tốt hơn. Slide của khoá học ghi "Google khoảng 250 dòng mỗi lần review, giữ dưới 400 dòng". Ý thì đúng, nhưng con số cần sửa nguồn:

:::pitfall[Con số 250 dòng của Google là trích sai nguồn]{level=mid}
Hướng dẫn code review của Google (eng-practices, phần "small CLs") nói khoảng **100 dòng** thường là cỡ hợp lý cho một thay đổi và **1.000 dòng** thường là quá lớn, tuỳ reviewer đánh giá. Con số **200–400 dòng** đến từ một nghiên cứu khác (SmartBear thực hiện tại Cisco): khả năng phát hiện lỗi giảm rõ khi một lần review vượt khoảng 400 dòng, khi tốc độ đọc vượt khoảng 500 dòng mỗi giờ, hoặc khi buổi review kéo dài quá 60–90 phút. Cả hai cùng kết luận: nhỏ hơn thì tốt hơn. Khi trích dẫn trong tài liệu của team, ghi đúng nguồn.
:::

Cách chia một thay đổi lớn:

- **Tách refactor khỏi thay đổi hành vi.** PR 1 đổi tên, dời file, tách method (không đổi hành vi, test cũ vẫn xanh); PR 2 mới thêm logic. Reviewer đọc PR 1 rất nhanh vì chỉ cần kiểm tra "không đổi hành vi".
- **Xếp chồng PR** (stacked PRs): PR 2 dựa trên nhánh của PR 1, mỗi PR review riêng.
- **Feature flag**: merge từng phần chưa bật, bật khi đủ.
- **Migration tách riêng, theo kiểu expand/contract**: thêm cột mới (expand), deploy code ghi cả hai, backfill, chuyển đọc sang cột mới, rồi mới xoá cột cũ (contract), mỗi bước một PR.
- **Thay đổi sinh tự động** (format lại toàn repo, code generate, nâng version thư viện) ở PR riêng, ghi rõ trong mô tả.

:::tradeoff[Một PR lớn hay nhiều PR nhỏ xếp chồng]{level=mid}
- **Một PR lớn**: reviewer thấy toàn cảnh trong một lần, không phải quản lý nhiều nhánh. Nhưng review chậm và nông, rủi ro dồn vào một lần merge, khó rollback một phần.
- **Nhiều PR nhỏ**: mỗi PR review kỹ trong 15–30 phút, merge sớm, xung đột ít. Đổi lại: tốn công rebase chuỗi PR khi PR đầu đổi, và reviewer dễ mất bức tranh tổng, nên PR đầu tiên (hoặc mô tả của chuỗi) phải nói rõ đích đến.
Cách dung hoà: một design doc hay issue mô tả toàn bộ, rồi chuỗi PR nhỏ trỏ về đó.
:::

## 5. Thái độ và cách viết comment

Ba nguyên tắc về thái độ từ khoá học: **lịch sự**, **đóng góp** (đưa ra cách tốt hơn, không chỉ chỉ ra cái sai), **dạy chứ không chê**. Cụ thể hoá:

- Comment về **code**, không về **người**: "hàm này nhận `null` thì sao?" thay vì "bạn không nghĩ tới null à?".
- **Giải thích vì sao**, kèm link nếu có (tài liệu, bài viết, một bug cũ).
- **Đưa phương án thay thế**, tốt nhất là đoạn code gợi ý (GitHub/GitLab có tính năng "suggestion" để tác giả bấm áp dụng).
- **Hỏi khi không chắc**: "mình hiểu là X, đúng không?" thường mở ra thông tin reviewer không có.
- **Khen cụ thể** khi thấy điểm tốt. Không phải xã giao: nó cho tác giả biết cái gì nên giữ.

**Gắn nhãn cho comment** để tác giả biết mức độ. Khoá học dùng bốn nhãn:

| Nhãn | Nghĩa | Chặn merge? |
| --- | --- | --- |
| `TODO` | Lỗi thật hoặc rủi ro, phải sửa | Có |
| `NIT` | Chi tiết nhỏ (đặt tên, format) | Không |
| `OPTIONAL` | Gợi ý, tác giả tự quyết | Không |
| `FYI` | Thông tin để biết, không cần làm gì | Không |

Mình thêm hai nhãn hay dùng: `QUESTION` (cần câu trả lời, chưa phải yêu cầu sửa) và `PRAISE` (điểm tốt).

| Comment kém | Comment tốt hơn |
| --- | --- |
| "Sai rồi." | "TODO: field này không `final` nên `@RequiredArgsConstructor` không đưa vào constructor, Spring không inject, request đầu tiên sẽ NPE. Đề nghị thêm `final`." |
| "Sao không dùng Optional?" | "OPTIONAL: trả `Optional<Booking>` sẽ buộc chỗ gọi xử lý trường hợp không có, thay vì quên kiểm tra `null`. Không bắt buộc trong PR này." |
| "Tên tệ quá." | "NIT: `aDays` hơi khó đoán, `availableNights` có rõ hơn không?" |
| (không nói gì về điểm tốt) | "PRAISE: test tái hiện hai booking song song rất hay, mình sẽ dùng lại cách này." |

:::til[Conventional Comments: nhãn, decoration và chủ đề trên một dòng]{level=mid}
Conventional Comments là một quy ước công khai cho comment review theo dạng `nhãn (decoration): chủ đề`, ví dụ `issue (blocking): field không final nên không được inject`, `suggestion (non-blocking): ...`, `nitpick: ...`, `question: ...`, `praise: ...`. Phần decoration tách hẳn "loại góp ý" khỏi "có chặn merge không". Bốn nhãn TODO/NIT/OPTIONAL/FYI của khoá học ánh xạ gần đúng sang `issue (blocking)`, `nitpick`, `suggestion (non-blocking)`, `note`. Chọn bộ nào cũng được, miễn cả team dùng chung và ghi vào hướng dẫn đóng góp.
:::

:::pitfall[Comment không có nhãn biến mọi góp ý thành điều kiện merge]{level=mid}
Khi comment không ghi mức độ, tác giả (đặc biệt là người mới) hiểu mọi comment đều phải sửa, kể cả gợi ý về khẩu vị. Kết quả: PR bị giữ thêm vài vòng cho những thứ không quan trọng, còn reviewer thì không biết tác giả bỏ qua comment nào vì không đồng ý hay vì sót. Gắn nhãn cho mọi comment, approve kèm "LGTM, còn vài NIT tuỳ bạn" khi chỉ còn comment không chặn, và tác giả trả lời từng comment (sửa rồi, hoặc lý do không sửa).
:::

## 6. Công cụ: để máy nói những gì máy nói được

Mọi thứ máy kiểm tra được thì để máy kiểm tra, để người review tập trung vào thiết kế và hành vi. Với một repo Spring Boot:

- **Format**: Spotless với google-java-format hay palantir-java-format, chạy trên CI. Không ai cần comment về dấu cách nữa.
- **Lint và phân tích tĩnh**: Checkstyle (convention), Error Prone (lỗi biên dịch được: so sánh sai kiểu, bỏ qua giá trị trả về), SpotBugs và PMD (null, tài nguyên không đóng, đồng bộ sai), SonarQube cho tổng hợp và quality gate.
- **Kiến trúc**: ArchUnit viết luật thành test, ví dụ controller không gọi repository, hay luật bắt đúng lỗi trong buổi review mẫu ở [bài 2](/posts/code-review-bat-dong-va-review-mau) (cần dependency `archunit-junit5`, không chạy trong bài):

```java
@AnalyzeClasses(packages = "com.example.booking")
class ArchitectureTest {
    @ArchTest
    static final ArchRule servicesUseFinalFields = fields()
            .that().areDeclaredInClassesThat().areAnnotatedWith(Service.class)
            .and().areNotStatic()
            .should().beFinal()
            .because("@RequiredArgsConstructor only injects final fields");

    @ArchTest
    static final ArchRule controllersDoNotTouchRepositories = noClasses()
            .that().areAnnotatedWith(RestController.class)
            .should().dependOnClassesThat().areAssignableTo(Repository.class);
}
```

- **Dependency và bí mật**: Dependabot hoặc Renovate để nâng version, OWASP Dependency-Check hay tính năng quét của nền tảng để bắt CVE, gitleaks để chặn secret bị commit.
- **Test và coverage**: JaCoCo báo coverage trên phần code thay đổi (diff coverage) hữu ích hơn một con số cho cả repo.
- **Nền tảng**: `CODEOWNERS` tự gán reviewer theo thư mục, branch protection (cấm push thẳng, bắt CI xanh, bắt N approve), template mô tả PR.

:::tradeoff[Chặn merge bằng máy đến mức nào]{level=senior}
- **Chặn nhiều** (format, lint, test, coverage tối thiểu, quality gate): không ai phải nhắc chuyện vặt, chất lượng nền ổn định. Nhưng check chậm hay chập chờn (flaky) làm mọi người ghét CI và tìm cách bỏ qua, còn ngưỡng coverage cứng (ví dụ 90%) dễ sinh test không kiểm tra gì chỉ để đủ số.
- **Chặn ít, cảnh báo nhiều**: linh hoạt, nhưng cảnh báo không chặn thì dần bị bỏ qua.
Thực tế: chặn những gì nhanh và chắc chắn (build, test, format, secret), cảnh báo những gì cần phán đoán (code smell, coverage trên diff), và sửa ngay check flaky thay vì cho phép chạy lại đến khi xanh.
:::

## Bài tập

### Bài 1: Viết comment có nhãn cho một đoạn code

Đề: review đoạn code dưới đây như trên một MR thật: tìm vấn đề, gắn nhãn, viết comment có hậu quả và cách sửa.

```java
@RestController
@RequiredArgsConstructor
public class OrderController {
    private final JdbcTemplate jdbc;
    private final OrderItemRepository items;
    private static final SimpleDateFormat FMT = new SimpleDateFormat("yyyy-MM-dd");

    @GetMapping("/orders")
    public List<OrderDto> search(@RequestParam String status, @RequestParam String from) {
        try {
            String sql = "SELECT * FROM orders WHERE status = '" + status + "' AND created_at >= '" + from + "'";
            List<Order> orders = jdbc.query(sql, new BeanPropertyRowMapper<>(Order.class));
            List<OrderDto> result = new ArrayList<>();
            for (Order o : orders) {
                result.add(new OrderDto(o.getId(), FMT.format(o.getCreatedAt()), items.findByOrderId(o.getId())));
            }
            return result;
        } catch (Exception e) {
            return List.of();
        }
    }
}
```

Lời giải (các comment mình sẽ viết):

1. **TODO**: nối chuỗi `status` và `from` vào SQL là SQL injection (`status=' OR '1'='1`). Dùng tham số `?` của `JdbcTemplate` (hoặc `NamedParameterJdbcTemplate`), và parse `from` thành `LocalDate` ở tầng controller để input sai bị từ chối với 400.
2. **TODO**: `catch (Exception e) { return List.of(); }` biến mọi lỗi (DB chết, bug) thành "không có đơn nào", người dùng và on-call đều không biết có lỗi. Bỏ catch, để handler toàn cục trả 500 và log (xem [Xử lý lỗi trong Spring Boot](/posts/xu-ly-loi-spring-boot)).
3. **TODO**: `SimpleDateFormat` không thread-safe, mà ở đây là field `static` dùng chung cho mọi request: dưới tải sẽ ra ngày sai hoặc exception. Dùng `DateTimeFormatter` (immutable, thread-safe) với `java.time`.
4. **TODO**: gọi `items.findByOrderId` trong vòng lặp là N+1 query: 500 đơn là 501 query. Lấy items của mọi đơn trong một query (`WHERE order_id IN (...)`) rồi gom bằng `Map`.
5. **TODO**: không phân trang và `SELECT *`: một status phổ biến có thể trả cả trăm nghìn dòng. Thêm `limit` có giới hạn tối đa, chọn đúng cột.
6. **NIT**: logic truy vấn nằm trong controller; chuyển sang service/repository để test được riêng.
7. **QUESTION**: `status` nhận giá trị tự do; có danh sách hợp lệ không? Nếu có, dùng enum để Spring từ chối giá trị lạ.

### Bài 2: Chia một PR 1.400 dòng

Đề: một PR "thêm thanh toán qua ví" gồm: đổi tên package `payment` thành `billing` (600 dòng, toàn import), migration thêm bảng `wallet_transaction`, client gọi API ví, service xử lý callback, endpoint mới, và format lại vài file cũ. Đề xuất cách chia.

Lời giải: (1) PR đổi tên package, chỉ đổi tên, không đổi hành vi, reviewer kiểm tra bằng "CI xanh, diff chỉ có import"; (2) PR format riêng (hoặc bật Spotless cho cả repo trong một PR riêng); (3) PR migration bảng mới (chưa ai dùng, an toàn deploy trước); (4) PR client gọi ví + adapter + test với server giả (WireMock); (5) PR service callback + endpoint, sau feature flag tắt; (6) PR bật flag cho nhóm nhỏ. Mô tả của PR (4) trở đi trỏ về issue tổng. Mỗi PR dưới khoảng 300 dòng thay đổi có nghĩa, review được trong một buổi ngắn.

## Câu hỏi phỏng vấn

### Junior

:::interview[Code review nhằm mục đích gì?]{level=junior}
Kiểm soát chất lượng (bug, bảo mật, thiết kế, khả năng bảo trì của codebase) và phát triển con người (reviewer và tác giả học lẫn nhau, tập trình bày và lắng nghe). Kèm theo là kiến thức lan ra trong team. Review không thay test và không phải chỗ áp khẩu vị cá nhân.
:::

:::interview[Bạn chuẩn bị gì trước khi gửi một PR để review?]{level=junior}
Tự đọc lại diff, xoá code debug, chạy test và đảm bảo CI xanh, viết mô tả gồm vì sao, thay đổi gì, test thế nào, rủi ro và cách rollback. Giữ PR nhỏ và tập trung một việc; tách refactor và format sang PR riêng.
:::

:::interview[Các nhãn TODO, NIT, OPTIONAL, FYI trong comment review nghĩa là gì?]{level=junior}
TODO là vấn đề phải sửa trước khi merge; NIT là chi tiết nhỏ không chặn; OPTIONAL là gợi ý tác giả tự quyết; FYI là thông tin để biết. Gắn nhãn giúp tác giả biết comment nào là điều kiện merge và giúp reviewer không vô tình chặn PR vì khẩu vị.
:::

### Mid

:::interview[Khi review một PR backend, bạn nhìn vào những gì ngoài việc code chạy đúng?]{level=mid}
Concurrency và phạm vi transaction (hai request cùng lúc, side effect trong transaction), lỗi và timeout của phụ thuộc ngoài, bảo mật (input, phân quyền, log dữ liệu nhạy cảm), hiệu năng (N+1, thiếu index, không phân trang), tương thích (migration trên bảng lớn, đổi API), khả năng quan sát (log, metric), và test có kiểm tra case lỗi không.
:::

:::interview[PR bao nhiêu dòng là vừa? Vì sao?]{level=mid}
Hướng dẫn của Google coi khoảng 100 dòng là hợp lý và 1.000 dòng thường quá lớn; nghiên cứu của SmartBear tại Cisco thấy khả năng phát hiện lỗi giảm khi một lần review vượt khoảng 400 dòng hoặc 60–90 phút. Con số chính xác không quan trọng bằng nguyên tắc: PR nhỏ được review kỹ và nhanh, PR lớn bị lướt.
:::

:::interview[Một reviewer để 30 comment về đặt tên và format. Bạn xử lý thế nào ở mức team?]{level=mid}
Đưa những gì máy kiểm tra được vào máy: formatter, Checkstyle, quy ước đặt tên trong hướng dẫn đóng góp, chạy trên CI. Thống nhất nhãn comment để góp ý khẩu vị là NIT không chặn. Nói riêng với reviewer về việc tập trung vào thiết kế và hành vi. Comment về format trên PR nên gần như biến mất.
:::

### Senior

:::interview[Làm sao để review không thành nút cổ chai của team?]{level=senior}
Giữ PR nhỏ; đặt mục tiêu thời gian phản hồi (vài giờ, tối đa một ngày làm việc) và theo dõi nó; `CODEOWNERS` để tự gán và chia tải; cho phép approve kèm NIT; tự động hoá phần máy kiểm tra được; pair với người mới thay vì review nhiều vòng; với thay đổi rủi ro thấp có thể cho phép merge rồi review. Đo cycle time của PR để thấy vấn đề thay vì cảm tính.
:::

:::interview[Bạn đưa luật nào vào CI để giảm việc cho người review một codebase Spring Boot?]{level=senior}
Formatter (Spotless), Checkstyle, Error Prone hoặc SpotBugs, test và diff coverage, quét dependency và secret, và luật kiến trúc bằng ArchUnit: controller không gọi repository, field trong `@Service` phải `final`, package domain không phụ thuộc web. Chặn những check nhanh và chắc; cảnh báo những check cần phán đoán; sửa ngay check flaky.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| pull request / merge request | /pʊl rɪˈkwest/ | yêu cầu gộp thay đổi vào nhánh chính | "I keep pull requests under a few hundred lines so they get a real review." |
| reviewer / author | /rɪˈvjuːə ˈɔːθə/ | người review / người viết code | "The author owns the description; the reviewer owns a timely response." |
| blocking comment | /ˈblɒkɪŋ ˈkɒment/ | comment phải xử lý trước khi merge | "Only correctness and security issues are blocking comments." |
| nitpick | /ˈnɪtpɪk/ | góp ý chi tiết nhỏ | "I prefix style suggestions with 'nit' so nobody feels obliged to change them." |
| LGTM | /el dʒiː tiː em/ | "looks good to me", đồng ý merge | "I approved with LGTM and two optional nits." |
| self-review | /self rɪˈvjuː/ | tác giả tự review trước | "A quick self-review catches most leftover debug code." |
| stacked PRs | /stækt piː ɑːz/ | chuỗi PR nối tiếp nhau | "We shipped the migration as stacked PRs behind a feature flag." |
| expand/contract | /ɪkˈspænd ˈkɒntrækt/ | đổi schema qua nhiều bước tương thích | "Renaming the column took three deploys using expand and contract." |
| static analysis | /ˈstætɪk əˈnæləsɪs/ | phân tích code không cần chạy | "Static analysis flags the obvious issues before a human looks." |
| quality gate | /ˈkwɒləti ɡeɪt/ | điều kiện tự động để được merge | "The quality gate blocks merges when diff coverage drops." |
| flaky test | /ˈfleɪki test/ | test lúc qua lúc trượt | "We quarantine a flaky test immediately instead of rerunning it." |
| bus factor | /bʌs ˈfæktə/ | số người mà team mất đi thì dự án đứng | "Reviews raise the bus factor because every module has a second reader." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
