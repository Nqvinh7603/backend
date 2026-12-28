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

Chạy mutation testing, với Java là PIT. Nó sửa nhỏ code (tạo một mutant) rồi chạy lại test; vẫn xanh thì hành vi đó chưa ai kiểm.

```mermaid
flowchart TD
  A["Code + test AI viết"] --> B["PIT sửa nhỏ code<br/>đổi > thành >="]
  B --> C["Chạy lại test"]
  C -->|"đỏ"| D["Mutant bị giết"]
  C -->|"vẫn xanh"| E["Mutant sống:<br/>hành vi chưa kiểm"]
```

**3 ý phải nói:**

1. Mutant sống: hành vi đó chưa được kiểm.
2. Độ phủ dòng không đo chất lượng assert.
3. Viết test theo đặc tả trước khi AI cài đặt.

## 1. Mutant sống vì thiếu test giá trị biên

Đặc tả nói đơn trên 500.000 đồng thì miễn phí ship, code viết `total > 500_000`. AI viết hai test, một đơn 100.000 và một đơn 600.000. Dòng đó được phủ, cả hai đều xanh.

PIT đổi `>` thành `>=` rồi chạy lại, vẫn xanh. Hai bản chỉ khác nhau ở đơn đúng 500.000, và chưa test nào thử số này. Thêm test cho nó, đòi vẫn thu phí ship, là mutant chết.

Đọc test của AI còn hay gặp hai kiểu vô dụng: assert lại đúng giá trị mock vừa trả về, và chỉ kiểm rằng không có exception.

## 2. Cấu hình PIT và `mutationThreshold` trong Maven

```xml
<plugin>
  <groupId>org.pitest</groupId><artifactId>pitest-maven</artifactId>
  <configuration><targetClasses>com.shop.billing.*</targetClasses><mutationThreshold>70</mutationThreshold></configuration>
</plugin>
```

`mutationThreshold` 70 nghĩa là dưới 70% mutant bị giết thì build đỏ. Test viết bằng JUnit 5 trở lên cần khai thêm dependency `pitest-junit5-plugin` cho plugin này, thiếu nó PIT không chạy được các test đó.

## 3. Viết test từ đặc tả trước code

Agent viết code xong rồi tự viết test thì nó nhìn code để suy ra kết quả mong đợi. Code sai ở biên, test cũng đòi đúng cái sai ấy. Viết các ca Given/When/Then từ đặc tả trước, duyệt xong mới cho AI cài đặt.

## Câu hỏi nối tiếp

- **Chạy PIT cho cả dự án được không?** Được nhưng chậm. Nên bắt đầu ở module tính tiền, hoặc chỉ chạy trên code vừa đổi.
- **Có mutant nào bỏ qua được không?** Mutant tương đương, tức bản sửa không làm đổi hành vi, thì không test nào giết nổi.
- **Bẫy:** Khoe 95% coverage để chứng minh test tốt. Xoá hết assert đi, con số đó vẫn gần như y nguyên.
