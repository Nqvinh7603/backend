---
status: hidden
title: "S3 là gì? Chọn storage class thế nào, S3 có strongly consistent không?"
level: junior
access: pro
order: 1260
subtopic: aws
tags: [aws, s3, storage]
related: [docker-volumes-bind-mounts]
quiz:
  question: "Log cũ ít khi đọc nhưng phải giữ 7 năm cho kiểm toán, truy xuất vài giờ là chấp nhận được. Nên làm gì?"
  options:
    - "Lifecycle rule chuyển object sang Glacier sau vài tháng"
    - "Để nguyên ở S3 Standard cho nhanh"
    - "Mount bucket như ổ đĩa và nén tay hằng tháng"
    - "Chuyển sang RDS để truy vấn bằng SQL"
  answer: 0
  why: "Lifecycle rule tự chuyển object sang tầng lưu trữ rẻ như Glacier khi ít đọc. Standard đắt hơn nhiều cho dữ liệu nằm im, S3 không phải ổ đĩa, RDS không phải nơi lưu file log lớn."
  wrong:
    - "Chạy được, nhưng trả mức giá lưu trữ cao nhất suốt 7 năm cho dữ liệu gần như không ai đọc."
    - "S3 là object storage chứ không phải ổ đĩa; nén tay hằng tháng dễ quên mà dữ liệu vẫn nằm ở Standard."
    - "RDS tính tiền theo instance chạy liên tục và ổ đĩa, đắt hơn nhiều cho log lớn hiếm khi truy vấn."
---

## Trả lời ngắn

S3 là kho lưu file trên AWS, trả tiền theo dung lượng dùng. Mỗi file là một **object** nằm trong **bucket**, truy cập bằng key.

```mermaid
flowchart LR
  A["App"] -->|"PutObject / GetObject"| B["Bucket"]
  B --> K["key: invoices/2026/a.pdf"]
```

**3 ý phải nói:**

1. Lưu file, ảnh, backup; không phải ổ đĩa hay database.
2. Chọn storage class theo tần suất đọc.
3. Ghi xong đọc thấy ngay: strongly consistent từ 2020.

## 1. Storage class

| Class | Dùng khi |
|---|---|
| Standard | đọc thường xuyên |
| Standard-IA | ít đọc, cần lấy ngay, tính phí khi lấy ra |
| Glacier | lưu trữ lâu: Instant Retrieval lấy ngay, Flexible Retrieval vài phút đến vài giờ, Deep Archive 12 đến 48 giờ |
| Intelligent-Tiering | không biết tần suất, S3 tự chuyển tầng |

Lifecycle rule tự chuyển class hoặc xoá object sau N ngày. IA và Glacier có thời gian lưu tối thiểu (30, 90, 180 ngày) và phí cho mỗi lần chuyển: hàng triệu file nhỏ chuyển sang đó có thể đắt hơn để yên ở Standard.

## 2. Những điều cần nhớ

- Key chỉ là chuỗi; "thư mục" thực ra là prefix trong key.
- Object tối đa 48,8 TiB (10.000 part, mỗi part 5 GiB). File lớn nên upload multipart.
- Object bất biến: sửa một byte là ghi đè cả object. Bật versioning để khôi phục.

## Câu hỏi nối tiếp

- **Bucket có tên trùng không?** Trong namespace chung thì không: tên là duy nhất giữa mọi account. Còn namespace riêng theo account và Region thì tên có thêm hậu tố account và Region, người khác không lấy được.
- **Dữ liệu bền cỡ nào?** Lưu nhiều bản qua nhiều AZ, thiết kế cho độ bền 11 số chín.
- **Bẫy:** coi S3 như ổ đĩa, ghi nối vào file log liên tục. Mỗi lần ghi là một object mới.
