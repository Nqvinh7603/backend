---
title: "Duyệt code AI viết: checklist theo rủi ro và kiểm tra tự động"
description: "PR 1.400 dòng do agent viết, 212 test xanh, duyệt trong 9 phút, tuần sau 37 đơn hoàn tiền sai. Duyệt code AI thì nên để máy đọc phần nào, mình đọc phần nào, và làm sao biết bộ test có bắt được lỗi không."
date: 2026-11-27
area: devops-tooling
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [code-review, ai-generated-code, archunit, mutation-testing, static-analysis, pull-request]
coverIcon: "lucide:scan-eye"
---

> Cụm bài **Backend thời AI**: [1. Gọi LLM từ backend](/posts/goi-llm-tu-backend) · [2. Chi phí và độ trễ LLM API](/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection và bảo mật ứng dụng LLM](/posts/prompt-injection-va-bao-mat-ung-dung-llm) · **4. Duyệt code AI viết** · [5. RAG với pgvector](/posts/rag-postgresql-pgvector) · [6. Tìm kiếm lai](/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability cho LLM call](/posts/observability-cho-llm-call) · [8. Đánh giá output LLM](/posts/danh-gia-output-llm) · [9. Gọi tool và agent](/posts/goi-tool-va-agent-trong-backend) · [10. Codebase thân thiện với AI agent](/posts/codebase-than-thien-voi-ai-agent)

:::summary
Code AI viết hiếm khi sai cú pháp, nó sai ở những thứ không hiện trong diff: transaction bị mất, quyền không được kiểm, migration làm chết bản đang chạy. Cho máy chặn những lỗi lặp đi lặp lại, để dành sức đọc từng dòng ở chỗ dính tới tiền, quyền và dữ liệu. PR nói "không đổi hành vi" thì phải có test chứng minh, viết từ trước khi sửa.
:::

::::sheet
### Vì sao khó duyệt code AI viết
- Code và mô tả PR trông hợp lý
- Test AI viết dễ hiểu sai giống code
- Diff không cho thấy quyền chưa kiểm hay transaction bị mất

### Phần kiểm tra tự động trong CI
- Compile, test, linter, ArchUnit
- Mutation test bằng PIT trên package vừa sửa
- Quét thư viện, secret và lint migration

### Phần code phải đọc từng dòng
- Tiền, quyền truy cập, dữ liệu cá nhân
- Migration, code chạy song song, API công khai
- Cách xử lý lỗi và rollback

### Điểm phỏng vấn
- Duyệt PR AI 1.400 dòng thế nào? → Chạy kiểm tra tự động, chia PR, đọc kỹ phần rủi ro cao.
- Test xanh có đủ không? → Chưa, mutation test cho biết test có bắt được lỗi.
::::

Agent mở một PR 1.400 dòng, tiêu đề "refactor service hoàn tiền, không đổi hành vi". 212 test xanh, người duyệt bấm approve sau 9 phút. Tuần sau kế toán gửi một danh sách 37 đơn: tiền đã hoàn, trạng thái vẫn là "đã thanh toán".

Lần lại thì thấy `@Transactional` đã bị chuyển từ method ngoài vào một method gọi nội bộ, nơi nó không có tác dụng. Muốn bắt được lỗi như vậy, phải giảm số dòng mà người duyệt cần đọc kỹ.

## Kiểm tra quy ước code tự động bằng ArchUnit

**Quy ước riêng của team là thứ AI hay vi phạm nhất. Viết nó thành test bằng ArchUnit để build đỏ ngay khi có vi phạm.**

```java
@AnalyzeClasses(packages = "com.shop")
class ArchitectureTest {
    @ArchTest
    static final ArchRule web_does_not_use_repositories =
        noClasses().that().resideInAPackage("..web..")
            .should().dependOnClassesThat().resideInAPackage("..repository..");

    @ArchTest // chặn dạng self-invocation hay gặp nhất
    static final ArchRule transactional_only_on_public_service_methods =
        methods().that().areAnnotatedWith(Transactional.class)
            .should().bePublic()
            .andShould().beDeclaredInClassesThat().resideInAPackage("..service..");
}
// mvn verify -> vi phạm làm build đỏ, kèm tên class và method
```

| Lỗi AI hay lặp lại | Cái gì bắt được |
| --- | --- |
| Gọi method không tồn tại | Compiler |
| Thêm thư viện tên gần giống thư viện thật | Bước quét phụ thuộc |
| `@Transactional` trên method không public | Quy tắc thứ hai ở trên |
| Method public gọi nhau trong cùng class | Không công cụ nào ở đây, người duyệt phải tự kiểm tra |

Agent còn đọc được lỗi build và tự sửa trước khi bạn phải mở PR ra.

## Đánh giá test AI viết bằng mutation test và test đặc tả

**AI viết test từ chính đoạn code nó vừa viết, nên code hiểu sai thì test cũng hiểu sai. Test xanh chưa chứng minh được gì.**

- Mutation test cố ý làm sai code, như đổi `>` thành `>=` hay bỏ một lời gọi, rồi chạy lại test. Test vẫn xanh thì chỗ đó chưa được kiểm. Java có PIT, chỉ nên chạy trên những gói vừa sửa vì chạy cả dự án thì lâu.
- Test đặc tả (characterization test) ghi lại hành vi hiện tại. Với PR "không đổi hành vi", yêu cầu một PR chỉ gồm test này và merge trước. Test đó vẫn xanh sau refactor thì lời mô tả mới có căn cứ.

## Phân loại rủi ro để chọn phần code phải đọc từng dòng

**Đọc từng dòng ở phần dính tới tiền, quyền và dữ liệu, kể cả code quanh diff, vì diff không cho thấy dòng code bị thiếu.**

```mermaid
flowchart LR
  P["PR do AI viết"] --> G["Cổng máy: compile, test, ArchUnit, quét"]
  G --> R["Phân loại rủi ro"]
  R -- "thấp" --> L["Duyệt lướt"]
  R -- "cao: tiền, quyền, migration" --> H["Người đọc từng dòng"]
```

| PR sửa vào | Cách duyệt |
| --- | --- |
| Tiền, quyền truy cập, dữ liệu cá nhân, migration, code chạy song song, API đã công khai | Đọc hết, đọc chậm |
| Tài liệu, đổi tên bằng IDE | Lướt qua |
| Đổi tên trộn với đổi logic | Trả lại, nhờ agent tách đôi, chỉ mất vài phút |

Có thể nhờ một AI khác đọc lượt đầu. Hỏi "code này ổn không" thì thường được khen, nên mình hỏi thế này:

```text
Đây là diff của PR "refactor, không đổi hành vi".
1. Liệt kê mọi thay đổi có thể đổi hành vi: transaction, thứ tự validate, xử lý lỗi, mặc định, truy vấn.
2. Với mỗi mục, viết một test sẽ đỏ nếu hành vi đã đổi.
Không sửa code. Không kết luận "an toàn" nếu chưa có test cho mục 2.
```

Danh sách AI đưa ra cho biết nên đọc kỹ chỗ nào. Người bấm approve và chịu trách nhiệm vẫn là bạn.

## Bài tập

### Bài 1: Tìm lỗi `@Transactional` sau khi AI tách method

Bản cũ có `@Transactional` trên `public void refund(long orderId)`. AI tách ra như dưới, mô tả "chỉ tách cho dễ đọc". Tìm lỗi, nghĩ ra test chứng minh, rồi sửa.

```java
public void refund(long orderId) {
    Order order = orders.findById(orderId).orElseThrow();
    validate(order);
    applyRefund(order);
}

@Transactional
void applyRefund(Order order) {
    payments.reverse(order.paymentId());
    order.markRefunded();
    orders.save(order);
}
```

::::deep[Lời giải Bài 1]
`refund` gọi `applyRefund` ngay trên chính object, không đi qua proxy của Spring, nên `@Transactional` không có tác dụng. Tiền đã hoàn ở `reverse`, tới `save` mà lỗi thì đơn vẫn ghi "đã thanh toán".

Test: gọi `refund` trong một test tích hợp và kiểm `TransactionSynchronizationManager.isActualTransactionActive()` bên trong `applyRefund`. Hoặc cho `orders.save` ném lỗi, rồi kiểm mọi thay đổi trước đó trong database đã được rollback.

Sửa: đưa `@Transactional` về lại `refund`. Quy tắc ArchUnit ở trên cũng báo đỏ ngay, vì `applyRefund` không public.

Còn một chuyện bản cũ đã có sẵn: gọi cổng thanh toán trong lúc transaction đang mở là giữ kết nối database để chờ mạng, và rollback không lấy lại được tiền đã hoàn. Hoàn tiền cần thêm idempotency key để gọi lại mà không hoàn hai lần.
::::

### Bài 2: Xử lý lỗi `RENAME COLUMN` khi deploy cuốn chiếu

Deploy cuốn chiếu vừa bắt đầu. Bốn phút đầu, 50% request lỗi 500 với `column "phone" does not exist`, chỉ trên các pod bản cũ. Trong PR có dòng `ALTER TABLE customer RENAME COLUMN phone TO phone_number;`. Giải thích, nói việc cần làm ngay và cách làm đúng từ đầu.

::::deep[Lời giải Bài 2]
Pod mới đầu tiên khởi động là chạy migration, cột đổi tên ngay lập tức. Các pod cũ vẫn đang phục vụ khách và vẫn tìm cột `phone`.

Rollback app lúc này không hết lỗi, vì cột đã đổi tên rồi. Cho deploy chạy nốt là nhanh nhất. Nếu buộc phải quay về bản cũ thì chạy thêm một migration trả lại cột `phone`.

Cách làm đúng là chia ra nhiều lần deploy, gọi là expand and contract: thêm cột mới, ghi vào cả hai, chép dữ liệu cũ, chuyển chỗ đọc, cuối cùng mới xoá cột cũ. Thêm một bước lint chặn `RENAME COLUMN` và `DROP COLUMN` khi chưa có người duyệt riêng.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| risk-based review | /rɪsk beɪst rɪˈvjuː/ | duyệt theo mức rủi ro | "We do risk-based review: money and migrations get line-by-line reads." |
| characterization test | /ˌkærəktəraɪˈzeɪʃən tɛst/ | test ghi lại hành vi hiện tại | "Before the agent refactors, we merge characterization tests." |
| mutation testing | /mjuːˈteɪʃən ˈtɛstɪŋ/ | sửa nhỏ code để xem test có bắt không | "Mutation testing showed half the AI-written tests caught nothing." |
| self-invocation | /sɛlf ˌɪnvəˈkeɪʃən/ | gọi method của chính object, bỏ qua proxy | "The `@Transactional` was lost through self-invocation." |
| expand and contract | /ɪkˈspænd ənd kənˈtrækt/ | đổi schema qua nhiều bước tương thích | "Renaming a column takes expand and contract across three deploys." |
| hallucinated dependency | /həˈluːsɪneɪtɪd dɪˈpɛndənsi/ | thư viện bịa hoặc tên gần giống | "Dependency review caught a hallucinated package name." |
| quality gate | /ˈkwɒləti ɡeɪt/ | cổng chất lượng tự động | "The PR can't merge until every quality gate is green." |
