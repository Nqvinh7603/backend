---
status: hidden
title: "Drift trong Terraform là gì, phát hiện thế nào? Đưa resource có sẵn vào bằng `import` block, và đổi tên hay dời vào module bằng `moved` mà không xoá ra sao?"
level: senior
access: pro
order: 1590
subtopic: iac
tags: [terraform, iac, drift, refactoring]
posts: [terraform-thuc-chien-state-module-moi-truong]
related: [terraform-count-vs-for-each-lifecycle, terraform-modules-design-versioning]
quiz:
  question: "Bạn dời `aws_db_instance.main` vào `module.db`. Plan báo destroy rồi create DB. Sửa thế nào?"
  options:
    - "Chạy `terraform apply -refresh-only` trước"
    - "Thêm `prevent_destroy` cho DB rồi apply"
    - "Thêm block `moved` từ `aws_db_instance.main` sang `module.db.aws_db_instance.this`"
    - "Xoá DB khỏi state bằng `state rm` rồi apply"
  answer: 2
  why: "Terraform hiểu địa chỉ mới là resource khác nên định xoá DB cũ. `moved` báo đây là cùng một resource đổi địa chỉ, plan chỉ còn dòng move. `prevent_destroy` chỉ làm plan lỗi; `state rm` làm module tạo DB mới."
  wrong:
    - "`-refresh-only` chỉ cập nhật state theo hạ tầng thật; địa chỉ cũ và mới vẫn bị coi là hai resource khác nhau."
    - "`prevent_destroy` chỉ làm plan báo lỗi và dừng; Terraform vẫn coi đây là xoá rồi tạo."
    - "Gỡ khỏi state thì DB cũ không bị xoá, nhưng module vẫn tạo thêm một DB mới, trống."
---

## Trả lời ngắn

Drift là khi hạ tầng thật lệch với state, thường do ai đó sửa tay trên console. Chạy plan theo lịch để bắt.

| Tình huống | Block | Từ bản |
|---|---|---|
| Resource tạo tay, muốn Terraform quản | `import` | 1.5 |
| Đổi tên, dời vào module, `count` sang `for_each` | `moved` | 1.1 |
| Thôi quản lý nhưng giữ resource | `removed` + `destroy = false` | 1.7 |

**3 ý phải nói:**

1. Plan theo lịch để bắt drift.
2. Refactor dùng `moved`, không destroy.
3. Block thay lệnh `terraform state` tay.

## 1. Phát hiện drift bằng `plan` chạy theo lịch

Buổi chiều có người mở thêm một port trên console để thử rồi quên đóng. Đêm đó job chạy `terraform plan -detailed-exitcode`, trả về 2, nghĩa là plan có thay đổi, và nhắn vào chat. Muốn xem riêng phần AWS đã đổi so với state thì chạy `terraform plan -refresh-only`.

Port đó cần thật thì viết nó vào code. Mở nhầm thì `apply` để đưa về như cũ.

## 2. Dùng block `import` và `moved`

Bucket `acme-logs` được tạo tay từ trước, còn DB đang ở root, cần chuyển vào `module.db`:

```hcl
import {
  to = aws_s3_bucket.logs
  id = "acme-logs"            # terraform plan -generate-config-out=gen.tf viết sẵn code
}
moved {
  from = aws_db_instance.main
  to   = module.db.aws_db_instance.this   # plan: "has moved", không destroy
}
```

Thiếu `moved`, Terraform coi địa chỉ mới là một DB khác, nên định xoá DB cũ và tạo một DB trống.

Lệnh `terraform import` và `terraform state mv` cũng làm được, nhưng chúng sửa state ngay lúc gõ, không ai kịp review, và mỗi môi trường phải gõ lại. Nên chọn block, vì nó nằm trong PR và hiện ra ở plan trước khi chạy.

## Câu hỏi nối tiếp

- **Xoá `moved` block lúc nào?** Khi mọi state đã apply qua; module dùng chung thì giữ lâu hơn.
- **Chặn sửa tay từ gốc?** Bỏ quyền ghi của người trên console, chỉ role CI được đổi.
- **Dời resource sang state khác?** `moved` chỉ chạy trong một state. Dùng `removed` với `destroy = false` ở state cũ và `import` ở state mới.
- **Bẫy:** Thấy drift là chép luôn vào code cho plan sạch thì có khi bạn vừa hợp thức hoá một port mở nhầm. Đọc plan trước đã.
