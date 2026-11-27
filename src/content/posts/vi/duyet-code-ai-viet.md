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
  R -- "cao: tiền, quyền, migration" --> H["Người duyệt từng dòng"]
```

- AI làm rẻ việc viết code, không làm rẻ việc kiểm; người duyệt vẫn chịu trách nhiệm cho thứ được merge.
- Để máy bắt phần máy bắt được: compile, test, quy tắc kiến trúc, mutation test, quét phụ thuộc và secret.
- Duyệt theo rủi ro, không theo số dòng: tiền, quyền, dữ liệu, migration, concurrency được đọc từng dòng.
- Test do AI viết hay kiểm lại đúng điều AI tin; mutation test cho biết test có bắt được lỗi không.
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

## 1. Vấn đề thật

Agent mở PR 1.400 dòng "refactor service hoàn tiền, không đổi hành vi", 212 test xanh. Người duyệt approve sau 9 phút. Tuần sau, 37 đơn bị hoàn tiền nhưng vẫn ở trạng thái "đã thanh toán": khi tách hàm, `@Transactional` bị chuyển sang một method gọi nội bộ.

## 2. Vì sao khó duyệt

**Ý chính:** code AI viết sai theo kiểu trông đúng: cú pháp chuẩn, tên đẹp, test xanh; lỗi nằm ở bất biến, quyền và hành vi khi lỗi, những thứ diff không cho thấy.

```mermaid
flowchart TB
  D["Diff 1.400 dòng"] --> M["Máy bắt được"]
  D --> N["Chỉ người bắt được"]
  M --> M1["Method không tồn tại, vi phạm kiến trúc, lỗ hổng phụ thuộc"]
  N --> N1["Bất biến bị phá, thiếu kiểm quyền, migration không tương thích"]
```

| Lỗi AI hay mắc | Ví dụ | Máy bắt được không |
| --- | --- | --- |
| Bịa API hoặc thư viện | gọi method không có; thêm package tên gần giống package thật | compile bắt method; package lạ cần duyệt phụ thuộc |
| Test kiểm lại cách cài đặt | mock trả gì thì assert đúng cái đó | mutation test bắt |
| Đổi hành vi trong "refactor" | mất transaction, đổi thứ tự validate | test đặc tả có trước; người |
| Thiếu kiểm quyền | lấy đơn theo id không kiểm chủ | một phần; chủ yếu người |
| Lệch kiến trúc | controller gọi thẳng repository | ArchUnit |
| Migration nguy hiểm | đổi tên cột trong một bước khi deploy cuốn chiếu | lint migration một phần; người |
| Nuốt lỗi | `catch (Exception e) {}` | linter |

Go, TypeScript hay Python cũng chia như vậy giữa phần máy kiểm và phần người kiểm.

## 3. Mô hình tư duy

**Ý chính:** phân loại PR theo rủi ro trước khi đọc; máy chịu phần lặp lại, người chịu phần không đảo ngược được.

Vùng rủi ro cao: tiền, quyền và xác thực, dữ liệu cá nhân, migration, concurrency, API công khai, cấu hình bảo mật. Người duyệt sở hữu bất biến nghiệp vụ, ranh giới quyền, đường rollback, hành vi khi chạy nhiều instance.

| Cách duyệt | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Duyệt lướt, dựa vào cổng máy | test, tài liệu, refactor cục bộ đã có test đặc tả | PR chạm vùng rủi ro cao |
| Đọc từng dòng | file trong vùng rủi ro cao | toàn bộ 1.400 dòng: mệt và bỏ sót |
| Yêu cầu chia PR | trộn đổi tên máy móc với đổi logic | thay đổi sinh tự động (đổi tên bằng IDE) |
| Mutation test theo diff | logic quan trọng có test do AI viết | toàn repo ở mỗi PR (chậm) |
| AI duyệt lượt đầu | tóm tắt diff, tìm lỗi phổ biến | thay chữ ký người cho vùng rủi ro cao |

PR nhỏ được duyệt kỹ hơn; con số và quy trình ở [Code review hiệu quả](/posts/code-review-hieu-qua).

## 4. Trong Java

**Ý chính:** biến quy ước thành test chạy trong CI, để agent đọc được lỗi và tự sửa, còn người không phải nhắc lại trong từng review.

```java
@AnalyzeClasses(packages = "com.shop")
class ArchitectureTest {

    @ArchTest
    static final ArchRule web_does_not_use_repositories =
            noClasses().that().resideInAPackage("..web..")
                    .should().dependOnClassesThat().resideInAPackage("..repository..");

    @ArchTest // tránh @Transactional trên method nội bộ, nơi proxy dễ bị bỏ qua
    static final ArchRule transactional_only_on_public_service_methods =
            methods().that().areAnnotatedWith(Transactional.class)
                    .should().bePublic()
                    .andShould().beDeclaredInClassesThat().resideInAPackage("..service..");

    @ArchTest
    static final ArchRule no_field_injection =
            noFields().should().beAnnotatedWith(Autowired.class);
}
```

Quy tắc thứ hai không chứng minh hết lỗi self-invocation, nhưng chặn được dạng hay gặp nhất. Ngôn ngữ khác: dependency-cruiser hoặc eslint-plugin-boundaries cho TypeScript, import-linter cho Python, `go vet` và linter tuỳ chỉnh cho Go. Kiểu kiến trúc mà quy tắc bảo vệ ở [Kiến trúc layered, hexagonal, clean](/posts/kien-truc-layered-hexagonal-clean).

::::deep[Cổng máy trong CI cho PR do AI viết]

| Cổng | Bắt gì | Công cụ ví dụ |
| --- | --- | --- |
| Compile, test | method bịa, hành vi đã có test | `mvn verify` |
| Quy tắc kiến trúc | lệch tầng, field injection, `@Transactional` sai chỗ | ArchUnit |
| Linter, phân tích tĩnh | nuốt lỗi, độ phức tạp, null | Sonar, Error Prone, SpotBugs |
| Mutation test trên diff | test không bắt được lỗi | PIT (`pitest-maven`), giới hạn theo gói đổi |
| Quét phụ thuộc | thư viện có lỗ hổng, package lạ | Dependabot, OWASP Dependency-Check, dependency review |
| Quét secret | key, mật khẩu trong code | gitleaks |
| Lint migration | khoá bảng lâu, thay đổi không tương thích | squawk (PostgreSQL) |

Mutation test sửa nhỏ code (đổi `>` thành `>=`, bỏ một lời gọi) rồi chạy lại test: test vẫn xanh nghĩa là test không kiểm điều đó. Với test do AI viết, tỉ lệ mutant sống sót là con số trung thực hơn độ phủ dòng.

```xml
<plugin>
  <groupId>org.pitest</groupId>
  <artifactId>pitest-maven</artifactId>
  <version>${pitest.version}</version>
  <dependencies>
    <dependency>
      <groupId>org.pitest</groupId>
      <artifactId>pitest-junit5-plugin</artifactId>
      <version>${pitest-junit5.version}</version>
    </dependency>
  </dependencies>
  <configuration>
    <targetClasses><param>com.shop.refund.*</param></targetClasses>
    <mutationThreshold>70</mutationThreshold>
  </configuration>
</plugin>
```

Chạy `mvn test-compile org.pitest:pitest-maven:mutationCoverage` cho gói quan trọng; lấy bản mới nhất của hai plugin trên Maven Central.
::::

::::deep[Mô tả PR cho thay đổi do AI viết]

Yêu cầu agent (hoặc người mở PR) điền mẫu này; thiếu mục nào là dấu hiệu PR chưa sẵn sàng.

```text
Nguồn: agent/công cụ nào, theo issue nào
Thay đổi hành vi: có / không. Nếu "không": test đặc tả nào chứng minh?
Vùng rủi ro chạm tới: tiền, quyền, dữ liệu cá nhân, migration, concurrency, API công khai
Migration: tương thích với bản đang chạy không? Rollback thế nào?
Đã kiểm thế nào: lệnh đã chạy, kết quả
Phần người cần đọc kỹ: file và dòng
```

- Trước một refactor lớn, viết **test đặc tả** (characterization test) ghi lại hành vi hiện tại, merge riêng, rồi mới để agent refactor. Test đó là bằng chứng "không đổi hành vi".
- Đổi tên hàng loạt bằng tính năng refactor của IDE, không bằng AI: IDE không bịa.
- Cách viết comment, xử lý bất đồng giữa người duyệt và người viết ở [Code review: bất đồng và review mẫu](/posts/code-review-bat-dong-va-review-mau).
::::

::::deep[Codebase dễ duyệt cho người và agent]

- Agent lặp lại quy ước nó thấy. Quy ước ghi trong file agent đọc (`AGENTS.md`, `CLAUDE.md`) và được kiểm bằng máy thì code AI viết đúng ngay từ đầu. Quy ước chỉ nằm trong đầu người duyệt thì lặp lại ở mọi PR. Xem [Code dễ đọc cho người và AI](/posts/clean-code-dat-ten-ham-va-luong-dieu-khien).
- Kiểu lỗi đồng thời AI hay viết và checklist riêng ở [Race condition, volatile, deadlock](/posts/race-condition-volatile-deadlock).
- Tích hợp LLM do AI viết có checklist riêng về retry và timeout ở [bài 1](/posts/goi-llm-tu-backend); tool cho LLM có checklist về quyền ở [bài 3](/posts/prompt-injection-va-bao-mat-ung-dung-llm).
::::

## 5. Làm việc với AI

**Ý chính:** dùng AI cho lượt duyệt đầu và cho test đặc tả; giữ cho người phần quyết định ở vùng rủi ro cao.

**Giao cho AI:** tóm tắt diff theo vùng rủi ro, liệt kê thay đổi hành vi, viết test đặc tả trước refactor.

**Tự kiểm trong code AI viết:**

- [ ] Cổng máy xanh: compile, test, ArchUnit, linter, quét phụ thuộc và secret.
- [ ] PR "không đổi hành vi" có test đặc tả viết và merge trước refactor.
- [ ] Mutation test trên code đổi không để mutant quan trọng sống sót.
- [ ] Mọi chỗ truy cập dữ liệu kiểm quyền theo người gọi, không theo id client gửi.
- [ ] Transaction, lock, idempotency còn nguyên sau khi tách hoặc gộp hàm.
- [ ] Migration tương thích với bản đang chạy và có đường rollback.
- [ ] Không có phụ thuộc mới chưa ai kiểm tên, nguồn và giấy phép.

**Prompt mẫu:**

```text
Đây là diff của một PR mô tả là "refactor, không đổi hành vi".
1. Liệt kê mọi thay đổi có thể đổi hành vi: transaction, thứ tự validate, xử lý lỗi, giá trị mặc định, truy vấn.
2. Với mỗi mục, viết một test sẽ đỏ nếu hành vi đã đổi.
3. Đánh dấu file nào chạm tiền, quyền, dữ liệu cá nhân, migration hoặc concurrency.
Không sửa code. Không kết luận "an toàn" nếu chưa có test cho mục 2.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: tìm thay đổi hành vi trong "refactor", chọn cách xử lý PR lớn, đọc sự cố do migration.

### Bài 1: Duyệt một refactor "không đổi hành vi"

Bản cũ có `@Transactional` trên `public void refund(long orderId)`. AI tách hàm như dưới, mô tả "chỉ tách hàm cho dễ đọc, không đổi hành vi". Tìm lỗi, nêu test chứng minh, rồi sửa.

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
- `refund` gọi `applyRefund` qua `this`, không qua proxy của Spring, nên `@Transactional` không có tác dụng (self-invocation). `refund` cũng không còn transaction. Lỗi ở `save` sau khi đã `reverse` để lại tiền đã hoàn mà đơn vẫn "đã thanh toán".
- Test: test tích hợp cho `orders.save` ném lỗi (ví dụ vi phạm constraint) và assert thay đổi trước đó được rollback; hoặc assert `TransactionSynchronizationManager.isActualTransactionActive()` trong `applyRefund`.
- Sửa: đặt lại `@Transactional` trên `refund` public. Quy tắc ArchUnit ở mục 4 báo lỗi ngay cho method không public.
- Ghi chú senior: gọi cổng thanh toán bên trong transaction database là một rủi ro riêng (giữ connection khi chờ mạng); hoàn tiền cần idempotency key để retry không hoàn hai lần ([Idempotency](/posts/idempotency-trong-he-thong-phan-tan)).
::::

### Bài 2: Chọn trong ba đề xuất xử lý PR 1.400 dòng

Ba cách: **(a)** approve vì 212 test xanh. **(b)** Nhờ một AI khác duyệt, nó nói ổn thì approve. **(c)** Yêu cầu chia thành ba PR (đổi tên bằng IDE, test đặc tả hành vi cũ, thay đổi logic) và đọc kỹ file chạm tiền. Chọn và loại có lý do.

::::deep[Lời giải Bài 2]
Chọn **(c)**. Loại (a): test xanh chỉ nói test hiện có không đỏ; test do cùng agent viết có thể kiểm lại chính lỗi đó. Loại (b): AI duyệt hữu ích cho lượt đầu nhưng hay trượt cùng loại lỗi với AI viết, và không chịu trách nhiệm cho tiền.

Với (c), PR đổi tên gần như không cần đọc, PR test đặc tả được merge trước làm chuẩn so sánh, còn PR logic đủ nhỏ để đọc từng dòng phần hoàn tiền.
::::

### Bài 3: Đọc một sự cố sau deploy

Sau khi merge PR do agent viết, deploy cuốn chiếu (rolling) bắt đầu. 4 phút đầu, 50% request lỗi 500 với log `column "phone" does not exist`, chỉ trên các pod bản cũ. Migration trong PR: `ALTER TABLE customer RENAME COLUMN phone TO phone_number;`. Chẩn đoán, việc làm trong 15 phút và sửa gốc.

::::deep[Lời giải Bài 3]
- Chẩn đoán: migration không tương thích ngược. Migration chạy khi pod mới đầu tiên khởi động, còn pod bản cũ vẫn đọc cột `phone`, nên lỗi kéo dài tới khi pod cũ bị thay hết.
- 15 phút: rollback ứng dụng không cứu được vì cột đã đổi tên. Cách nhanh: đẩy cho deploy xong (pod mới đọc đúng), hoặc thêm lại cột `phone` tạm thời bằng một migration bù nếu cần quay về bản cũ.
- Sửa gốc: mở rộng rồi thu hẹp (expand and contract) qua nhiều lần deploy: thêm cột mới, ghi cả hai, chuyển dữ liệu, đổi chỗ đọc, cuối cùng mới xoá cột cũ ([Chiến lược deploy](/posts/chien-luoc-deploy-rolling-blue-green-canary)). Thêm lint migration chặn `RENAME COLUMN` và `DROP COLUMN` không có nhãn duyệt.
::::

## Ghi nhớ

- [ ] Giải thích được vì sao code AI viết khó duyệt hơn code người viết cùng độ dài.
- [ ] Dựng được cổng máy trong CI: test, ArchUnit, mutation test, quét phụ thuộc, secret, migration.
- [ ] Phân loại PR theo rủi ro và biết phần nào phải đọc từng dòng.
- [ ] Đòi test đặc tả trước mọi refactor "không đổi hành vi".
- [ ] Nhận ra self-invocation làm mất `@Transactional` và migration không tương thích ngược.
- [ ] Dùng AI cho lượt duyệt đầu theo checklist ở mục 5, giữ quyết định cuối cho người.

Tham khảo (kiểm tháng 11/2026): [ArchUnit User Guide](https://www.archunit.org/userguide/html/000_Index.html), [PIT Maven quickstart](https://pitest.org/quickstart/maven/), [Spring transaction proxy và self-invocation](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html).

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
