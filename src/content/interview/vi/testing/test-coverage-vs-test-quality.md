---
title: "Team có coverage 85% nhưng bug vẫn lọt, bạn đánh giá chất lượng bộ test thế nào?"
level: senior
access: pro
order: 60
tags: [coverage, mutation-testing, test-quality]
posts: [unit-test-junit-5-va-mockito]
related: [test-pyramid-what-to-unit-test, mock-stub-spy-mockito]
---

## Trả lời ngắn

Coverage chỉ cho biết dòng code **được chạy qua**, không cho biết hành vi **được kiểm tra**. Tôi bắt đầu từ chính các bug đã lọt: chúng nằm ở logic (thiếu case trong unit test) hay ở dây nối (thiếu integration test với DB/HTTP thật)? Sau đó đo bằng mutation testing (PIT) trên các package quan trọng và đọc những mutant sống sót để biết assert nào còn thiếu.

## Giải thích sâu

### Phân tích bug lọt

Lập bảng 10–20 bug gần nhất: tầng gây lỗi, loại lỗi, test nào lẽ ra phải bắt. Thường thấy:

- Lỗi tích hợp: query sai trên PostgreSQL thật, serialization JSON, cấu hình security, timeout — trong khi unit test mock hết các thứ này.
- Lỗi biên: null, danh sách rỗng, timezone, làm tròn tiền, concurrency.
- Lỗi do hiểu sai yêu cầu: test xác nhận đúng cái code làm, không phải cái nghiệp vụ cần.

### Dấu hiệu test kém trong code

- Test không có assert, hoặc chỉ `assertNotNull`.
- Test "gương": stub trả X rồi kiểm kết quả là X.
- Chỉ happy path; `@Disabled` lâu ngày; test flaky bị retry cho qua.
- Toàn `verify` theo cài đặt, refactor nhỏ là vỡ hàng loạt.

### Mutation testing

PIT sửa code (đổi `>` thành `>=`, bỏ lời gọi, trả `null`) rồi chạy test; mutant **sống** nghĩa là không test nào phát hiện thay đổi. Chạy trên vài package lõi (pricing, payment) vì tốn thời gian, hoặc chỉ trên code thay đổi trong PR.

### Thay đổi mục tiêu

Từ "% coverage" sang: mỗi bug fix có test tái hiện trước; logic nghiệp vụ quan trọng có mutation score ổn định; có integration test cho từng adapter ra ngoài; theo dõi tỉ lệ bug lọt và tỉ lệ test flaky.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc branch coverage hữu ích hơn line coverage, nhưng vẫn không đo được chất lượng assert.
- Đặt coverage gate cứng thường khiến team viết test cho đủ số; chỉ dùng như cảnh báo khi giảm đột ngột.
- **Hiểu lầm thường gặp:** coverage cao nghĩa là an toàn. Một test gọi method mà không assert vẫn tăng coverage lên 100% cho method đó.
