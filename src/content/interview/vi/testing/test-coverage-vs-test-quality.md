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

**Coverage** chỉ biết dòng nào **được chạy**, không biết kết quả **có được kiểm**. Xem lại **các bug đã lọt**, rồi dùng **mutation testing** (PIT) tìm chỗ thiếu assert.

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

## 1. Phân tích bug lọt thế nào?

Giống bác sĩ xem lại ca bệnh bị bỏ sót: ca nào lọt, vì sao khám không ra.

- **Lỗi dây nối**: query sai trên PostgreSQL thật, JSON, security, trong khi unit test mock hết.
- **Lỗi biên**: null, danh sách rỗng, làm tròn tiền, múi giờ.
- **Hiểu sai yêu cầu**: test kiểm đúng điều code làm, không phải điều nghiệp vụ cần.

## 2. Mutation testing hoạt động ra sao?

PIT **cố ý sửa code** rồi chạy test. Không test nào fail thì mutant "sống": thiếu assert.

```java
if (total > 1_000_000) discount = 0.05;  // PIT đổi > thành >=
// mutant sống → chưa có test cho đúng mốc 1.000.000
```

Chậm, nên chạy cho package lõi (giá, thanh toán) hoặc chỉ code đổi trong PR.

## 3. Đổi mục tiêu thành gì?

- Mỗi bug fix có **test tái hiện bug** viết trước.
- Logic quan trọng giữ **mutation score** ổn định.
- Mỗi chỗ gọi ra ngoài (DB, HTTP, broker) có **integration test**.

## Câu hỏi nối tiếp

- **Branch coverage tốt hơn không?** Hữu ích hơn line coverage, nhưng vẫn không đo assert.
- **Có nên đặt ngưỡng coverage cứng?** Team sẽ viết test cho đủ số; chỉ nên cảnh báo khi coverage tụt mạnh.
- **Bẫy:** "Coverage cao là an toàn." Một test gọi method mà không assert vẫn đưa coverage lên 100%.
