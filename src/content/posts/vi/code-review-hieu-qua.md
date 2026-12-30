---
title: "Code review khi AI viết phần lớn code: mục tiêu, PR nhỏ và comment có nhãn"
description: "Review để làm gì khi số PR tăng nhanh hơn sức đọc của người: chia việc giữa CI, AI và người duyệt, kích thước PR (và con số hay bị trích sai), checklist cho Java/Spring, quy trình peer và group review, comment có nhãn TODO/NIT/OPTIONAL/FYI."
date: 2026-11-18
area: work
level: senior
access: pro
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
### Mục tiêu của code review
Code review giữ chất lượng code và giúp người trong team học lẫn nhau. Nhiều người hiểu code thì **bus factor** tăng, tức là phải mất nhiều người hơn dự án mới dừng lại.

- Tìm bug, lỗ hổng bảo mật và hành vi sai yêu cầu
- Giữ thiết kế nhất quán và dễ bảo trì
- Reviewer và tác giả học lẫn nhau
- Review không thay test và không để áp sở thích cá nhân

### Quy trình review một pull request
Tác giả tự review, viết mô tả và chỉ gán reviewer khi CI xanh. Thay đổi lớn thì cả nhóm cùng review.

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

### Thứ tự đọc một pull request
Đọc mô tả trước, rồi tới test, file thiết kế (interface, entity, migration) và cuối cùng là chi tiết. Mở cả code ngoài diff, vì bug hay nằm ở chỗ lẽ ra phải đổi theo.

- Đổi giá trị trả về thì xem các chỗ gọi
- Thêm giá trị enum thì xem các `switch`
- Thêm cột thì phải có migration
- Code backend thì xem thêm concurrency, timeout, bảo mật, N+1

### Kích thước pull request và cách chia nhỏ
Theo Google, PR khoảng 100 dòng là hợp lý và 1.000 dòng là quá lớn. Con số 400 dòng hay được trích là từ nghiên cứu của SmartBear tại Cisco.

| Cách chia | Ví dụ |
| --- | --- |
| Tách refactor khỏi thay đổi hành vi | Đổi tên package ở PR riêng |
| Migration expand/contract | Thêm cột, backfill, rồi xoá cột cũ |
| Feature flag | Merge từng phần khi tính năng còn tắt |

### Nhãn comment TODO, NIT, OPTIONAL, FYI
Comment nói về code, giải thích lý do và đưa phương án sửa. Nhãn cho tác giả biết comment nào chặn merge.

| Nhãn | Nghĩa | Chặn merge? |
| --- | --- | --- |
| `TODO` | Lỗi thật, phải sửa | Có |
| `NIT` | Chi tiết nhỏ | Không |
| `OPTIONAL` | Gợi ý, tác giả quyết | Không |
| `FYI` | Thông tin để biết | Không |

### Ghi nhớ
- CI kiểm format, lint, luật ArchUnit và secret.
- Reviewer phản hồi lần đầu trong một ngày làm việc.
- Khen cụ thể để tác giả biết cách làm nào nên giữ.
- Chỉ chặn merge bằng check nhanh và ổn định, check flaky thì sửa ngay.
### Điểm phỏng vấn
- PR bao nhiêu dòng là vừa? → Càng nhỏ càng tốt, Google gợi ý khoảng 100 dòng.
- PR có 30 comment về format thì làm gì? → Chạy formatter trên CI, góp ý theo sở thích gắn nhãn NIT.
- Review chậm thì sửa thế nào? → Chia nhỏ PR, đo thời gian phản hồi, chia người duyệt bằng CODEOWNERS.
### Lỗi thường gặp
- Comment không có nhãn nên góp ý theo sở thích cũng chặn merge.
- Chỉ đọc diff nên bỏ sót chỗ gọi và `switch` lẽ ra phải đổi.
- Bắt coverage đủ 90% nên người viết thêm test rỗng cho đủ số.
::::

## AI làm số PR tăng nhanh hơn khả năng review

**Khi agent viết code, số PR tăng nhanh hơn sức đọc của người duyệt, nên có PR được approve mà không ai đọc kỹ.**

Một team năm người bật agent viết code:

- PR mỗi tuần tăng từ 20 lên 55, trung bình 900 dòng, chờ review đầu 2 ngày.
- Một PR 1.500 dòng được approve sau hai phút.
- Một PR 40 dòng khác nhận 30 comment về đặt tên.

## Ba vấn đề thường gặp khi code review và cách sửa

**Để máy kiểm những gì máy kiểm được và chia PR cho nhỏ, vì mỗi ngày người duyệt chỉ đọc kỹ được một lượng code nhất định.**

| Vấn đề | Dấu hiệu | Cách sửa |
| --- | --- | --- |
| Duyệt mà không đọc | PR 1.500 dòng, approve 2 phút | chia PR, đặt mục tiêu thời gian phản hồi |
| Tranh luận chi tiết nhỏ | 30 comment về đặt tên | đưa luật lên CI, góp ý theo sở thích gắn `NIT` |
| Chờ review lâu | chờ 2 ngày, một senior duyệt tất cả | `CODEOWNERS`, đo thời gian tới review đầu |

### Phân việc review giữa CI, AI và người duyệt

Tìm mọi bug là việc của test và CI.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Peer review trước merge | mặc định; mọi thứ chạm tiền, bảo mật, schema | tài liệu, cấu hình nhỏ có rollback nhanh |
| AI duyệt lượt đầu | tóm tắt diff, lỗi phổ biến, test thiếu | thay người duyệt ở vùng rủi ro cao |
| Chặn merge bằng CI | check nhanh và ổn định: build, test, format, secret | check chậm, flaky, hoặc cần phán đoán |

Mỗi comment gắn một nhãn. Chỉ `TODO` (lỗi hoặc rủi ro) chặn merge, và phải nêu hậu quả kèm cách sửa. Các nhãn khác: `NIT` (chi tiết nhỏ), `OPTIONAL` (gợi ý), `FYI` (để biết), `QUESTION` (câu hỏi), `PRAISE` (lời khen).

## Kiểm quy ước kiến trúc Java bằng ArchUnit

**Quy ước nào reviewer hay phải nhắc thì viết thành test ArchUnit, để CI kiểm thay người.**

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

Ngôn ngữ khác: dependency-cruiser cho TypeScript, import-linter cho Python.

::::deep[Chia PR lớn thế nào]
- **Tách refactor khỏi feature**: PR đổi tên package chỉ có import, reviewer kiểm bằng "CI xanh, diff chỉ có import".
- **Stacked PRs**: chuỗi PR nối tiếp, mỗi cái dưới ~300 dòng thay đổi có nghĩa.
- **Feature flag**: merge code mới ở trạng thái tắt, bật sau.
- **Expand/contract** cho migration: thêm bảng hoặc cột trước, chưa ai dùng nên deploy an toàn.
- Thứ tự đọc một PR: mô tả, test, file thiết kế, rồi chi tiết; mở cả chỗ gọi, `switch`, DTO lẽ ra phải đổi theo.
::::

## Dùng AI trong code review

**AI tóm tắt và gợi ý, còn người vẫn phải xác nhận trước khi một comment của bot được chặn merge.**

Giao cho AI: tóm tắt diff theo vùng rủi ro, soạn mô tả PR, đề xuất cách chia PR lớn, gợi ý test còn thiếu. Rồi tự kiểm:

- [ ] Comment của bot cũng có nhãn, và không tự chặn merge khi chưa có người xác nhận.
- [ ] Mô tả PR do AI soạn khớp diff: mọi file được nhắc đều có trong diff và ngược lại.
- [ ] "Không đổi hành vi" có bằng chứng: test đặc tả có trước, không chỉ "test vẫn xanh".
- [ ] PR trên ~400 dòng thay đổi có nghĩa đã được yêu cầu chia, kể cả khi agent viết.

## Bài tập

### Bài 1: Duyệt endpoint tìm đơn hàng do AI viết

Agent mở PR "Thêm API tìm đơn theo trạng thái, đã test tay". Viết comment có nhãn, mỗi `TODO` có hậu quả và cách sửa.

```java
private static final SimpleDateFormat FMT = new SimpleDateFormat("yyyy-MM-dd");

@GetMapping("/orders")
public List<OrderDto> search(@RequestParam String status, @RequestParam String from) {
    try {
        String sql = "SELECT * FROM orders WHERE status = '" + status + "' AND created_at >= '" + from + "'";
        List<Order> orders = jdbc.query(sql, new BeanPropertyRowMapper<>(Order.class));
        List<OrderDto> result = new ArrayList<>();
        for (Order o : orders)
            result.add(new OrderDto(o.getId(), FMT.format(o.getCreatedAt()), items.findByOrderId(o.getId())));
        return result;
    } catch (Exception e) {
        return List.of();
    }
}
```

::::deep[Lời giải Bài 1]
1. **TODO**: nối chuỗi vào SQL là SQL injection (`status=' OR '1'='1`). Dùng tham số `?`, parse `from` thành `LocalDate` để input sai bị từ chối với 400.
2. **TODO**: `catch (Exception e) { return List.of(); }` biến mọi lỗi (DB chết, bug) thành "không có đơn nào". Bỏ catch, để handler toàn cục trả 500 và log.
3. **TODO**: `SimpleDateFormat` `static` dùng chung không thread-safe: dưới tải ra ngày sai. Dùng `DateTimeFormatter`.
4. **TODO**: `findByOrderId` trong vòng lặp là N+1: 500 đơn là 501 query. Lấy items bằng một `WHERE order_id IN (...)`.
5. **TODO**: không phân trang, `SELECT *`: status phổ biến trả cả trăm nghìn dòng.
6. **QUESTION**: `status` có danh sách hợp lệ không? Nếu có, dùng enum.

"Đã test tay" với vài status thật thì không phát hiện được lỗi nào ở trên. Người review phải xem cả lúc có lỗi và lúc tải cao, ngoài trường hợp mọi thứ đều đúng.
::::

### Bài 2: Phân tích số liệu code review của team

Sau ba tháng dùng agent: thời gian tới review đầu trung vị 31 giờ; PR trung vị 870 dòng; 58% PR trên 500 dòng được approve dưới 5 phút; 40% comment là về format và đặt tên; một senior duyệt 70% PR. Chẩn đoán, nêu ba việc làm trong tuần này.

::::deep[Lời giải Bài 2]
Team này gặp đủ cả ba vấn đề trong bảng ở đầu bài.

1. Bật formatter và linter chặn merge trên CI, góp ý theo sở thích gắn `NIT`. Cách này bỏ được phần lớn 40% comment kia.
2. `CODEOWNERS` theo thư mục; senior chỉ bắt buộc ở vùng rủi ro cao.
3. Quy ước kích thước (cảnh báo trên 400 dòng thay đổi có nghĩa) cho cả người và agent, ghi vào `AGENTS.md`; mục tiêu review đầu dưới một ngày làm việc.

Approve dưới 5 phút cho PR 500 dòng là dấu hiệu cần tìm hiểu. Hỏi người duyệt đã dựa vào đâu để approve, đừng vội trách.
::::

## Tóm tắt

- Review giữ chất lượng và giúp người học nhau; nó không thay test.
- CI cho luật cứng, AI cho lượt đọc đầu, người cho thiết kế, hành vi và rủi ro.
- PR nhỏ mới được đọc thật; chia bằng tách refactor, stacked PRs, feature flag.
- Mọi comment có nhãn; chỉ `TODO` chặn merge, kèm hậu quả và cách sửa.
- Quy ước phải nhắc tới lần thứ hai thì viết thành check tự động trên CI.

Đọc thêm: [Duyệt code AI viết](/posts/duyet-code-ai-viet).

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
