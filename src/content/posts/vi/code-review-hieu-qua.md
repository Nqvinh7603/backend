---
title: "Code review khi AI viết phần lớn code: mục tiêu, PR nhỏ và comment có nhãn"
description: "Review để làm gì khi số PR tăng nhanh hơn sức đọc của người: chia việc giữa CI, AI và người duyệt, kích thước PR (và con số hay bị trích sai), checklist cho Java/Spring, quy trình peer và group review, comment có nhãn TODO/NIT/OPTIONAL/FYI."
date: 2026-11-18
area: devops-tooling
level: senior
kind: concept
series: backend-advanced
tags: [code-review, pull-request, review-comments, static-analysis, archunit]
---

> Cụm bài **Code review**: **1. Mục tiêu, quy trình và cách viết comment** · [2. Giải quyết bất đồng và review mẫu](/posts/code-review-bat-dong-va-review-mau)

:::summary
```mermaid
flowchart LR
  P["PR"] --> M["CI: format, lint,<br/>ArchUnit, test, secret"]
  M --> A["AI: lượt đọc đầu"]
  A --> H["Người: thiết kế,<br/>hành vi, rủi ro"]
  H --> G["Merge"]
```

- Review có hai mục tiêu: giữ chất lượng và để người trong team học nhau; nó không thay test.
- AI làm số PR tăng, sức đọc của người thì không; máy và AI lo phần lặp lại, người lo phần cần phán đoán.
- PR nhỏ mới được đọc thật. Google: ~100 dòng là hợp lý, 1.000 là quá lớn; 400 dòng là số của SmartBear tại Cisco.
- Đọc mô tả → test → file thiết kế → chi tiết, và mở cả chỗ lẽ ra phải đổi theo.
- Mọi comment có nhãn: `TODO` chặn merge; `NIT`, `OPTIONAL`, `FYI` không chặn.

**Đọc tiếp nếu:** PR của team chờ review hơn một ngày, hoặc bạn từng approve PR 1.500 dòng trong hai phút.
:::

::::sheet
### Review để làm gì
Hai mục tiêu: **kiểm soát chất lượng** (sản phẩm và codebase) và **phát triển con người**. Kèm theo, kiến thức lan ra, tăng **bus factor** (số người mất đi thì dự án đứng).

- Sản phẩm: bug, lỗ hổng bảo mật, hành vi sai yêu cầu
- Codebase: thiết kế, bảo trì, tính nhất quán
- Con người: reviewer và tác giả học lẫn nhau
- Không thay test, không áp khẩu vị cá nhân

### Quy trình một PR
Tác giả chịu phần lớn trách nhiệm: **tự review**, viết mô tả, chỉ gán reviewer khi CI xanh. Thay đổi lớn thì group review.

```mermaid
flowchart TD
  A["Tự review, viết mô tả"] --> C{"CI xanh?"}
  C -- không --> A
  C -- có --> D{"Thay đổi lớn?"}
  D -- không --> E["Peer review"]
  D -- có --> F["Group review"]
  E --> G{"Còn comment chặn?"}
  F --> G
  G -- có --> A
  G -- không --> J["Approve, merge"]
```

### Đọc PR theo thứ tự
Đọc **mô tả → test → file thiết kế** (interface, entity, migration) → chi tiết. Đừng chỉ đọc diff: bug hay nằm ở chỗ lẽ ra phải đổi theo.

- Đổi giá trị trả về mà không xem chỗ gọi
- Thêm giá trị enum mà không xem các `switch`
- Thêm cột mà không có migration
- Backend: thêm concurrency, timeout, bảo mật, N+1

### PR nhỏ được review kỹ
Google: khoảng **100 dòng** là hợp lý, 1.000 là quá lớn. Con số ~400 dòng đến từ SmartBear tại Cisco, không phải Google.

| Cách chia | Ví dụ |
| --- | --- |
| Tách refactor khỏi hành vi | Đổi tên package ở PR riêng |
| Migration expand/contract | Thêm cột, backfill, rồi xoá cột cũ |
| Feature flag | Merge từng phần chưa bật |

### Comment có nhãn
Comment về **code**, không về người; giải thích vì sao và đưa phương án. **Nhãn** cho tác giả biết cái nào chặn merge.

| Nhãn | Nghĩa | Chặn merge? |
| --- | --- | --- |
| `TODO` | Lỗi thật, phải sửa | Có |
| `NIT` | Chi tiết nhỏ | Không |
| `OPTIONAL` | Gợi ý, tác giả quyết | Không |
| `FYI` | Thông tin để biết | Không |

### Ghi nhớ
- Máy kiểm được gì thì để CI: format, lint, ArchUnit, secret.
- Phản hồi đầu tiên tối đa một ngày làm việc.
- Khen cụ thể để tác giả biết cái gì nên giữ.
- Chặn check nhanh và chắc; sửa ngay check flaky.
### Điểm phỏng vấn
- PR bao nhiêu dòng là vừa? → Càng nhỏ càng tốt, ~100 dòng theo Google.
- 30 comment về format? → Đưa formatter lên CI, góp ý khẩu vị là NIT.
- Review thành nút cổ chai? → PR nhỏ, đo thời gian phản hồi, CODEOWNERS.
### Lỗi thường gặp
- Comment không nhãn: mọi góp ý khẩu vị thành điều kiện merge.
- Chỉ đọc diff, bỏ sót chỗ gọi và `switch` lẽ ra phải đổi.
- Ngưỡng coverage cứng 90%: sinh test rỗng cho đủ số.
::::

## 1. Vấn đề thật

Team năm người bật agent viết code: PR mỗi tuần tăng từ 20 lên 55, trung bình 900 dòng, chờ review đầu 2 ngày. Một PR 1.500 dòng được approve sau hai phút; một PR 40 dòng khác nhận 30 comment về đặt tên.

## 2. Vì sao review hỏng

**Ý chính:** sức đọc của người duyệt cố định, còn lượng code thì không; review hỏng khi người phải đọc thứ máy đọc được, hoặc phải đọc quá nhiều cùng lúc.

```mermaid
flowchart LR
  V["Số PR, số dòng tăng"] --> Q["Hàng chờ review dài"]
  Q --> B["PR gộp to hơn<br/>(đằng nào cũng chờ)"]
  B --> S["Đọc lướt, approve hình thức"]
  S --> D["Bug lên production"]
  T["Comment khẩu vị không nhãn"] --> W["Cãi nhau nhiều vòng"]
  W --> Q
```

Review có hai mục tiêu: **chất lượng** (sản phẩm và codebase) và **con người** (reviewer và tác giả học nhau, tăng bus factor). Tìm mọi bug là việc của test và CI.

| Kiểu hỏng | Dấu hiệu | Gốc | Sửa |
| --- | --- | --- | --- |
| Hình thức | PR 1.500 dòng, approve 2 phút | PR quá to, hàng chờ dài | Chia PR, đặt mục tiêu thời gian phản hồi |
| Chiến trường | 30 comment về đặt tên | Người làm việc của formatter; comment không nhãn | Đưa luật lên CI, khẩu vị là `NIT` |
| Nút cổ chai | Chờ 2 ngày, một senior duyệt tất cả | Không chia người, không đo | `CODEOWNERS`, đo thời gian tới review đầu |

Ba kiểu hỏng này như nhau ở mọi ngôn ngữ, PR do người hay agent viết.

## 3. Mô hình tư duy

**Ý chính:** mỗi lớp kiểm thứ nó kiểm tốt nhất: CI cho luật cứng, AI cho lượt đọc đầu, người cho thiết kế, hành vi và rủi ro không đảo ngược được.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Peer review trước merge | mặc định; mọi thứ chạm tiền, bảo mật, schema | tài liệu, cấu hình nhỏ của team tin nhau, có rollback nhanh |
| Group review | thay đổi lớn, nhiều nhóm liên quan | sửa nhỏ; tranh luận thiết kế chưa có design doc |
| Pair/mob programming | phần khó, người mới | việc lặp lại; cần bản ghi thảo luận |
| AI duyệt lượt đầu | tóm tắt diff, tìm lỗi phổ biến, gợi ý test thiếu | thay chữ ký người ở vùng rủi ro cao |
| Chặn merge bằng CI | check nhanh và chắc: build, test, format, secret | check chậm, flaky, hoặc cần phán đoán (coverage cứng 90%) |

## 4. Trong thực tế

**Ý chính:** PR nhỏ, comment có nhãn, và luật của team viết thành test để không ai phải nhắc lại.

| Nhãn | Nghĩa | Chặn merge? |
| --- | --- | --- |
| `TODO` | Lỗi thật hoặc rủi ro, phải sửa | Có |
| `NIT` | Chi tiết nhỏ (đặt tên, format) | Không |
| `OPTIONAL` | Gợi ý, tác giả tự quyết | Không |
| `FYI` | Thông tin để biết, không cần làm gì | Không |

Mình thêm hai nhãn: `QUESTION` (cần câu trả lời, chưa phải yêu cầu sửa) và `PRAISE` (điểm tốt). Mỗi `TODO` nêu hậu quả và cách sửa.

Luật mà reviewer hay phải nhắc thì viết thành test ArchUnit (cần dependency `archunit-junit5`):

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

Luật đầu bắt đúng lỗi trong buổi review mẫu ở [bài 2](/posts/code-review-bat-dong-va-review-mau). Ngôn ngữ khác: dependency-cruiser cho TypeScript, import-linter cho Python, linter tuỳ chỉnh cho Go.

::::deep[Review để làm gì: bus factor và review như buổi dạy]
| Mục tiêu | Gồm |
| --- | --- |
| Chất lượng sản phẩm | Bug, lỗ hổng bảo mật, hành vi sai so với yêu cầu |
| Chất lượng codebase | Thiết kế, bảo trì, tính nhất quán: test không đo được |
| Phát triển con người | Reviewer và tác giả học lẫn nhau |

Hệ quả phụ: **kiến thức lan ra**, mỗi phần code có ít nhất hai người hiểu (tăng "bus factor").

:::tradeoff[Review trước khi merge, sau khi merge, hay pair programming]{level=senior}
| Cách | Được | Mất |
| --- | --- | --- |
| **Trước khi merge** (mặc định GitHub/GitLab) | Chặn lỗi sớm, có lịch sử thảo luận | Chờ review, nút cổ chai |
| **Sau khi merge** | Không chặn luồng | Lỗi có thể đã lên production |
| **Pair/mob programming** | Phản hồi ngay | Hai người một việc, không có bản ghi |

Nhiều team trộn: pair cho phần khó, trước merge cho tiền, bảo mật, schema.
:::

- Bus factor: số người team mất đi thì dự án đứng. Mỗi phần code có hai người hiểu thì một người nghỉ không làm team đứng.
- Hard skill là học code và cách làm; soft skill là tác giả tập trình bày thay đổi, reviewer tập góp ý sao cho người ta muốn nghe.
- Codebase quyết định tốc độ của team sau sáu tháng. Reviewer học phần code mình chưa biết, tác giả học cách làm tốt hơn.
- Trộn đầy đủ: pair cho phần khó hoặc người mới; review trước merge cho mọi thứ chạm tiền, bảo mật hay schema; "merge rồi review" cho tài liệu và cấu hình nhỏ.
- Review sau khi merge hợp với thay đổi nhỏ của team tin nhau, có feature flag và rollback nhanh.
- Dùng review như một buổi dạy người mới (hỏi trước khi chỉ, giải thích vì sao, mỗi PR chỉ 2–3 điểm học chính): xem [bài mentoring cho senior engineer](/posts/mentoring-cho-senior-engineer).
::::

::::deep[Checklist: bảy mục chung, sáu mục backend, và thứ tự đọc]
| Chung | Thêm cho backend |
| --- | --- |
| Chức năng, thiết kế, độ dễ đọc, tính nhất quán, test, tài liệu, **khen điểm tốt** | Concurrency/transaction, lỗi và timeout, bảo mật, hiệu năng, tương thích dữ liệu, khả năng quan sát |

Thứ tự đọc: **mô tả PR** (mục đích) → **test** (hành vi mong muốn) → **file lớn nhất về thiết kế** (interface, entity, migration) → chi tiết.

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

:::pitfall[Chỉ đọc phần diff là bỏ sót bug nằm ở phần không đổi]{level=mid}
Diff không cho thấy chỗ **lẽ ra phải đổi theo**: chỗ gọi khi đổi giá trị trả về, các `switch` khi thêm enum, migration khi thêm cột, DTO và API doc khi sửa entity. Mở IDE ("find usages") để xem chỗ dùng.
:::

- Đọc theo thứ tự file GitHub sắp dễ sa vào chi tiết trước khi hiểu tổng thể.
- "Find usages" cũng có trên nền tảng review; dùng khi thay đổi chạm method public hay kiểu dữ liệu dùng chung.
- Những gì reviewer nhìn vào khi đánh giá độ dễ đọc: [Code dễ đọc cho người và AI: đặt tên, hàm và luồng điều khiển](/posts/clean-code-dat-ten-ham-va-luong-dieu-khien).
::::

::::deep[Quy trình: peer review, group review và mô tả PR mẫu]
Peer review: bất đồng bộ trên MR, một (hoặc hai) reviewer. Group review: tác giả trình bày thiết kế và điểm rủi ro cho nhóm. Thay đổi kiến trúc thì duyệt design doc **trước** khi viết code.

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

**Phía tác giả:** tự đọc lại diff trước, viết mô tả (vì sao, thay đổi gì, test thế nào, rủi ro và cách rollback), chỉ gán reviewer khi CI xanh.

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

**Phía reviewer:** đọc theo checklist, trả lời **nhanh**. Google đặt tối đa một ngày làm việc cho lần phản hồi đầu; nhiều team đặt vài giờ.

- Duyệt design doc trước để buổi review code không thành buổi cãi thiết kế. Group review dành cho nhóm liên quan.
- Tự review bắt phần lớn lỗi vặt: log debug quên xoá, file thừa.
- Reviewer không nên đọc code chưa biên dịch.
- Code do AI agent viết cũng vậy: tác giả tự kiểm chứng trước khi nhờ review.
- Review chậm làm tác giả chuyển việc rồi phải nạp lại bối cảnh, và khuyến khích PR to ("đằng nào cũng chờ lâu").
- Phía tác giả: [Git và commit convention](/posts/git).
::::

::::deep[Kích thước PR: con số đúng nguồn và cách chia]
Nhỏ thì review nhanh, kỹ và ra code tốt hơn; câu "Google khoảng 250 dòng, giữ dưới 400 dòng" trích sai nguồn.

:::pitfall[Con số 250 dòng của Google là trích sai nguồn]{level=mid}
| Nguồn | Nói gì |
| --- | --- |
| **Google** (eng-practices, "small CLs") | Khoảng **100 dòng** thường hợp lý, **1.000 dòng** thường quá lớn, tuỳ reviewer |
| **SmartBear tại Cisco** | **200–400 dòng**: phát hiện lỗi giảm rõ khi vượt ~400 dòng, đọc nhanh hơn ~500 dòng/giờ, hoặc quá 60–90 phút |

Cả hai cùng kết luận nhỏ hơn thì tốt hơn; khi trích, ghi đúng nguồn.
:::

| Cách chia | Làm thế nào |
| --- | --- |
| Tách refactor khỏi hành vi | PR 1 đổi tên, dời file; PR 2 thêm logic |
| Stacked PRs | PR 2 dựa trên nhánh PR 1 |
| Feature flag | Merge từng phần chưa bật |
| Migration expand/contract | Mỗi bước một PR |
| Thay đổi sinh tự động | Format, code generate, nâng version: PR riêng |

:::tradeoff[Một PR lớn hay nhiều PR nhỏ xếp chồng]{level=mid}
| | Một PR lớn | Nhiều PR nhỏ |
| --- | --- | --- |
| Được | Thấy toàn cảnh, không quản lý nhiều nhánh | Mỗi PR review kỹ trong 15–30 phút, merge sớm, ít xung đột |
| Mất | Review chậm và nông, rủi ro dồn một lần, khó rollback một phần | Rebase chuỗi khi PR đầu đổi, reviewer dễ mất bức tranh tổng |

Dung hoà: một design doc hay issue mô tả đích đến, rồi chuỗi PR nhỏ trỏ về đó.
:::

- PR refactor review rất nhanh vì chỉ cần kiểm "không đổi hành vi"; nó gồm đổi tên, dời file, tách method.
- Stacked PRs (xếp chồng PR): mỗi PR review riêng. Feature flag bật khi đủ. Tách refactor: test cũ vẫn xanh.
- Thay đổi sinh tự động gồm format toàn repo, code generate, nâng version thư viện; ghi rõ trong mô tả PR.
- Expand/contract đầy đủ: thêm cột mới (expand), deploy code ghi cả hai, backfill, chuyển đọc sang cột mới, rồi mới xoá cột cũ (contract).
- SmartBear còn khuyên mỗi phiên không quá 60 phút; trang của họ ghi cả hai mốc 60 và 60–90 phút.
::::

::::deep[Cách viết comment: thái độ, ví dụ và Conventional Comments]
Lịch sự, đóng góp, dạy chứ không chê; gắn nhãn mọi comment.

| Nguyên tắc | Ví dụ |
| --- | --- |
| Về **code**, không về **người** | "hàm này nhận `null` thì sao?", không phải "bạn không nghĩ tới null à?" |
| **Giải thích vì sao** | Kèm link tài liệu hoặc bug cũ |
| **Đưa phương án** | Đoạn "suggestion" để tác giả bấm áp dụng |
| **Hỏi khi không chắc** | "mình hiểu là X, đúng không?" |
| **Khen cụ thể** | Để tác giả biết cái gì nên giữ |

| Comment kém | Comment tốt hơn |
| --- | --- |
| "Sai rồi." | "TODO: field này không `final` nên `@RequiredArgsConstructor` không đưa vào constructor, Spring không inject, request đầu tiên sẽ NPE. Đề nghị thêm `final`." |
| "Sao không dùng Optional?" | "OPTIONAL: trả `Optional<Booking>` sẽ buộc chỗ gọi xử lý trường hợp không có, thay vì quên kiểm tra `null`. Không bắt buộc trong PR này." |
| "Tên tệ quá." | "NIT: `aDays` hơi khó đoán, `availableNights` có rõ hơn không?" |
| (không nói gì về điểm tốt) | "PRAISE: test tái hiện hai booking song song rất hay, mình sẽ dùng lại cách này." |

:::til[Conventional Comments: nhãn, decoration và chủ đề trên một dòng]{level=mid}
Conventional Comments là quy ước công khai cho comment review dạng `nhãn (decoration): chủ đề`, ví dụ `issue (blocking): field không final nên không được inject`, `suggestion (non-blocking): ...`, `nitpick: ...`, `question: ...`, `praise: ...`. Decoration tách "loại góp ý" khỏi "có chặn merge không".

Bốn nhãn hay gặp ánh xạ gần đúng: TODO → `issue (blocking)`, NIT → `nitpick`, OPTIONAL → `suggestion (non-blocking)`, FYI → `note`. Lưu ý Conventional Comments cũng có nhãn `todo`, nhưng nghĩa là "thay đổi nhỏ, vặt nhưng bắt buộc", hẹp hơn `TODO` trong bài. Chọn bộ nào cũng được, miễn cả team dùng chung và ghi vào hướng dẫn đóng góp.
:::

:::pitfall[Comment không có nhãn biến mọi góp ý thành điều kiện merge]{level=mid}
Tác giả (nhất là người mới) sửa cả khẩu vị, PR bị giữ thêm vài vòng. Chỉ còn comment không chặn thì approve kèm "LGTM, còn vài NIT tuỳ bạn".
:::

- Link giải thích có thể là tài liệu, bài viết, một bug cũ. "Suggestion" là tính năng của GitHub/GitLab. Khen cụ thể không phải xã giao.
- "Đóng góp" nghĩa là đưa cách tốt hơn, không chỉ chỉ ra cái sai.
- Hỏi khi không chắc cũng mở ra thông tin reviewer không có.
- Không nhãn thì reviewer cũng không biết comment bị bỏ qua vì không đồng ý hay vì sót.
- Tác giả trả lời từng comment: đã sửa, hoặc lý do không sửa.
::::

::::deep[Công cụ: để máy nói những gì máy nói được]
Máy kiểm tra được gì thì để CI làm; chặn bằng check nhanh và chắc, cảnh báo với check cần phán đoán.

| Loại (repo Spring Boot) | Công cụ |
| --- | --- |
| Format | Spotless (google-java-format, palantir-java-format) |
| Lint, phân tích tĩnh | Checkstyle, Error Prone, SpotBugs, PMD; SonarQube tổng hợp và quality gate |
| Kiến trúc | ArchUnit: luật phụ thuộc viết thành test |
| Dependency, bí mật | Dependabot/Renovate, OWASP Dependency-Check, gitleaks |
| Test, coverage | JaCoCo, diff coverage |
| Nền tảng | `CODEOWNERS` tự gán reviewer; branch protection; template mô tả PR |

ArchUnit cấm controller gọi repository trong luật thứ hai ở mục 4 (code mục 4 không chạy trong bài).

:::tradeoff[Chặn merge bằng máy đến mức nào]{level=senior}
| | Chặn nhiều | Chặn ít, cảnh báo nhiều |
| --- | --- | --- |
| Được | Không ai phải nhắc chuyện vặt | Linh hoạt |
| Mất | Check chậm hay flaky làm mọi người ghét CI; ngưỡng coverage cứng (ví dụ 90%) sinh test rỗng | Cảnh báo không chặn dần bị bỏ qua |

Chặn build, test, format, secret; cảnh báo code smell, coverage trên diff; sửa ngay check flaky.
:::

- Spotless chạy trên CI: không ai phải comment về dấu cách nữa.
- Checkstyle: convention. Error Prone: so sánh sai kiểu, bỏ qua giá trị trả về. SpotBugs và PMD: null, tài nguyên không đóng, đồng bộ sai.
- Dependabot hoặc Renovate nâng version; OWASP Dependency-Check hay tính năng quét của nền tảng bắt CVE; gitleaks chặn secret bị commit.
- Diff coverage (coverage trên phần code thay đổi) hữu ích hơn một con số cho cả repo.
- `CODEOWNERS` gán reviewer theo thư mục. Branch protection: cấm push thẳng, bắt CI xanh, bắt N approve.
- Chặn nhiều gồm format, lint, test, coverage tối thiểu, quality gate. Flaky là check chập chờn: sửa ngay thay vì chạy lại đến khi xanh.
- Khi team đã chọn kiến trúc (layered, hexagonal, clean), viết luật phụ thuộc của nó thành test ArchUnit thay vì trông vào mắt người review; luật mẫu cho từng kiểu có ở [Kiến trúc codebase](/posts/kien-truc-layered-hexagonal-clean).
::::

::::deep[Tham khảo]
Kiểm tháng 11/2026:

- [Google eng-practices: Small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html): "100 dòng thường hợp lý, 1.000 dòng thường quá lớn, tuỳ reviewer".
- [Google eng-practices: Speed of code reviews](https://google.github.io/eng-practices/review/reviewer/speed.html): tối đa một ngày làm việc cho lần phản hồi.
- [SmartBear: Best practices for peer code review](https://smartbear.com/learn/code-review/best-practices-for-peer-code-review/): 200–400 dòng mỗi lần, mật độ phát hiện lỗi giảm khi đọc nhanh hơn 500 dòng/giờ, không quá 60 phút mỗi phiên (cùng trang cũng nhắc 60–90 phút).
- [Conventional Comments](https://conventionalcomments.org/): nhãn `praise`, `nitpick`, `suggestion`, `issue`, `todo`, `question`, `thought`, `chore`, `note`; decoration `(blocking)`, `(non-blocking)`, `(if-minor)`.
::::

## 5. Làm việc với AI

**Ý chính:** cho AI đọc lượt đầu và soạn phần giấy tờ; người duyệt vẫn ký tên cho thứ được merge.

**Giao cho AI:** tóm tắt diff theo vùng rủi ro, soạn mô tả PR, đề xuất cách chia PR lớn, gợi ý test còn thiếu.

**Tự kiểm khi AI tham gia review:**

- [ ] Comment của bot cũng có nhãn; không comment bot nào tự động chặn merge nếu chưa có người xác nhận.
- [ ] Mô tả PR do AI soạn khớp diff: mọi file được nhắc đều có trong diff và ngược lại.
- [ ] "Không đổi hành vi" có bằng chứng: test đặc tả có trước, không chỉ "test vẫn xanh".
- [ ] PR trên ~400 dòng thay đổi có nghĩa thì đã được yêu cầu chia, kể cả khi agent viết.
- [ ] Tóm tắt của AI không thay việc mở chỗ gọi, `switch`, migration lẽ ra phải đổi theo.
- [ ] Luật bot nhắc lần thứ hai thì đưa thành check CI hoặc dòng trong `AGENTS.md`.

Checklist theo rủi ro và cổng máy cho PR do agent mở: [Duyệt code AI viết](/posts/duyet-code-ai-viet).

**Prompt mẫu:**

```text
Đọc diff của PR này. Không sửa code.
1. Tóm tắt thay đổi theo vùng: tiền, quyền, dữ liệu, migration, concurrency, API công khai, còn lại.
2. Liệt kê mọi thay đổi hành vi, kể cả khi lỗi và khi input null.
3. Liệt kê chỗ có thể phải đổi theo nhưng không có trong diff (chỗ gọi, switch, DTO, migration).
4. Mỗi góp ý ghi một nhãn TODO/NIT/OPTIONAL/FYI/QUESTION, kèm hậu quả và cách sửa.
Không đánh TODO cho góp ý khẩu vị.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán của người duyệt: tìm lỗi trong code trông đúng, chọn cách chia, đọc số liệu của quy trình.

### Bài 1: Duyệt endpoint do AI viết

Agent mở PR "Thêm API tìm đơn theo trạng thái, đã test tay". Viết comment có nhãn, mỗi `TODO` có hậu quả và cách sửa.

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

::::deep[Lời giải Bài 1: bảy comment có nhãn]
1. **TODO**: nối chuỗi `status` và `from` vào SQL là SQL injection (`status=' OR '1'='1`). Dùng tham số `?` của `JdbcTemplate` (hoặc `NamedParameterJdbcTemplate`), và parse `from` thành `LocalDate` ở tầng controller để input sai bị từ chối với 400.
2. **TODO**: `catch (Exception e) { return List.of(); }` biến mọi lỗi (DB chết, bug) thành "không có đơn nào", người dùng và on-call đều không biết có lỗi. Bỏ catch, để handler toàn cục trả 500 và log (xem [Xử lý lỗi trong Spring Boot](/posts/xu-ly-loi-spring-boot)).
3. **TODO**: `SimpleDateFormat` không thread-safe, mà ở đây là field `static` dùng chung cho mọi request: dưới tải sẽ ra ngày sai hoặc exception. Dùng `DateTimeFormatter` (immutable, thread-safe) với `java.time`.
4. **TODO**: gọi `items.findByOrderId` trong vòng lặp là N+1 query: 500 đơn là 501 query. Lấy items của mọi đơn trong một query (`WHERE order_id IN (...)`) rồi gom bằng `Map`.
5. **TODO**: không phân trang và `SELECT *`: một status phổ biến có thể trả cả trăm nghìn dòng. Thêm `limit` có giới hạn tối đa, chọn đúng cột.
6. **NIT**: logic truy vấn nằm trong controller; chuyển sang service/repository để test được riêng.
7. **QUESTION**: `status` nhận giá trị tự do; có danh sách hợp lệ không? Nếu có, dùng enum để Spring từ chối giá trị lạ.

"Đã test tay" với vài status thật thì cả bảy lỗi đều không lộ: đó là lý do review đọc hành vi khi lỗi và khi tải, không chỉ happy path.
::::

### Bài 2: Chọn cách chia PR 1.400 dòng mà AI đề xuất

PR "thêm thanh toán qua ví" gồm: đổi tên package `payment` thành `billing` (600 dòng, toàn import), migration thêm bảng `wallet_transaction`, client gọi API ví, service xử lý callback, endpoint mới, và format lại vài file cũ. AI đề xuất: (A) giữ một PR, nhờ hai reviewer; (B) hai PR: "refactor" và "feature"; (C) sáu PR nối tiếp sau feature flag. Chọn và nêu lý do.

::::deep[Lời giải Bài 2: chọn C, sáu PR nối tiếp]
(A) chỉ chia người đọc, không chia rủi ro: 600 dòng import vẫn làm loãng phần logic. (B) tốt hơn nhưng PR "feature" vẫn trộn migration, client và endpoint. Chọn (C):

1. PR đổi tên package: chỉ đổi tên, không đổi hành vi; reviewer kiểm bằng "CI xanh, diff chỉ có import".
2. PR format riêng (hoặc bật Spotless cho cả repo trong một PR riêng).
3. PR migration bảng mới (chưa ai dùng, an toàn deploy trước).
4. PR client gọi ví + adapter + test với server giả (WireMock).
5. PR service callback + endpoint, sau feature flag tắt.
6. PR bật flag cho nhóm nhỏ.

Mô tả của PR (4) trở đi trỏ về issue tổng. Mỗi PR dưới khoảng 300 dòng thay đổi có nghĩa, review được trong một buổi ngắn. (B) hợp lý khi không có feature flag và migration đã có sẵn.
::::

### Bài 3: Đọc số liệu review của team

Sau ba tháng dùng agent: thời gian tới review đầu tiên trung vị 31 giờ; PR trung vị 870 dòng; 58% PR trên 500 dòng được approve dưới 5 phút; 40% comment là về format và đặt tên; một senior duyệt 70% PR. Chẩn đoán và nêu ba việc làm trong tuần này.

::::deep[Lời giải Bài 3]
Đủ cả ba kiểu hỏng ở mục 2: PR to và hàng chờ dài sinh approve hình thức; người làm việc của formatter; một người là nút cổ chai.

1. Bật formatter và linter chặn merge trên CI, thống nhất góp ý khẩu vị là `NIT`: bỏ được phần lớn 40% comment kia.
2. Thêm `CODEOWNERS` theo thư mục để chia người duyệt; senior chỉ bắt buộc ở vùng rủi ro cao.
3. Đặt quy ước kích thước (ví dụ cảnh báo trên 400 dòng thay đổi có nghĩa) cho cả người và agent, ghi vào `AGENTS.md`; theo dõi thời gian tới review đầu, mục tiêu dưới một ngày làm việc.

Approve dưới 5 phút cho PR 500 dòng là tín hiệu, không phải tội: hỏi người duyệt đã dựa vào gì.
::::

## Ghi nhớ

- [ ] Nêu được hai mục tiêu của review và vì sao nó không thay test.
- [ ] Chia việc: CI cho luật cứng, AI cho lượt đọc đầu, người cho thiết kế, hành vi và rủi ro.
- [ ] Trích đúng nguồn: Google 100 / 1.000 dòng; SmartBear tại Cisco 200–400 dòng.
- [ ] Chia PR: tách refactor, stacked PRs, feature flag, expand/contract.
- [ ] Mọi comment có nhãn, hậu quả và cách sửa; chỉ `TODO` chặn merge.
- [ ] Yêu cầu PR do agent viết có bằng chứng "không đổi hành vi" và đủ nhỏ để đọc.

Đọc thêm cho thời AI: [Duyệt code AI viết](/posts/duyet-code-ai-viet), checklist theo rủi ro và cổng kiểm tự động cho PR do agent mở.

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
| rubber-stamp review | /ˈrʌbə stæmp rɪˈvjuː/ | review hình thức, approve không đọc | "A 1,500-line PR approved in two minutes is a rubber-stamp review." |
