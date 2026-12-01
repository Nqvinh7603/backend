---
title: "Test do AI viết đều xanh: làm sao biết các test đó có giá trị?"
level: mid
access: free
order: 710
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
---

## Trả lời ngắn

Dùng **mutation testing**: công cụ (Java là **PIT**) **sửa nhỏ code** rồi chạy lại test; test vẫn xanh nghĩa là **hành vi đó chưa được kiểm**. **Tỉ lệ mutant bị giết** trung thực hơn độ phủ dòng.

```mermaid
flowchart TD
  A["Code + test AI viết"] --> B["PIT sửa nhỏ code<br/>đổi > thành >="]
  B --> C["Chạy lại test"]
  C -->|"đỏ"| D["Mutant bị giết"]
  C -->|"vẫn xanh"| E["Mutant sống:<br/>hành vi chưa kiểm"]
```

**3 ý phải nói:**

1. **Mutant sống** = test không kiểm hành vi đó, dù dòng code vẫn được chạy qua.
2. **Độ phủ dòng không đo chất lượng assert**: test AI viết hay **assert lại đúng thứ mock trả về**.
3. Viết test **theo đặc tả trước** khi để AI cài đặt; test cùng agent viết sau code có thể khẳng định chính lỗi của nó.

## 1. Dấu hiệu test yếu?

- **Assert giá trị lấy từ chính mock**.
- Chỉ `verify` method được gọi, **không kiểm kết quả**.
- **Không có ca biên**: 0, âm, rỗng, trùng.
- **Không có ca lỗi**.

Độ phủ dòng **100%** vẫn có thể không có assert nào bắt lỗi.

## 2. Cấu hình PIT thế nào?

Thêm plugin `pitest-maven` (kèm `pitest-junit5-plugin`), trỏ `targetClasses` vào gói cần kiểm và đặt `mutationThreshold` (ví dụ 70) để build đỏ khi điểm thấp. Chạy cho **gói quan trọng** hoặc **phần code đổi**, không cho toàn repo mỗi PR. Cách PIT hoạt động và cách đọc mutation score ở câu [Coverage 85% mà bug vẫn lọt](/interview/testing/test-coverage-vs-test-quality/).

## 3. Ngăn test "suy ra từ code" thế nào?

- Viết test **theo đặc tả** (Given/When/Then) **trước** khi để AI cài đặt.
- Test do **cùng agent** viết sau khi code có thể **kiểm lại chính lỗi của nó**: code sai, test khẳng định cái sai đó là đúng.

## Câu hỏi nối tiếp

- **Ngưỡng bao nhiêu là đủ?** Đặt theo gói: logic tiền, quyền cao hơn; mục tiêu là không để mutant quan trọng sống, không phải một con số chung.
- **Bẫy:** "Độ phủ 100% nghĩa là test tốt." Có thể không assert gì hữu ích.

::::deep[Một ví dụ mutant sống sót]
```java
boolean refundable(Order o) { return o.ageDays() <= 14; }
// test AI viết: assertTrue(refundable(orderAged(3)));
```
PIT đổi `<=` thành `<`: test vẫn xanh vì 3 < 14. Mutant sống chỉ ra **ca biên 14 ngày chưa được kiểm**. Thêm `assertTrue(refundable(orderAged(14)))` và `assertFalse(refundable(orderAged(15)))` là giết được. Đây đúng là loại lỗi lệch một đơn vị mà test "happy path" bỏ sót.
::::
