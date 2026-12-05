---
title: "Codebase thân thiện với AI agent: AGENTS.md, test nhanh, quy ước kiểm bằng máy"
description: "Agent code tốt tới đâu là do vòng phản hồi: lệnh build và test ghi rõ trong AGENTS.md, test module chạy dưới một phút, quy ước kiến trúc kiểm bằng ArchUnit thay vì nhắc trong review, ranh giới module rõ. Quy tắc nào để ở đâu."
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
```mermaid
flowchart LR
  C["Đọc ngữ cảnh<br/>AGENTS.md, code mẫu"] --> E["Sửa code"]
  E --> F["Phản hồi máy<br/>compile, test, ArchUnit"]
  F -->|đỏ, có lý do| E
  F -->|xanh| P["Mở PR"]
```

- Agent lặp "đọc, sửa, chạy kiểm tra, sửa tiếp"; vòng này nhanh và rõ thì code tốt, chậm hoặc im lặng thì agent đoán.
- AGENTS.md ghi lệnh build, test, cấu trúc và quy ước; ngắn, cụ thể, kiểm được.
- Quy tắc bắt buộc đặt trong **check tự động** (ArchUnit, linter, test); AGENTS.md chỉ là ngữ cảnh, agent có thể bỏ qua.
- Test module chạy dưới 60 giây, không flaky; agent không chạy test 14 phút sau mỗi lần sửa.
- Thông báo lỗi nói cách sửa: `because("controller đi qua service")` giúp người lẫn agent.

**Đọc tiếp nếu:** PR của coding agent hay bị trả về vì "sai quy ước", hoặc bạn đang viết AGENTS.md đầu tiên cho repo.
:::

::::sheet
### Agent cần gì
| Cần | Đặt ở đâu |
| --- | --- |
| Lệnh build, test, chạy local | AGENTS.md |
| Quy ước bắt buộc | ArchUnit, linter, test |
| Phản hồi nhanh | test module < 60 s |
| Biết sửa ở đâu | package theo feature, tên rõ |
| Hành động bị cấm | hook, quyền, CI |

### AGENTS.md
Định dạng mở, "README cho agent". Codex, Copilot coding agent, Cursor, Gemini CLI… đọc; file gần thư mục đang sửa nhất được ưu tiên. Claude Code đọc AGENTS.md khi repo không có CLAUDE.md, hoặc import bằng `@AGENTS.md`.

### Quy tắc để ở đâu
- Cần ngữ cảnh, linh hoạt → AGENTS.md
- Phải luôn đúng → check tự động
- Không được làm → hook, quyền, CI chặn
- Cần phán đoán → người review

### Ghi nhớ
- File ngữ cảnh ngắn (Claude Code khuyên < 200 dòng mỗi file).
- Mỗi quy ước trong review lặp lại 3 lần: viết thành check.
- Thông báo lỗi có lý do và cách sửa.
### Điểm phỏng vấn
- Làm codebase hợp với agent thế nào? → Vòng phản hồi nhanh, quy ước kiểm bằng máy.
- AGENTS.md đủ chưa? → Chưa; đó là ngữ cảnh, không phải luật.
- Đo hiệu quả? → Tỉ lệ PR agent merge không sửa, thời gian vòng test.
### Lỗi thường gặp
- AGENTS.md 800 dòng chép README.
- Quy tắc "đừng làm X" chỉ nằm trong file ngữ cảnh.
- Test flaky khiến agent tắt test cho xanh.
::::

## 1. Vấn đề

Team cho coding agent làm 60 ticket trong tháng. 40% PR bị trả về: controller gọi thẳng repository, `LocalDateTime.now()` khắp nơi, `@Disabled` cho test đỏ. Cả ba quy ước đều "ai trong team cũng biết". Bộ test chạy 14 phút nên agent chỉ chạy test của file nó sửa.

## 2. Ý chính

Agent chỉ biết thứ **được viết ra** hoặc **được máy báo lỗi**. Quy ước nằm trong đầu người review thì với agent nó không tồn tại. Mỗi quy tắc đặt ở mức rẻ nhất mà vẫn đủ chắc:

| Chỗ đặt | Dùng khi | Không dùng khi |
| --- | --- | --- |
| AGENTS.md | lệnh build/test, cấu trúc thư mục, "sửa tính năng X thì xem package Y" | quy tắc mà vi phạm là lỗi nghiêm trọng |
| Check tự động (ArchUnit, Checkstyle, test) | invariant kiến trúc, cấm API | quy tắc cần phán đoán ("tên hàm dễ hiểu") |
| Hook, quyền, branch protection | không sửa migration đã chạy, không đọc `.env`, không push thẳng `main` | gợi ý phong cách |
| Người review | thiết kế, nghiệp vụ, đánh đổi | thứ máy kiểm được |

Một nhận xét review lặp lại lần thứ ba thì viết thành check. Tài liệu Claude Code nói rõ: CLAUDE.md là ngữ cảnh, không phải cấu hình bắt buộc; muốn chặn một hành động thì dùng hook. Người mới vào team gặp đúng những vấn đề này; agent chỉ làm chúng lộ ra nhanh hơn.

## 3. Trong Java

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

Ngôn ngữ khác: TypeScript dùng dependency-cruiser; Python có import-linter; Go dùng golangci-lint và thư mục `internal/`.

::::deep[Mẫu AGENTS.md và test dưới 60 giây]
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

Giữ file dưới khoảng 200 dòng, không chứa secret. Test nhanh: tách unit khỏi integration, Testcontainers dùng chung cho cả suite, `Clock.fixed(...)` thay `Thread.sleep`. Test flaky làm agent học rằng "đỏ thì chạy lại".
::::

## 4. Làm việc với AI

**Giao cho AI:** quét repo liệt kê lệnh build/test và thời gian chạy, nháp AGENTS.md, đổi nhận xét review hay lặp thành rule ArchUnit, tìm test flaky từ lịch sử CI.

**Tự kiểm trong code AI viết:**

- [ ] Mọi lệnh trong AGENTS.md chạy được trên máy sạch, thời gian ghi đúng.
- [ ] Không có câu chung chung ("viết code sạch", "tuân theo best practice").
- [ ] Mỗi quy tắc "luôn" hay "không bao giờ" có check tự động tương ứng.
- [ ] Rule ArchUnit có `because(...)` nói cách sửa, và xanh trên code hiện tại (hoặc dùng `FreezingArchRule`).
- [ ] Không có secret, URL nội bộ nhạy cảm trong file ngữ cảnh.

## 5. Bài tập

### Bài 1: Chọn dòng nào giữ trong AGENTS.md

AI nháp AGENTS.md có năm dòng. Với mỗi dòng: giữ, chuyển thành check tự động, hay xoá?

```text
1. Luôn viết code sạch và dễ bảo trì.
2. Chạy unit test một module: ./mvnw -q -pl order test (≈ 20 s).
3. Không bao giờ gọi repository từ controller.
4. DB staging: postgres://admin:S3cret@10.0.3.7/shop
5. Sửa luồng thanh toán thì đọc payment/README.md trước.
```

::::deep[Lời giải Bài 1]
- **1, xoá**: không cụ thể, không kiểm được, tốn ngữ cảnh.
- **2, giữ**: đúng thứ agent cần nhất, có thời gian chạy.
- **3, giữ một dòng ngắn và thêm rule ArchUnit**: "không bao giờ" phải được máy kiểm.
- **4, xoá ngay và xoay mật khẩu**: secret trong repo, ai cũng đọc được. Ghi "lấy kết nối staging từ vault".
- **5, giữ**: chỉ đường tới ngữ cảnh chi tiết mà không nhét cả vào file chính.
::::

### Bài 2: Đọc sự cố

Trong hai tuần, 30% PR của agent đỏ CI ở `OrderExpiryTest`; chạy lại thì xanh. Ba PR gần nhất agent thêm `@RetryingTest(3)` hoặc `@Disabled`, mô tả "test flaky, không liên quan". Test dùng `LocalDateTime.now()` và `Thread.sleep(1000)`. Chẩn đoán, việc trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- Test phụ thuộc đồng hồ thật và thời gian ngủ; trên máy CI bận, một giây chưa đủ. Agent không phân biệt được flaky với lỗi thật nên chọn cách rẻ nhất để xanh: tắt test.
- 15 phút: từ chối các PR thêm `@Disabled`/retry; ghi test vào issue flaky đã biết.
- Sửa gốc: inject `Clock`, test dùng `Clock.fixed(...)` và tiến thời gian bằng tay, bỏ `Thread.sleep`. Thêm rule `noSystemClock`, check CI fail khi PR thêm `@Disabled` mà không có link issue, và dòng AGENTS.md "test đỏ không liên quan thì báo lại, không tắt".
::::

## Tóm tắt

- Chất lượng của agent phụ thuộc vòng phản hồi: ngữ cảnh, tốc độ, độ rõ của lỗi.
- AGENTS.md ngắn, cụ thể, có lệnh và thời gian chạy.
- Quy tắc "không bao giờ" phải được máy kiểm hoặc chặn cứng.
- Rule ArchUnit có `because` nói cách sửa.
- Test module dưới 60 giây, không flaky.

Đọc thêm: [CI/CD cho backend Spring Boot](/posts/ci-cd-pipeline-cho-backend).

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
