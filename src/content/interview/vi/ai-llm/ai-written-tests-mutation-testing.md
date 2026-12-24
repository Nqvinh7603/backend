---
title: "Test do AI viết đều xanh: làm sao biết các test đó có giá trị?"
level: mid
access: pro
order: 720
subtopic: ai-written-code
tags: [testing, mutation-testing, ai-generated-code]
posts: [duyet-code-ai-viet, unit-test-junit-5-va-mockito]
related: [reviewing-ai-generated-pr, test-coverage-vs-test-quality]
quiz:
  question: "Test AI viết cho 95% line coverage. PIT đổi `>` thành `>=` trong code mà mọi test vẫn xanh. Điều đó nói gì?"
  options:
    - "Chưa test nào kiểm hành vi ở điều kiện đó, dù dòng có chạy qua"
    - "Code đúng ở cả hai phiên bản, vì test vẫn xanh sau khi bị đổi"
    - "PIT bị lỗi, vì coverage 95% thì mutant chắc chắn phải bị giết"
    - "Chỉ cần tăng line coverage lên 100% là mutant sẽ chết"
  answer: 0
  why: "Mutant sống nghĩa là không assert nào phân biệt được hai phiên bản; dòng được chạy qua không có nghĩa là được kiểm. Coverage không đo chất lượng assert, nên tăng coverage không tự giết mutant."
  wrong:
    - "`>` và `>=` cho kết quả khác nhau ở đúng giá trị biên. Test vẫn xanh chỉ vì không test nào thử giá trị đó."
    - "Coverage chỉ cho biết dòng được chạy; muốn giết mutant phải có assert phân biệt được hai phiên bản."
    - "Dòng đó đã được chạy rồi mà mutant vẫn sống. Thứ thiếu là một assert ở giá trị biên, không phải thêm coverage."
---

## Trả lời ngắn

Dùng **mutation testing** (Java: **PIT**): **sửa nhỏ code** rồi chạy lại test; vẫn xanh nghĩa là **hành vi đó chưa được kiểm**.

```mermaid
flowchart TD
  A["Code + test AI viết"] --> B["PIT sửa nhỏ code<br/>đổi > thành >="]
  B --> C["Chạy lại test"]
  C -->|"đỏ"| D["Mutant bị giết"]
  C -->|"vẫn xanh"| E["Mutant sống:<br/>hành vi chưa kiểm"]
```

**3 ý phải nói:**

1. Mutant sống: test không kiểm hành vi đó.
2. Độ phủ dòng không đo chất lượng assert.
3. Viết test theo đặc tả trước khi để AI cài đặt.

## 1. Dấu hiệu test yếu?

Giống kiểm tra két sắt bằng cách đi ngang qua nó: "đã ghé" (coverage) không có nghĩa là đã thử mở. PIT đổi `>` thành `>=` mà mọi test vẫn xanh nghĩa là không assert nào phân biệt được hai trường hợp.

- Test assert lại đúng thứ mock vừa trả về.
- Test chỉ kiểm "không ném exception".

## 2. Cấu hình PIT thế nào?

```xml
<plugin>
  <groupId>org.pitest</groupId><artifactId>pitest-maven</artifactId>
  <configuration><targetClasses>com.shop.billing.*</targetClasses><mutationThreshold>70</mutationThreshold></configuration>
</plugin>
```

## 3. Ngăn test "suy ra từ code" thế nào?

Viết test từ đặc tả (Given/When/Then) trước, rồi mới để AI cài đặt. Test cùng agent viết sau code dễ khẳng định luôn cả lỗi của code.

## Câu hỏi nối tiếp

- **Chạy PIT trên cả dự án được không?** Chậm; chạy trên module quan trọng hoặc chỉ code thay đổi.
- **Mutant nào bỏ qua được?** Mutant tương đương, không đổi hành vi thật.
- **Bẫy:** "95% coverage là test tốt." Dòng được chạy qua không có nghĩa là được kiểm.
