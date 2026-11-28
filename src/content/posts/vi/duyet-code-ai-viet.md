---
title: "Duyệt code AI viết: checklist theo rủi ro và kiểm tra tự động"
description: "PR do AI viết dài, tự tin và trông hợp lý. Cách để máy bắt phần máy bắt được (compile, test, ArchUnit, mutation test, quét phụ thuộc) và để người tập trung vào bất biến, quyền, migration và hành vi khi lỗi; kèm checklist theo mức rủi ro."
date: 2026-11-27
area: devops-tooling
level: senior
kind: concept
series: backend-advanced
tags: [code-review, ai-generated-code, archunit, mutation-testing, static-analysis, pull-request]
coverIcon: "lucide:scan-eye"
---

> Cụm bài **Backend thời AI**: [1. Gọi LLM từ backend](/posts/goi-llm-tu-backend) · [2. Chi phí và độ trễ LLM API](/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection và bảo mật ứng dụng LLM](/posts/prompt-injection-va-bao-mat-ung-dung-llm) · **4. Duyệt code AI viết** · [5. RAG với pgvector](/posts/rag-postgresql-pgvector) · [6. Tìm kiếm lai](/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability cho LLM call](/posts/observability-cho-llm-call) · [8. Đánh giá output LLM](/posts/danh-gia-output-llm) · [9. Gọi tool và agent](/posts/goi-tool-va-agent-trong-backend) · [10. Codebase thân thiện với AI agent](/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  P["PR do AI viết"] --> G["Cổng máy: compile, test, ArchUnit, quét"]
  G --> R["Phân loại rủi ro"]
  R -- "thấp" --> L["Duyệt lướt"]
  R -- "cao: tiền, quyền, migration" --> H["Người đọc từng dòng"]
```

- AI làm rẻ việc viết code, không làm rẻ việc kiểm; người duyệt vẫn chịu trách nhiệm cho thứ được merge.
- Để máy bắt phần máy bắt được: compile, test, quy tắc kiến trúc, mutation test, quét phụ thuộc và secret.
- Duyệt theo rủi ro, không theo số dòng: tiền, quyền, dữ liệu, migration, concurrency được đọc từng dòng.
- Test do AI viết hay kiểm lại đúng điều AI tin; **mutation test** cho biết test có bắt được lỗi không.
- PR quá lớn thì yêu cầu chia: đổi tên máy móc, test đặc tả hành vi cũ, thay đổi logic.

**Đọc tiếp nếu:** team bạn đã dùng agent mở PR, hoặc bạn thấy mình duyệt PR 1.000 dòng trong 10 phút.
:::

::::sheet
### Vì sao khó
- Code AI trông hợp lý, mô tả PR tự tin
- Test do chính AI viết hay kiểm lại cách cài đặt
- Lỗi nằm ở chỗ không có trong diff: bất biến, quyền, migration

### Máy làm
- Compile, test, linter, ArchUnit
- Mutation test (PIT) trên phần code đổi
- Quét phụ thuộc, secret, lint migration

### Người làm
- Bất biến nghiệp vụ và ranh giới quyền
- Migration, rollback, chạy nhiều instance
- Hành vi khi lỗi và việc không đảo ngược

### Điểm phỏng vấn
- Duyệt PR AI 1.400 dòng thế nào? → Cổng máy trước, chia PR, đọc kỹ vùng rủi ro cao.
- Test xanh có đủ không? → Không; mutation test đo test có bắt lỗi không.
::::

## 1. Vấn đề

Agent mở PR 1.400 dòng "refactor service hoàn tiền, không đổi hành vi", 212 test xanh, được approve sau 9 phút. Tuần sau, **37 đơn** bị hoàn tiền nhưng vẫn "đã thanh toán": khi tách hàm, `@Transactional` bị chuyển sang một method gọi nội bộ.

## 2. Ý chính

Code AI viết sai theo kiểu **trông đúng**: cú pháp chuẩn, tên đẹp, test xanh. Lỗi nằm ở bất biến, quyền và hành vi khi lỗi, những thứ diff không cho thấy. Vì vậy chia việc: máy chịu phần lặp lại, người chịu phần không đảo ngược được.

| Lỗi AI hay mắc | Ví dụ | Ai bắt |
| --- | --- | --- |
| Bịa API hoặc thư viện | method không có; package tên gần giống package thật | compile; duyệt phụ thuộc |
| Test kiểm lại cách cài đặt | mock trả gì thì assert đúng cái đó | mutation test |
| Đổi hành vi trong "refactor" | mất transaction, đổi thứ tự validate | test đặc tả có trước; người |
| Thiếu kiểm quyền | lấy đơn theo id không kiểm chủ | chủ yếu người |
| Lệch kiến trúc | controller gọi thẳng repository | ArchUnit |
| Migration nguy hiểm | đổi tên cột một bước khi deploy cuốn chiếu | lint migration; người |

### 2.1 Đọc kỹ chỗ nào?

**Vùng rủi ro cao:** tiền, quyền và xác thực, dữ liệu cá nhân, migration, concurrency, API công khai.

| Cách duyệt | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Duyệt lướt, dựa vào cổng máy | test, tài liệu, refactor cục bộ có test đặc tả | PR chạm vùng rủi ro cao |
| Đọc từng dòng | file trong vùng rủi ro cao | cả 1.400 dòng: mệt và bỏ sót |
| Yêu cầu chia PR | trộn đổi tên máy móc với đổi logic | đổi tên sinh bằng IDE |
| AI duyệt lượt đầu | tóm tắt diff, tìm lỗi phổ biến | thay chữ ký người cho vùng rủi ro cao |

**Test đặc tả** (characterization test) ghi lại hành vi hiện tại, được merge riêng trước refactor. Nó là bằng chứng cho câu "không đổi hành vi".

## 3. Trong Java

Biến quy ước thành test chạy trong CI: agent đọc được lỗi và tự sửa, người không phải nhắc lại ở mọi PR.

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

Ngôn ngữ khác: dependency-cruiser cho TypeScript, import-linter cho Python, `go vet` và linter tuỳ chỉnh cho Go.

::::deep[Cổng máy trong CI và mutation test]
| Cổng | Bắt gì | Công cụ ví dụ |
| --- | --- | --- |
| Compile, test | method bịa, hành vi đã có test | `mvn verify` |
| Quy tắc kiến trúc | lệch tầng, `@Transactional` sai chỗ | ArchUnit |
| Phân tích tĩnh | nuốt lỗi, null | Error Prone, SpotBugs, Sonar |
| Mutation test trên diff | test không bắt được lỗi | PIT, giới hạn theo gói đổi |
| Quét phụ thuộc, secret | thư viện có lỗ hổng, key trong code | Dependabot, gitleaks |
| Lint migration | khoá bảng lâu, thay đổi không tương thích | squawk (PostgreSQL) |

**Mutation test** sửa nhỏ code (đổi `>` thành `>=`, bỏ một lời gọi) rồi chạy lại test. Test vẫn xanh nghĩa là test không kiểm điều đó. Với test do AI viết, tỉ lệ mutant sống sót trung thực hơn độ phủ dòng.
::::

## 4. Làm việc với AI

**Giao cho AI:** tóm tắt diff theo vùng rủi ro, liệt kê thay đổi có thể đổi hành vi, viết test đặc tả trước refactor.

**Tự kiểm trong code AI viết:**

- [ ] Cổng máy xanh: compile, test, ArchUnit, quét phụ thuộc và secret.
- [ ] PR "không đổi hành vi" có test đặc tả merge trước.
- [ ] Mọi chỗ truy cập dữ liệu kiểm quyền theo người gọi, không theo id client gửi.
- [ ] Transaction, lock, idempotency còn nguyên sau khi tách hoặc gộp hàm.
- [ ] Migration tương thích với bản đang chạy và có đường rollback.

```text
Đây là diff của PR "refactor, không đổi hành vi".
1. Liệt kê mọi thay đổi có thể đổi hành vi: transaction, thứ tự validate, xử lý lỗi, mặc định, truy vấn.
2. Với mỗi mục, viết một test sẽ đỏ nếu hành vi đã đổi.
Không sửa code. Không kết luận "an toàn" nếu chưa có test cho mục 2.
```

## 5. Bài tập

### Bài 1: Duyệt refactor "không đổi hành vi"

Bản cũ có `@Transactional` trên `public void refund(long orderId)`. AI tách hàm như dưới, mô tả "chỉ tách cho dễ đọc". Tìm lỗi, nêu test chứng minh, sửa.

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
- `refund` gọi `applyRefund` qua `this`, không qua proxy của Spring, nên `@Transactional` mất tác dụng (**self-invocation**). Lỗi ở `save` sau khi đã `reverse` để lại tiền đã hoàn mà đơn vẫn "đã thanh toán".
- Test: test tích hợp cho `orders.save` ném lỗi và assert thay đổi trước đó được rollback; hoặc assert `TransactionSynchronizationManager.isActualTransactionActive()` trong `applyRefund`.
- Sửa: đặt lại `@Transactional` trên `refund` public. Quy tắc ArchUnit ở mục 3 báo lỗi ngay.
- Thêm: gọi cổng thanh toán trong transaction DB giữ connection khi chờ mạng; hoàn tiền cần idempotency key để retry không hoàn hai lần.
::::

### Bài 2: Đọc sự cố sau deploy

Deploy cuốn chiếu bắt đầu. 4 phút đầu, 50% request lỗi 500 với `column "phone" does not exist`, chỉ trên pod bản cũ. Migration trong PR: `ALTER TABLE customer RENAME COLUMN phone TO phone_number;`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** migration không tương thích ngược. Nó chạy khi pod mới đầu tiên khởi động, còn pod cũ vẫn đọc cột `phone`.
- **15 phút:** rollback app không cứu được vì cột đã đổi tên. Đẩy cho deploy xong, hoặc thêm lại cột `phone` bằng migration bù nếu phải quay về bản cũ.
- **Sửa gốc:** **expand and contract** qua nhiều lần deploy: thêm cột mới, ghi cả hai, chuyển dữ liệu, đổi chỗ đọc, cuối cùng mới xoá cột cũ. Thêm lint migration chặn `RENAME COLUMN`, `DROP COLUMN` chưa có nhãn duyệt.
::::

## Tóm tắt

- AI làm rẻ việc viết, không làm rẻ việc kiểm.
- Máy bắt phần lặp lại; người đọc từng dòng ở tiền, quyền, migration, concurrency.
- Test đặc tả merge trước mọi refactor "không đổi hành vi".
- Mutation test cho biết test AI viết có bắt được lỗi không.
- Self-invocation làm mất `@Transactional`; migration phải tương thích với bản đang chạy.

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
