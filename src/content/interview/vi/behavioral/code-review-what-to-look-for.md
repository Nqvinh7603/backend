---
title: "Khi review một PR backend, bạn nhìn vào những gì ngoài việc code chạy đúng?"
level: mid
access: pro
order: 320
subtopic: code-review
tags: [code-review, quality]
posts: [code-review-hieu-qua, code-review-bat-dong-va-review-mau]
related: [code-review-purpose-pr-preparation, giving-critical-feedback-engineer, handling-technical-disagreement]
quiz:
  question: "Review một PR backend lớn, bạn bắt đầu đọc từ đâu?"
  options:
    - "Ý định và thiết kế trước, chi tiết sau"
    - "Tên biến và format từng dòng trước"
    - "Chạy happy path; chạy đúng là approve"
    - "Số dòng test, càng nhiều càng tốt"
  answer: 0
  why: "Đọc thiết kế trước để không viết 20 comment về tên biến cho một PR sai hướng. Happy path chạy đúng không bắt được concurrency, lỗi ngoài hay tương thích ngược."
---

## Trả lời ngắn

Mình tìm thứ **test happy path không bắt được**: concurrency, lỗi khi dependency chậm hoặc chết, bảo mật, hiệu năng với dữ liệu thật, **tương thích ngược** và **debug được lúc 3 giờ sáng**. Đọc **thiết kế trước, chi tiết sau**; format để CI lo.

```mermaid
flowchart TD
  I["Đọc mô tả, test: ý định"] --> D{"Hướng thiết kế đúng?"}
  D -->|"Không"| T["Bàn lại hướng trước"]
  D -->|"Có"| R["Soi rủi ro test bỏ sót"]
  R --> C["Comment: vấn đề, tác động, đề xuất"]
```

**3 ý phải nói:**

1. Tìm cái **happy path bỏ sót**: concurrency, lỗi ngoài, bảo mật, hiệu năng, **tương thích ngược**, vận hành.
2. Đọc **ý định và thiết kế trước, chi tiết sau**, để không viết 20 comment về tên biến cho một PR sai hướng.
3. Comment gồm **vấn đề, tác động, đề xuất**; format để **CI** lo; bug ngoài phạm vi thì **tạo ticket**.

## 1. Đọc theo thứ tự nào?

1. Mô tả PR và test: hiểu **ý định** trước.
2. Thiết kế: hướng đi có đúng không?
3. Implementation và chi tiết.

## 2. Tự hỏi những câu gì?

| Khía cạnh | Câu hỏi |
|---|---|
| Đúng đắn | Null, rỗng, trùng, múi giờ, số âm? |
| Concurrency | Hai request cùng lúc thì sao? Có check-then-act không? |
| Lỗi ngoài | Timeout bao nhiêu? Retry có idempotent không? |
| Bảo mật | Kiểm quyền, validate input, log có lộ PII không? |
| Hiệu năng | N+1 query, thiếu index, load cả bảng vào RAM? |
| Tương thích | Migration chạy được khi bản cũ còn chạy không? |
| Vận hành | Lỗi lúc 3 giờ sáng, log có đủ để debug không? |

## 3. Comment tốt trông thế nào?

Nêu **vấn đề, tác động, đề xuất**, không chỉ "chỗ này sai":

- So ngày check-in với `LocalDate.now()`: "Dùng múi giờ server và khó test. Đề xuất inject `Clock`, dùng múi giờ khách sạn."
- Gom anagram bằng tổng mã ký tự: "`"ad"` và `"bc"` cùng tổng nên bị gom sai. Dùng chuỗi đã sort hoặc mảng đếm 26 ký tự, thêm test."
- Endpoint chờ Kafka tới 5 phút: "Giữ thread và connection 5 phút, vượt timeout gateway. Đề xuất `202 Accepted` kèm id để poll hoặc webhook."

## 4. Thấy bug ngoài phạm vi PR thì sao?

- Không bắt tác giả sửa trong PR này.
- **Nghiêm trọng** (bảo mật, mất dữ liệu): báo người phụ trách ngay, ticket ưu tiên cao.
- Không nghiêm trọng: tạo ticket, để comment FYI.

## Câu hỏi nối tiếp

- **Bắt đầu review từ đâu?** Từ mô tả và test để hiểu ý định, rồi mới đọc implementation.
- **Comment cấp senior khác gì?** Có tác động và đề xuất cụ thể, phân biệt chặn merge với NIT.
- **Bẫy:** "Reviewer giỏi để nhiều comment." Comment quan trọng bị chìm giữa nhiều nit.

::::deep[Vì sao ba ví dụ trên là bug thật]
- `LocalDate.now()` lấy múi giờ mặc định của JVM; server đặt UTC còn khách sạn ở UTC+7 thì "hôm nay" lệch nhau tới 7 tiếng. Inject `Clock` còn giúp test cố định thời gian.
- Tổng mã ký tự là hàm băm có rất nhiều va chạm; key phải xác định duy nhất tập ký tự, như chuỗi đã sort hoặc mảng đếm.
- Một request đồng bộ chờ 5 phút chiếm thread, connection và thường bị gateway hay load balancer cắt trước; mô hình async job (202 + poll/webhook) mới hợp.
::::
