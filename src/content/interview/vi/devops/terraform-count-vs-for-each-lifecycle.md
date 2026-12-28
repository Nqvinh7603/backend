---
status: hidden
title: "`count` khác `for_each` thế nào trong Terraform? `prevent_destroy` và `create_before_destroy` bảo vệ được gì, không bảo vệ được gì?"
level: mid
access: pro
order: 1560
subtopic: iac
tags: [terraform, iac]
posts: [terraform-thuc-chien-state-module-moi-truong]
related: [terraform-remote-state-locking-s3, terraform-drift-import-moved-blocks]
quiz:
  question: "`count = length(var.users)` với users = [\"an\", \"binh\", \"chi\"]. Xoá \"an\" khỏi list thì plan ra sao?"
  options:
    - "Chỉ xoá user an, hai user còn lại giữ nguyên"
    - "Index dịch: binh và chi bị sửa hoặc thay, user cuối bị xoá"
    - "Terraform báo lỗi vì count không được giảm"
    - "Không đổi gì cho tới khi chạy `terraform refresh`"
  answer: 1
  why: "`count` gắn resource theo số thứ tự. Xoá phần tử đầu làm mọi phần tử sau dịch lên một ô, nên Terraform thấy [0] và [1] đổi nội dung và [2] biến mất. `for_each` gắn theo key nên chỉ xoá đúng user an."
  wrong:
    - "Đó là kết quả của `for_each`. Với `count`, resource gắn theo index nên xoá phần tử đầu làm cả list dịch."
    - "`count` giảm được bình thường. Terraform chỉ lên plan xoá resource ở index thừa."
    - "`plan` so config với state ngay lúc chạy. `refresh` chỉ đồng bộ state với hạ tầng thật, không liên quan tới list đổi."
---

## Trả lời ngắn

`count` nhận diện resource theo số thứ tự, `for_each` theo key. Xoá một phần tử giữa danh sách thì `count` dịch số các phần tử sau, `for_each` chỉ xoá đúng key đó.

| | `count` | `for_each` |
|---|---|---|
| Địa chỉ | `aws_iam_user.u[0]` | `aws_iam_user.u["an"]` |
| Xoá phần tử giữa | dịch index, sửa nhầm | chỉ xoá key đó |
| Hợp khi | bật/tắt: `count = var.on ? 1 : 0` | danh sách có tên |

**3 ý phải nói:**

1. Danh sách có tên: `for_each`.
2. Bật/tắt một resource: `count`.
3. Xoá block là mất luôn `prevent_destroy`.

## 1. `count` dịch index khi xoá phần tử

Danh sách `["an", "binh", "chi"]` tạo bằng `count` nằm trong state là `u[0]`, `u[1]`, `u[2]`. Bỏ "an" đi thì `u[0]` nay phải là "binh", `u[1]` phải là "chi", còn `u[2]` bị xoá. User thì còn đổi tên được. Với S3 bucket, đổi tên nghĩa là xoá bucket cũ rồi tạo bucket mới.

Dùng `for_each` thì địa chỉ đi theo tên, hai người kia không bị đụng tới:

```hcl
resource "aws_iam_user" "u" {
  for_each = toset(["an", "binh", "chi"])
  name     = each.key        # xoá "an" chỉ xoá u["an"]
}
```

## 2. Ba tuỳ chọn trong `lifecycle`

DB và bucket chứa state nên có `prevent_destroy = true`: plan nào định xoá chúng sẽ báo lỗi.

`create_before_destroy` tạo bản mới xong mới xoá bản cũ. Hai bản cùng tồn tại một lúc nên tên phải khác nhau, thường dùng `name_prefix`.

`ignore_changes = [desired_count]` dành cho field do autoscaling chỉnh, để Terraform đừng kéo về số trong code.

## 3. `prevent_destroy` mất tác dụng khi xoá block

`prevent_destroy` nằm trong chính block resource. Xoá block là nó cũng mất theo, Terraform lên plan xoá như thường. Với RDS, bật thêm `deletion_protection = true` để AWS từ chối lệnh xoá, giữ backup, và đọc kỹ các dòng `destroy` khi review plan.

## Câu hỏi nối tiếp

- **Đã lỡ dùng `count`, muốn đổi sang `for_each`?** Viết `moved` block cho từng địa chỉ, plan sẽ không còn destroy.
- **Key của `for_each` lấy từ ID resource sắp tạo được không?** Không, key phải biết được lúc plan.
- **Bẫy:** Chỉ dựa vào `prevent_destroy` thì một PR dọn code xoá nhầm block cũng đủ làm mất DB.
