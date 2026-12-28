---
status: hidden
title: "Team có coverage 85% nhưng bug vẫn lọt, bạn đánh giá chất lượng bộ test thế nào?"
level: senior
access: pro
order: 170
subtopic: unit-tests
tags: [coverage, mutation-testing, test-quality]
posts: [unit-test-junit-5-va-mockito]
related: [test-pyramid-what-to-unit-test, mock-stub-spy-mockito]
quiz:
  question: "Test gọi `calculateDiscount(order)` đi qua mọi nhánh nhưng không có assert nào. Coverage và mutation testing báo gì?"
  options:
    - "Cả hai đều thấp vì test không có assert nào"
    - "Coverage thấp nhưng mutation score lại cao"
    - "Coverage cao, mutant sống sót nên mutation score thấp"
    - "Cả hai đều cao vì mọi dòng và nhánh đã được chạy"
  answer: 2
  why: "Coverage chỉ đếm dòng được chạy nên vẫn cao. Mutation testing sửa code rồi xem test có fail không; không có assert thì không mutant nào bị giết."
  wrong:
    - "Coverage không cần assert: dòng nào được chạy là được tính, nên coverage vẫn cao."
    - "Ngược lại: mọi nhánh đã chạy nên coverage cao, còn không có assert thì không mutant nào bị giết."
    - "Chạy qua dòng chưa phải là kiểm kết quả. Mutant đổi code mà không test nào đỏ, nên mutation score thấp."
---

## Trả lời ngắn

Coverage chỉ cho biết dòng nào đã chạy. Xem lại các bug đã lọt để biết thiếu loại test nào, rồi dùng mutation testing (PIT) tìm chỗ thiếu assert.

```mermaid
flowchart TD
  B["Bug đã lọt"] --> Q["Lỗi logic hay dây nối?"]
  Q -->|"logic"| U["Thêm case unit test"]
  Q -->|"dây nối"| I["Integration test<br/>DB, HTTP thật"]
  U --> P["Mutation testing PIT<br/>đọc mutant sống sót"]
```

**3 ý phải nói:**

1. Coverage đo dòng chạy, không đo assert.
2. Bug lọt: thiếu case hay thiếu integration test?
3. Mutation testing chỉ ra assert còn thiếu.

## 1. Phân loại các bug đã lọt ra production

Mở danh sách bug của vài tháng gần nhất và hỏi với từng bug: test nào đáng lẽ phải đỏ? Câu trả lời thường rơi vào ba nhóm:

- Lỗi kết nối giữa các phần: query sai trên PostgreSQL thật, JSON sai, security sai, trong khi unit test đã mock hết.
- Lỗi ở giá trị biên: null, danh sách rỗng, làm tròn tiền, múi giờ.
- Hiểu sai yêu cầu: test khẳng định đúng điều code đang làm, còn nghiệp vụ cần điều khác.

Bổ sung test cho nhóm nhiều bug nhất trước.

## 2. PIT sửa code để tìm assert còn thiếu

PIT sửa code mỗi lần một chỗ, gọi là mutant, rồi chạy test. Có test đỏ thì mutant bị giết. Tất cả vẫn xanh thì mutant sống sót, chỗ đó chưa được kiểm.

```java
if (total > 1_000_000) discount = 0.05;  // PIT đổi > thành >=
// mutant sống: chưa có test cho đúng mốc 1.000.000
```

PIT khá chậm, chỉ nên chạy cho package lõi như giá, thanh toán, hoặc phần code đổi trong PR.

## 3. Mục tiêu thay cho con số coverage 85%

Mỗi lần sửa bug phải có một test tái hiện bug, viết trước khi sửa. Logic quan trọng thì theo dõi mutation score, không để nó tụt. Mỗi chỗ gọi ra DB, HTTP hay broker cần ít nhất một integration test.

## Câu hỏi nối tiếp

- **Branch coverage tốt hơn không?** Hữu ích hơn line coverage vì thấy nhánh chưa chạy, nhưng vẫn không đo assert.
- **Có nên đặt ngưỡng coverage cứng?** Ngưỡng cứng khiến team viết test cho đủ số; nên cảnh báo khi coverage tụt mạnh.
- **Bẫy:** Đừng lấy coverage cao làm bằng chứng an toàn. Test gọi method mà không assert gì vẫn có thể đạt 100%.
