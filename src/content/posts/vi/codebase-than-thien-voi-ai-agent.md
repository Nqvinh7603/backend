---
title: "Codebase thân thiện với AI agent: AGENTS.md, test nhanh, quy ước kiểm bằng máy"
description: "Coding agent hay mở PR sai quy ước vì nó không biết quy ước đó tồn tại. Bài này đi từ file AGENTS.md đầu tiên, tới test ArchUnit thay cho lời nhắc trong review, rồi tới bộ test đủ nhanh để agent chịu chạy."
date: 2026-11-27
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [ai-agent, agents-md, archunit, fast-feedback, developer-experience, clean-code]
coverIcon: "lucide:bot"
---

> Cụm bài **Backend thời AI**: [1. Gọi LLM từ backend](/posts/goi-llm-tu-backend) · [2. Chi phí và độ trễ LLM API](/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection và bảo mật ứng dụng LLM](/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Duyệt code AI viết](/posts/duyet-code-ai-viet) · [5. RAG với pgvector](/posts/rag-postgresql-pgvector) · [6. Tìm kiếm lai](/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability cho LLM call](/posts/observability-cho-llm-call) · [8. Đánh giá output LLM](/posts/danh-gia-output-llm) · [9. Gọi tool và agent](/posts/goi-tool-va-agent-trong-backend) · **10. Codebase thân thiện với AI agent**

:::summary
Agent chỉ biết những gì được viết trong repo và những gì máy báo lỗi. Lệnh build, lệnh test và cấu trúc thư mục thì ghi vào AGENTS.md. Quy ước bắt buộc thì viết thành test để build tự đỏ, vì lời dặn trong file có lúc bị bỏ qua. Test của một module nên chạy dưới 60 giây.
:::

::::sheet
### Những thứ coding agent cần
| Cần | Đặt ở đâu |
| --- | --- |
| Lệnh build, test, chạy local | AGENTS.md |
| Quy ước bắt buộc | ArchUnit, linter, test |
| Phản hồi nhanh | Test một module dưới 60 giây |
| Biết sửa ở đâu | Package theo feature, tên rõ |
| Hành động bị cấm | Hook, quyền, branch protection |

### File hướng dẫn AGENTS.md
AGENTS.md là README cho agent, được Codex, Copilot coding agent, Cursor và Gemini CLI đọc. File gần thư mục đang sửa nhất được ưu tiên. Claude Code đọc nó khi repo không có CLAUDE.md, hoặc khi CLAUDE.md có dòng `@AGENTS.md`.

### Chọn AGENTS.md, test hay hook
- Hướng dẫn chung thì ghi vào AGENTS.md
- Quy ước bắt buộc thì viết thành test
- Thao tác bị cấm thì chặn bằng hook, quyền
- Việc cần phán đoán thì để người review

### Ghi nhớ
- Giữ AGENTS.md ngắn, Claude Code khuyên dưới 200 dòng.
- Nhận xét review lặp lại lần thứ ba thì viết thành test.
- Thông báo lỗi nên có lý do và cách sửa.
### Điểm phỏng vấn
- Làm codebase hợp với agent thế nào? → Cho test chạy nhanh, kiểm quy ước bằng test.
- Chỉ có AGENTS.md đã đủ chưa? → Chưa, vì không có gì ép agent làm theo.
- Đo hiệu quả thế nào? → Xem tỉ lệ PR của agent merge không phải sửa và thời gian test.
### Lỗi thường gặp
- AGENTS.md dài 800 dòng vì chép lại README.
- Điều cấm chỉ ghi trong AGENTS.md, không có gì chặn.
- Test flaky khiến agent tắt test để CI xanh.
::::

Một team giao cho coding agent 60 ticket trong một tháng. 24 PR bị trả về, và lý do cứ lặp lại: controller gọi thẳng repository, `LocalDateTime.now()` nằm khắp nơi, test đỏ thì gắn `@Disabled`. Người review bực, vì mấy chuyện này ai trong team cũng biết.

Agent thì không. Nó chỉ có những gì nằm trong repo và những gì máy in ra khi chạy lệnh. Người mới vào làm tuần đầu cũng thiếu đúng từng ấy thứ, nhưng họ còn quay sang hỏi người ngồi cạnh. Agent thì đoán rồi làm tiếp.

## Viết file AGENTS.md cho coding agent

Bắt đầu bằng một file `AGENTS.md` ở gốc repo, hiểu như README dành cho agent. Codex, Copilot coding agent, Cursor và Gemini CLI đều đọc file này. Claude Code cũng đọc khi repo không có `CLAUDE.md`; nếu có rồi thì thêm dòng `@AGENTS.md` vào trong đó.

```text
## Lệnh
- Unit test một module: ./mvnw -q -pl order test   (≈ 20 s)
- Toàn bộ trước khi mở PR: ./mvnw verify            (≈ 4 phút)
## Kiến trúc
- web -> service -> persistence; ArchitectureTest kiểm.
- Thời gian lấy từ Clock được inject, không gọi now().
## Khi test đỏ
- Không thêm @Disabled hay retry; báo lại kèm log.
```

Phần có ích nhất là lệnh test kèm thời gian chạy. Viết xong, bạn sang một máy sạch gõ lại từng lệnh trong file. Một lệnh sai ở đây làm agent mất thời gian hơn là không ghi gì.

File nên ngắn. Claude Code khuyên dưới 200 dòng, vì file càng dài thì agent làm theo càng kém. Tài liệu riêng của từng module cứ để trong module đó, ở đây chỉ cần một dòng dẫn tới tài liệu đó.

## Kiểm quy ước kiến trúc bằng test ArchUnit

AGENTS.md chỉ là lời dặn. Tài liệu của Claude Code nói thẳng rằng file này là ngữ cảnh, không có gì ép agent phải theo. Bạn dặn "controller không gọi repository" thì phần lớn các lần nó làm đúng, nhưng sẽ có lần nó bỏ sót.

Vì vậy quy ước nào kiểm tự động được thì nên viết thành test. Trong Java, ArchUnit biến quy ước kiến trúc thành test JUnit bình thường:

```java
@AnalyzeClasses(packages = "com.shop", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {
    @ArchTest
    static final ArchRule controllersGoThroughServices =
        noClasses().that().resideInAPackage("..web..")
            .should().dependOnClassesThat().resideInAPackage("..persistence..")
            .because("controller gọi service, không gọi repository (AGENTS.md: Kiến trúc)");

    @ArchTest
    static final ArchRule noSystemClock =
        noClasses().should().callMethod(LocalDateTime.class, "now")
            .because("inject java.time.Clock để test điều khiển được thời gian");

    @ArchTest
    static final ArchRule featuresAreIndependent =
        slices().matching("com.shop.(*)..").should().beFreeOfCycles();
}
```

Câu trong `because(...)` sẽ hiện ngay trong thông báo lỗi, nên hãy viết nó như một chỉ dẫn sửa. Đọc "inject java.time.Clock" là agent biết việc phải làm ở lần chạy sau. Rule thứ hai chỉ bắt `LocalDateTime.now()` không tham số; code của bạn có `Instant.now()` hay `LocalDate.now()` thì viết thêm rule cho chúng.

Bật rule lên một repo cũ, gần như chắc chắn bạn thấy rất nhiều vi phạm. `FreezingArchRule` ghi lại các vi phạm đang có và chỉ báo cái mới, phần cũ dọn dần. TypeScript có dependency-cruiser, Python có import-linter làm việc tương tự.

Tên hàm có dễ hiểu không, nghiệp vụ có đúng không thì vẫn cần người đọc. Còn nhận xét nào phải viết tới lần thứ ba mà máy kiểm được thì chuyển nó thành test. Nhờ agent viết rule cũng được, miễn là bạn thấy nó đỏ trên một đoạn code sai rồi mới tin.

## Chặn thao tác nguy hiểm bằng hook, quyền và branch protection

Agent sửa một file migration đã chạy, đọc `.env` hay push thẳng lên `main` thì đợi CI báo là muộn rồi. Mấy việc này chặn bằng hook, bằng quyền cấp cho agent và branch protection.

## Rút ngắn thời gian chạy test để agent tự sửa lỗi

Cả bộ test của team ở đầu bài mất 14 phút, nên agent chỉ chạy test của file vừa sửa rồi mở PR. Vòng làm việc của nó là thế này:

```mermaid
flowchart LR
  C["Đọc ngữ cảnh<br/>AGENTS.md, code mẫu"] --> E["Sửa code"]
  E --> F["Phản hồi máy<br/>compile, test, ArchUnit"]
  F -->|đỏ, có lý do| E
  F -->|xanh| P["Mở PR"]
```

Phản hồi quay lại càng nhanh thì agent tự sửa được càng nhiều trước khi bạn phải đọc PR. Hãy nhắm tới mức test một module dưới 60 giây. Thường thì tách unit test khỏi integration test, cho cả suite dùng chung một bộ Testcontainers và bỏ các `Thread.sleep` là đã gần tới.

Test flaky, tức là lúc xanh lúc đỏ, còn gây hại hơn test chậm. Chạy lại vài lần thấy xanh thì người hay agent đều nghĩ rằng test đỏ có thể bỏ qua, và `@Disabled` bắt đầu xuất hiện trong PR.

Sau một tháng, xem lại hai con số: bao nhiêu phần trăm PR của agent được merge mà không phải sửa, và test một module mất mấy giây. Cách đưa các kiểm tra này vào pipeline có ở bài [CI/CD cho backend Spring Boot](https://steelreed.com/posts/ci-cd-pipeline-cho-backend/).

## Bài tập

### Bài 1: Chọn nội dung nên giữ trong AGENTS.md

AI nháp cho bạn AGENTS.md năm dòng. Dòng nào giữ, dòng nào chuyển thành test, dòng nào xoá?

```text
1. Luôn viết code sạch và dễ bảo trì.
2. Chạy unit test một module: ./mvnw -q -pl order test (≈ 20 s).
3. Không bao giờ gọi repository từ controller.
4. DB staging: postgres://admin:S3cret@10.0.3.7/shop
5. Sửa luồng thanh toán thì đọc payment/README.md trước.
```

::::deep[Lời giải Bài 1]
1. Xoá. Câu này không kiểm được và không đổi việc agent làm.
2. Giữ. Agent cần nhất là dòng này, lại có sẵn thời gian chạy.
3. Giữ một dòng ngắn và thêm rule ArchUnit. Đã viết "không bao giờ" thì phải có test kiểm.
4. Xoá ngay và đổi mật khẩu, vì nó nằm trong lịch sử Git rồi, xoá dòng thôi chưa đủ. Thay bằng "lấy kết nối staging từ vault".
5. Giữ. Một dòng dẫn tới tài liệu thanh toán giúp file này ngắn, khỏi phải chép cả tài liệu vào đây.
::::

### Bài 2: Sửa test flaky dùng LocalDateTime.now() và Thread.sleep

Trong hai tuần, 30% PR của agent đỏ CI ở `OrderExpiryTest`, chạy lại thì xanh. Ba PR gần nhất, agent thêm `@RetryingTest(3)` hoặc `@Disabled` và ghi "test flaky, không liên quan". Test này dùng `LocalDateTime.now()` và `Thread.sleep(1000)`. Nguyên nhân là gì, 15 phút tới bạn làm gì, và sửa gốc ra sao?

::::deep[Lời giải Bài 2]
Test dựa vào đồng hồ thật và `Thread.sleep` một giây. Máy CI bận thì một giây không đủ, nên nó đỏ ngẫu nhiên. Agent không phân biệt được với lỗi thật và chọn cách nhanh nhất để CI xanh.

Trong 15 phút tới, trả lại các PR thêm `@Disabled` hoặc retry, rồi mở issue ghi nhận test này đang flaky để người khác khỏi mất công tìm.

Sửa gốc thì inject `Clock` vào code tính hạn đơn hàng, trong test dùng `Clock.fixed(...)` và tự đẩy thời gian đi, bỏ `Thread.sleep`. Sau đó thêm rule `noSystemClock`, cho CI báo lỗi khi PR thêm `@Disabled` mà không kèm link issue, và ghi vào AGENTS.md: "test đỏ không liên quan thì báo lại, không tắt".
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| feedback loop | /ˈfiːdbæk luːp/ | vòng phản hồi | "An agent is only as good as its feedback loop." |
| coding agent | /ˈkəʊdɪŋ ˈeɪdʒənt/ | AI tự sửa code và chạy lệnh | "Our coding agent opens about ten PRs a day." |
| architecture test | /ˈɑːkɪtɛktʃər tɛst/ | test kiểm quy ước kiến trúc | "The layering rule is an architecture test, not a review comment." |
| flaky test | /ˈfleɪki tɛst/ | test lúc xanh lúc đỏ | "Flaky tests teach agents to disable tests." |
| guardrail | /ˈɡɑːdreɪl/ | rào chắn tự động | "Hooks are guardrails; AGENTS.md is guidance." |
| context file | /ˈkɒntɛkst faɪl/ | file ngữ cảnh cho agent | "Keep the context file short and specific." |
| deterministic | /dɪˌtɜːmɪˈnɪstɪk/ | tất định, chạy lần nào cũng như nhau | "Injecting a Clock made the expiry test deterministic." |
