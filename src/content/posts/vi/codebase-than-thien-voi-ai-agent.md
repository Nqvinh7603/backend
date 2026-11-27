---
title: "Codebase thân thiện với AI agent: AGENTS.md, test nhanh, quy ước kiểm bằng máy"
description: "Agent code tốt tới đâu là do vòng phản hồi: lệnh build và test ghi rõ trong AGENTS.md, test module chạy dưới một phút, quy ước kiến trúc kiểm bằng ArchUnit thay vì nhắc trong review, ranh giới module rõ. Quy tắc nào để ở đâu."
date: 2026-11-27
area: oop-design
level: mid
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

**Đọc tiếp nếu:** team đã dùng coding agent và PR của nó hay bị trả về vì "sai quy ước", hoặc bạn đang viết AGENTS.md đầu tiên cho repo.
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

## 1. Vấn đề thật

Team cho coding agent làm 60 ticket trong tháng. 40% PR bị trả về: controller gọi thẳng repository, dùng `LocalDateTime.now()` khắp nơi, thêm `@Disabled` cho test đỏ. Cả ba quy ước đều "ai trong team cũng biết". Bộ test chạy 14 phút nên agent chỉ chạy test của file nó sửa.

## 2. Vì sao agent làm sai những thứ "ai cũng biết"

**Ý chính:** agent chỉ biết thứ được viết ra hoặc được máy báo lỗi. Quy ước nằm trong đầu người review thì với agent nó không tồn tại.

```mermaid
flowchart TB
  K["Quy ước của team"] --> H["Trong đầu người review"]
  K --> D["Trong AGENTS.md"]
  K --> A["Trong check tự động"]
  H --> H2["Agent không biết.<br/>Bắt được ở review, tốn một vòng"]
  D --> D2["Agent thường theo,<br/>có lúc bỏ qua"]
  A --> A2["Đỏ ngay khi chạy test.<br/>Agent tự sửa"]
```

Một coding agent làm việc theo vòng: đọc ngữ cảnh, sửa, chạy compile và test, đọc lỗi, sửa tiếp. Chất lượng bị giới hạn bởi ba thứ của vòng đó:

| Yếu tố | Tốt | Tệ |
| --- | --- | --- |
| Ngữ cảnh | lệnh, cấu trúc, ví dụ mẫu được ghi rõ | "hỏi anh Nam", wiki cũ |
| Tốc độ phản hồi | test module 30–60 s | 14 phút, agent bỏ qua |
| Độ rõ của lỗi | "controller không được phụ thuộc persistence: đi qua service" | test đỏ không message, flaky |

Người mới vào team cũng gặp đúng ba vấn đề này; agent chỉ làm chúng lộ ra nhanh hơn.

## 3. Mô hình tư duy

**Ý chính:** mỗi quy tắc đặt ở mức **rẻ nhất mà vẫn đủ chắc**: ngữ cảnh cho thứ cần hiểu, check cho thứ phải luôn đúng, chặn cứng cho thứ không được làm.

| Chỗ đặt | Dùng khi | Không dùng khi |
| --- | --- | --- |
| AGENTS.md | lệnh build/test, cấu trúc thư mục, quy ước đặt tên, "sửa tính năng X thì xem package Y" | quy tắc bắt buộc mà vi phạm là lỗi nghiêm trọng |
| Check tự động (ArchUnit, Checkstyle, Error Prone, test) | bất biến kiến trúc, cấm API, định dạng | quy tắc cần phán đoán ("tên hàm dễ hiểu") |
| Hook, quyền, branch protection | không sửa migration đã chạy, không đọc `.env`, không push thẳng `main` | gợi ý phong cách |
| Người review | thiết kế, nghiệp vụ, đánh đổi | thứ máy kiểm được |

Quy tắc chuyển mức: một nhận xét review lặp lại lần thứ ba thì viết thành check. Tài liệu Claude Code nói thẳng: CLAUDE.md là ngữ cảnh, không phải cấu hình bắt buộc; muốn chặn một hành động bất kể agent quyết gì thì dùng hook.

## 4. Trong Java

**Ý chính:** ArchUnit biến quy ước kiến trúc thành unit test chạy trong vài giây, kèm lý do để agent tự sửa.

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
        slices().matching("com.shop.(*)..").should().beFreeOfCycles()
            .because("mỗi feature sửa được độc lập");
}
```

Ngôn ngữ khác: TypeScript dùng dependency-cruiser hoặc eslint-plugin-boundaries; Python có import-linter; Go dùng `go vet`, golangci-lint và thư mục `internal/`. Đã kiểm với agents.md và tài liệu Claude Code về memory.

::::deep[Mẫu AGENTS.md cho một service Spring Boot]

```markdown
# AGENTS.md

## Lệnh
- Build + test một module: `./mvnw -q -pl order -am verify` (≈ 45 s)
- Chỉ unit test + ArchUnit: `./mvnw -q -pl order test` (≈ 20 s)
- Integration test cần Docker (Testcontainers): `./mvnw -q -pl order verify -Pit`
- Format trước khi commit: `./mvnw spotless:apply`

## Cấu trúc
- Package theo feature: `com.shop.order`, `com.shop.payment`; trong mỗi feature: `web`, `service`, `persistence`.
- Ví dụ mẫu để bắt chước: `order/web/OrderController.java`, `order/service/PlaceOrderService.java`.

## Quy ước (được kiểm bởi ArchitectureTest, Spotless)
- Controller gọi service; không gọi repository.
- Thời gian lấy từ `Clock` được inject.
- Tiền là `long` đơn vị VND, không dùng `double`.

## Không làm
- Không sửa file trong `db/migration` đã có trên `main`; thêm file mới.
- Không thêm `@Disabled`; test đỏ thì sửa hoặc hỏi.
```

- Mỗi dòng cụ thể và kiểm được. "Viết code sạch" không giúp gì; "controller không gọi repository" thì có.
- Ghi thời gian chạy của từng lệnh để agent chọn lệnh nhanh khi lặp.
- Repo nhiều module: AGENTS.md riêng trong từng module; theo agents.md, file gần thư mục đang sửa nhất được ưu tiên, yêu cầu trực tiếp trong chat ghi đè tất cả.
- Claude Code: đọc AGENTS.md khi không có CLAUDE.md ở thư mục làm việc hay thư mục cha (từ v2.1.277); repo đã có CLAUDE.md thì thêm dòng `@AGENTS.md` để import. Tài liệu khuyên mỗi file dưới 200 dòng: file dài tốn ngữ cảnh và bị tuân theo kém hơn.
::::

::::deep[Phản hồi nhanh: test module dưới 60 giây]
| Việc | Tác dụng |
| --- | --- |
| Lệnh chạy một module (`-pl order -am`), ghi trong AGENTS.md | không build cả monorepo |
| Unit test không Spring context cho logic; slice test cho web, JPA | giây thay vì phút (xem [Slice test và Testcontainers](/posts/test-spring-boot-slice-va-testcontainers)) |
| Một Spring context dùng chung cho integration test (cùng cấu hình, không `@MockBean` lung tung) | context cache trúng, khởi động một lần |
| Testcontainers khởi động một lần mỗi JVM, profile `-Pit` riêng | lệnh mặc định không cần Docker |
| `Clock` inject, không `Thread.sleep` | test tất định, không flaky |
| Thông báo assert có ngữ cảnh (`as("order %s", id)`) | agent đọc lỗi là biết sửa gì |

Test flaky đặc biệt tai hại với agent: nó không phân biệt được "mình làm hỏng" với "test chập chờn", và hay "sửa" bằng retry hoặc `@Disabled`. Theo dõi tỉ lệ flaky trong CI ([CI/CD cho backend](/posts/ci-cd-pipeline-cho-backend)) và sửa như bug.
::::

::::deep[Ranh giới module và code dễ đọc cho agent]
- **Package theo feature** ([DDD và cấu trúc package](/posts/ddd-va-cau-truc-package)): agent sửa tính năng hoàn tiền chỉ cần đọc `com.shop.refund`, không lướt qua mười package `service` khổng lồ.
- **Tên nói lên ý định** và hàm ngắn ([Code dễ đọc cho người và AI](/posts/clean-code-dat-ten-ham-va-luong-dieu-khien)): agent tìm code bằng tên; `process()` hay `handle2()` buộc nó đọc hết.
- **Một cách làm cho một việc**: ba thư viện HTTP client trong cùng repo thì agent chọn ngẫu nhiên một.
- **Kiểu thay cho chú thích**: `Money`, `OrderId` thay cho `long`, `String`; compiler bắt lỗi mà agent không phải nhớ.
- Đo: tỉ lệ PR của agent được merge không sửa, số vòng CI mỗi PR, thời gian vòng test. Duyệt PR theo [Duyệt code AI viết](/posts/duyet-code-ai-viet).
::::

## 5. Làm việc với AI

**Ý chính:** agent có thể viết nháp AGENTS.md và các rule ArchUnit từ codebase; bạn quyết định quy tắc nào là luật, quy tắc nào chỉ là gợi ý, và cắt file cho ngắn.

**Giao cho AI:** quét repo để liệt kê lệnh build/test và thời gian chạy, nháp AGENTS.md, đổi các nhận xét review hay lặp lại thành rule ArchUnit, tìm test flaky từ lịch sử CI.

**Tự kiểm trong code AI viết:**

- [ ] Mọi lệnh trong AGENTS.md chạy được thật trên máy sạch, thời gian ghi đúng.
- [ ] Không có câu chung chung ("viết code sạch", "tuân theo best practice").
- [ ] Mỗi quy tắc "luôn" hay "không bao giờ" có check tự động tương ứng, hoặc ghi rõ vì sao chưa.
- [ ] Rule ArchUnit có `because(...)` nói cách sửa.
- [ ] Rule mới chạy xanh trên code hiện tại, hoặc có danh sách ngoại lệ được duyệt (`FreezingArchRule`).
- [ ] Không có secret, URL nội bộ nhạy cảm trong file ngữ cảnh.
- [ ] File dưới khoảng 200 dòng.

**Prompt mẫu:**

```text
Đọc repo này và 30 PR gần nhất có nhận xét review.
1. Liệt kê lệnh build/test cho từng module, đo thời gian chạy.
2. Gom nhận xét review lặp lại ≥ 3 lần thành nhóm quy tắc.
3. Với mỗi quy tắc: đề xuất ArchUnit/Checkstyle rule hay chỉ ghi vào AGENTS.md, kèm lý do.
4. Nháp AGENTS.md dưới 80 dòng, chỉ câu cụ thể và kiểm được.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: chọn dòng nào giữ trong AGENTS.md, chọn chỗ đặt một quy tắc, đọc sự cố agent tắt test.

### Bài 1: Chọn trong đề xuất của AI

AI nháp AGENTS.md có năm dòng. Với mỗi dòng: giữ, chuyển thành check tự động, hay xoá? Vì sao?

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
- **3, giữ một dòng ngắn và thêm rule ArchUnit**: quy tắc "không bao giờ" phải được máy kiểm; dòng trong AGENTS.md chỉ giải thích lý do.
- **4, xoá ngay và xoay mật khẩu**: secret trong repo, mọi agent và mọi người đọc được. Ghi "lấy kết nối staging từ vault" nếu cần.
- **5, giữ**: chỉ đường tới ngữ cảnh chi tiết mà không nhét cả vào file chính.
::::

### Bài 2: Chọn chỗ đặt một quy tắc

Quy tắc: "không sửa file Flyway migration đã có trên `main`". AI đề xuất (A) ghi một dòng vào AGENTS.md. Hoặc (B) bước CI so các file `db/migration` đã có trên `main` và fail nếu nội dung đổi, cộng hook của agent chặn sửa file trong thư mục đó. Chọn và nêu điều kiện đổi ý.

::::deep[Lời giải Bài 2]
Chọn **B**, và vẫn giữ một dòng trong AGENTS.md để agent biết phải làm gì thay thế (thêm file migration mới). Sửa migration đã chạy làm Flyway báo checksum lệch ở môi trường đã áp dụng, hoặc tệ hơn, môi trường mới và cũ có schema khác nhau. Hậu quả nghiêm trọng thì cần chặn cứng; file ngữ cảnh chỉ là lời nhắc.

Đổi ý khi dự án còn ở giai đoạn đầu, chưa có môi trường nào ngoài máy dev, team chấp nhận gộp lại migration. Khi đó một dòng AGENTS.md là đủ cho tới bản phát hành đầu.
::::

### Bài 3: Đọc sự cố

Trong hai tuần, 30% PR của agent đỏ CI ở `OrderExpiryTest`; chạy lại thì xanh. Ba PR gần nhất agent thêm `@RetryingTest(3)` hoặc `@Disabled` cho test này với mô tả "test flaky, không liên quan thay đổi". Test dùng `LocalDateTime.now()` và `Thread.sleep(1000)`. Chẩn đoán, việc trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
Test phụ thuộc đồng hồ thật và thời gian ngủ; trên máy CI bận, một giây chưa đủ hoặc ranh giới phút làm kết quả đổi. Agent không phân biệt được flaky với lỗi thật, nên chọn cách rẻ nhất để xanh: tắt test.

15 phút: từ chối các PR thêm `@Disabled`/retry; đánh dấu test là flaky đã biết trong một issue. Sửa gốc: inject `Clock`, test dùng `Clock.fixed(...)` và tiến thời gian bằng tay, bỏ `Thread.sleep`. Thêm rule ArchUnit `noSystemClock` như mục 4, và check CI fail khi PR thêm `@Disabled` mà không có link issue. Ghi vào AGENTS.md: "test đỏ không liên quan thì báo lại, không tắt".
::::

## Ghi nhớ

- [ ] Giải thích được vì sao chất lượng của agent phụ thuộc vòng phản hồi.
- [ ] Viết được AGENTS.md ngắn, cụ thể, có lệnh và thời gian chạy.
- [ ] Đặt mỗi quy tắc đúng mức: ngữ cảnh, check tự động, chặn cứng, người review.
- [ ] Viết rule ArchUnit có `because` cho quy ước kiến trúc.
- [ ] Đưa test module xuống dưới 60 giây và hết flaky.
- [ ] Duyệt AGENTS.md và rule do AI nháp theo checklist mục 5.

## Tham khảo

- [AGENTS.md](https://agents.md/) (định dạng, file gần nhất được ưu tiên, công cụ hỗ trợ; do Agentic AI Foundation thuộc Linux Foundation quản lý)
- [Claude Code: How Claude remembers your project](https://code.claude.com/docs/en/memory) (AGENTS.md, CLAUDE.md là ngữ cảnh, khuyên dưới 200 dòng, hook để chặn)
- [ArchUnit User Guide](https://www.archunit.org/userguide/html/000_Index.html)

Bài liên quan: [Code dễ đọc cho người và AI](/posts/clean-code-dat-ten-ham-va-luong-dieu-khien), [CI/CD cho backend Spring Boot](/posts/ci-cd-pipeline-cho-backend), [DDD và cấu trúc package](/posts/ddd-va-cau-truc-package).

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
