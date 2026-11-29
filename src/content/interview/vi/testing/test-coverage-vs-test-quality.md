---
title: "Team có coverage 85% nhưng bug vẫn lọt, bạn đánh giá chất lượng bộ test thế nào?"
level: senior
access: pro
order: 240
subtopic: integration-tests
tags: [coverage, mutation-testing, test-quality]
posts: [unit-test-junit-5-va-mockito]
related: [test-pyramid-what-to-unit-test, mock-stub-spy-mockito]
---

## Trả lời ngắn

**Coverage** chỉ cho biết dòng code **được chạy qua**, không cho biết hành vi **được kiểm tra**. Bắt đầu từ **chính các bug đã lọt**: chúng nằm ở logic (thiếu case trong unit test) hay ở dây nối (thiếu integration test với DB/HTTP thật)? Sau đó đo bằng **mutation testing** (PIT) trên các package quan trọng và đọc những mutant sống sót để biết assert nào còn thiếu.

## 1. Phân tích bug lọt thế nào?

Lập bảng 10–20 bug gần nhất: tầng gây lỗi, loại lỗi, test nào lẽ ra phải bắt. Thường thấy:

- **Lỗi tích hợp**: query sai trên PostgreSQL thật, serialization JSON, cấu hình security, timeout, trong khi unit test mock hết.
- **Lỗi biên**: null, danh sách rỗng, timezone, làm tròn tiền, concurrency.
- **Hiểu sai yêu cầu**: test xác nhận đúng cái code làm, không phải cái nghiệp vụ cần.

## 2. Dấu hiệu test kém trong code?

- Không có assert, hoặc chỉ `assertNotNull`.
- **Test "gương"**: stub trả X rồi kiểm kết quả là X.
- Chỉ happy path; `@Disabled` lâu ngày; test flaky bị retry cho qua.
- Toàn `verify` theo cài đặt: refactor nhỏ là vỡ hàng loạt.

## 3. Mutation testing hoạt động thế nào?

PIT **sửa code** rồi chạy test; mutant **sống** nghĩa là không test nào phát hiện.

```java
if (total > 1_000_000) discount = 0.05;   // PIT đổi thành >=, hoặc bỏ dòng gán
// mutant sống → chưa có test cho đúng mốc 1.000.000
```

Tốn thời gian, nên chạy trên vài package lõi (pricing, payment) hoặc chỉ trên code thay đổi trong PR.

## 4. Đổi mục tiêu thành gì?

- Mỗi bug fix có **test tái hiện trước**.
- Logic nghiệp vụ quan trọng có **mutation score** ổn định.
- **Integration test cho từng adapter** ra ngoài (DB, HTTP, message broker).
- Theo dõi **tỉ lệ bug lọt** và **tỉ lệ test flaky**.

## Tóm tắt

- Coverage đo dòng được chạy, không đo assert.
- Học từ bug đã lọt: logic hay tích hợp.
- Mutation testing tìm assert còn thiếu.
- Mục tiêu: test tái hiện bug, mutation score, integration test cho adapter.

## Câu hỏi nối tiếp

- **Branch coverage có tốt hơn?** Hữu ích hơn line coverage, nhưng vẫn không đo chất lượng assert.
- **Có nên đặt coverage gate cứng?** Thường khiến team viết test cho đủ số; chỉ dùng làm cảnh báo khi giảm đột ngột.
- **Chạy PIT có chậm không?** Có; giới hạn theo package hoặc chỉ code thay đổi (`scmMutationCoverage`).
- **Bẫy:** "Coverage cao nghĩa là an toàn." Một test gọi method mà không assert vẫn đưa coverage method đó lên 100%.
