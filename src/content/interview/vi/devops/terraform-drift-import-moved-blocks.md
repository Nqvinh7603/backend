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

**Drift** (lệch) là khi hạ tầng thật khác state, thường do sửa tay trên console. Bắt bằng **plan định kỳ**. Sửa state bằng block trong code: **`import`**, **`moved`**, **`removed`**.

| Tình huống | Block | Từ bản |
|---|---|---|
| Resource tạo tay, muốn Terraform quản | `import` | 1.5 |
| Đổi tên, dời vào module, `count` sang `for_each` | `moved` | 1.1 |
| Thôi quản lý nhưng giữ resource | `removed` + `destroy = false` | 1.7 |

**3 ý phải nói:**

1. Plan theo lịch để bắt drift.
2. Refactor dùng `moved`, không destroy.
3. Block thay lệnh `terraform state` tay.

## 1. Phát hiện drift thế nào?

Như kiểm kho: sổ ghi 10 thùng, kho còn 9. Job hằng đêm chạy `terraform plan -detailed-exitcode` (exit 2 nghĩa là có thay đổi) rồi báo vào chat. `plan -refresh-only` cho thấy AWS đã đổi gì so với state.

Gặp drift: sửa tay đúng thì đưa vào code; sai thì `apply` kéo về.

## 2. `import` và `moved` trông thế nào?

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

## 3. Vì sao block tốt hơn lệnh tay?

`terraform import` hay `terraform state mv` sửa state ngay, không ai review, môi trường khác phải gõ lại. Block nằm trong PR, chạy giống nhau ở dev và prod, plan cho thấy trước.

## Câu hỏi nối tiếp

- **Xoá `moved` block lúc nào?** Khi mọi state (và người dùng module) đã apply qua; module chia sẻ nên giữ lâu.
- **Chặn sửa tay từ gốc?** Bỏ quyền ghi console của người, chỉ role CI được đổi.
- **Dời resource sang state khác (tách project)?** `moved` chỉ chạy trong một state. Dùng `removed` với `destroy = false` ở state cũ và `import` ở state mới.
- **Bẫy:** sửa code cho khớp drift mà không đọc plan, giữ luôn một thay đổi sai.
