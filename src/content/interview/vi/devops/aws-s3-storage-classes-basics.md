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
  why: "Lifecycle rule tự chuyển object sang tầng lưu trữ rẻ như Glacier khi ít đọc. Standard đắt hơn nhiều cho dữ liệu hiếm khi dùng, S3 không phải ổ đĩa, RDS không phải nơi lưu file log lớn."
  wrong:
    - "Chạy được, nhưng trả mức giá lưu trữ cao nhất suốt 7 năm cho dữ liệu gần như không ai đọc."
    - "S3 là object storage chứ không phải ổ đĩa; nén tay hằng tháng dễ quên mà dữ liệu vẫn nằm ở Standard."
    - "RDS tính tiền theo instance chạy liên tục và ổ đĩa, đắt hơn nhiều cho log lớn hiếm khi truy vấn."
---

## Trả lời ngắn

S3 lưu file trên AWS, trả tiền theo dung lượng dùng. Mỗi file là một object nằm trong bucket, lấy ra bằng key.

```mermaid
flowchart LR
  A["App"] -->|"PutObject / GetObject"| B["Bucket"]
  B --> K["key: invoices/2026/a.pdf"]
```

**3 ý phải nói:**

1. Lưu file, ảnh, backup; không phải ổ đĩa hay database.
2. Chọn storage class theo tần suất đọc.
3. Ghi xong đọc thấy ngay: strongly consistent từ 2020.

## 1. Lưu file bằng PutObject và object key

App xuất hoá đơn rồi gọi `PutObject` với key `invoices/2026/a.pdf`. Key chỉ là một chuỗi. "Thư mục" `2026` trên console được vẽ ra từ phần đầu của key, gọi là prefix.

Lệnh ghi báo thành công thì `GetObject` ngay sau đó thấy bản mới, kể cả khi vừa ghi đè. Muốn đổi một byte cũng phải ghi lại cả object, nên bật versioning nếu cần lấy lại bản cũ. File lớn thì upload multipart: tối đa 10.000 part, mỗi part 5 GiB, tức 48,8 TiB một object.

## 2. Chuyển storage class bằng lifecycle rule

| Class | Dùng khi |
|---|---|
| Standard | đọc thường xuyên |
| Standard-IA | ít đọc, cần lấy ngay, tính phí khi lấy ra |
| Glacier | lưu trữ lâu: Instant Retrieval lấy ngay, Flexible Retrieval vài phút đến vài giờ, Deep Archive 12 đến 48 giờ |
| Intelligent-Tiering | không biết tần suất, S3 tự chuyển tầng |

Lifecycle rule tự chuyển class hoặc xoá object sau N ngày. Mỗi object chuyển đi đều mất phí, và class rẻ tính tiền tối thiểu 30 ngày (IA), 90 hoặc 180 ngày (Glacier). Hàng triệu file nhỏ có thể tốn hơn để yên ở Standard, nên lifecycle mặc định bỏ qua object dưới 128 KB.

## Câu hỏi nối tiếp

- **Bucket có tên trùng không?** Trong namespace chung thì không, kể cả khác account. Namespace riêng theo account và Region thì tên có thêm hậu tố.
- **Dữ liệu bền cỡ nào?** Lưu nhiều bản qua nhiều AZ, thiết kế cho độ bền 11 số chín.
- **Bẫy:** Ghi nối từng dòng log vào một object thì mỗi dòng là một lần ghi lại cả file. Gom log thành từng file rồi đẩy lên.
