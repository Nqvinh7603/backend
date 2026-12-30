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

Một team giao cho coding agent 60 ticket trong một tháng. 24 PR bị trả về với các lý do lặp lại: controller gọi thẳng repository, `LocalDateTime.now()` nằm khắp nơi, test đỏ thì gắn `@Disabled`. Ai trong team cũng biết các quy ước này. Agent chỉ biết những gì nằm trong repo và những gì máy in ra, thiếu thì đoán rồi làm tiếp.

## Viết file AGENTS.md cho coding agent

**Đặt ở gốc repo một file `AGENTS.md` ngắn, ghi lệnh test kèm thời gian chạy và các quy ước agent phải theo.**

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

- Codex, Copilot coding agent, Cursor và Gemini CLI đều đọc file này. Claude Code đọc khi repo không có `CLAUDE.md`; có rồi thì thêm dòng `@AGENTS.md` vào đó.
- Gõ lại từng lệnh trên một máy sạch. Lệnh sai làm agent mất thời gian hơn là không ghi.
- Claude Code khuyên dưới 200 dòng, vì file càng dài agent làm theo càng kém. Tài liệu riêng của module thì để trong module đó và dẫn tới bằng một dòng.

## Kiểm quy ước kiến trúc bằng test ArchUnit

**`AGENTS.md` chỉ là lời dặn, agent vẫn có lúc bỏ sót, nên quy ước nào máy kiểm được thì viết thành test.**

Trong Java, dùng ArchUnit:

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

- Câu trong `because(...)` hiện trong thông báo lỗi, nên viết nó như một chỉ dẫn sửa.
- Rule thứ hai chỉ bắt `LocalDateTime.now()` không tham số. Code có `Instant.now()` hay `LocalDate.now()` thì viết thêm rule.
- Repo cũ có nhiều vi phạm thì dùng `FreezingArchRule`: ghi lại vi phạm đang có, chỉ báo cái mới.
- TypeScript có dependency-cruiser, Python có import-linter.

Tên hàm và nghiệp vụ vẫn cần người đọc. Nhận xét nào viết tới lần thứ ba mà máy kiểm được thì chuyển thành test. Agent viết rule cũng được, nhưng phải thấy rule đỏ trên code sai rồi mới tin.

## Chặn thao tác nguy hiểm bằng hook, quyền và branch protection

**Việc gây hại ngay khi chạy phải chặn trước bằng hook, quyền cấp cho agent và branch protection, vì đợi CI báo là muộn.**

Ví dụ: sửa một file migration đã chạy, đọc `.env`, push thẳng lên `main`.

## Rút ngắn thời gian chạy test để agent tự sửa lỗi

**Test chạy càng nhanh thì agent tự sửa được càng nhiều lỗi trước khi bạn phải đọc PR.**

```mermaid
flowchart LR
  C["Đọc ngữ cảnh<br/>AGENTS.md, code mẫu"] --> E["Sửa code"]
  E --> F["Phản hồi máy<br/>compile, test, ArchUnit"]
  F -->|đỏ, có lý do| E
  F -->|xanh| P["Mở PR"]
```

Bộ test của team trên mất 14 phút, nên agent chỉ chạy test của file vừa sửa rồi mở PR. Để test một module chạy dưới 60 giây:

- Tách unit test khỏi integration test.
- Dùng chung một bộ Testcontainers.
- Bỏ các `Thread.sleep`.

Test flaky (lúc xanh lúc đỏ) còn hại hơn test chậm, vì người và agent quen dần với việc bỏ qua test đỏ.

Sau một tháng, xem lại tỉ lệ PR của agent được merge mà không phải sửa. Cách đưa các kiểm tra này vào pipeline có ở bài [CI/CD cho backend Spring Boot](https://steelreed.com/posts/ci-cd-pipeline-cho-backend/).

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
