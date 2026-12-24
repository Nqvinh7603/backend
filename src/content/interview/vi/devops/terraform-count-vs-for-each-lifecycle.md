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

**`count`** đánh số resource 0, 1, 2; **`for_each`** gắn theo **key** (tên). Xoá phần tử giữa list thì `count` dịch số, thay nhầm resource; `for_each` chỉ xoá đúng key đó.

| | `count` | `for_each` |
|---|---|---|
| Địa chỉ | `aws_iam_user.u[0]` | `aws_iam_user.u["an"]` |
| Xoá phần tử giữa | dịch index, thay nhầm | chỉ xoá key đó |
| Hợp khi | bật/tắt: `count = var.on ? 1 : 0` | danh sách có tên |

**3 ý phải nói:**

1. Danh sách có tên: dùng `for_each`.
2. `count` chỉ để bật/tắt một resource.
3. `prevent_destroy` không cứu được khi xoá block.

## 1. Vì sao `count` nguy hiểm?

Như xếp hàng theo số thứ tự: người số 0 về, cả hàng dịch lên, ai cũng "đổi số". Với DB hay bucket, dịch index nghĩa là xoá rồi tạo lại.

```hcl
resource "aws_iam_user" "u" {
  for_each = toset(["an", "binh", "chi"])
  name     = each.key        # xoá "an" chỉ xoá u["an"]
}
```

## 2. `lifecycle` dùng khi nào?

- **`prevent_destroy = true`**: plan nào xoá resource này thì báo lỗi. Hợp với DB, bucket state.
- **`create_before_destroy`**: tạo bản mới trước, xoá bản cũ sau; tên phải khác nhau, dùng `name_prefix`.
- **`ignore_changes = [desired_count]`**: field do autoscaling đổi, Terraform đừng kéo về.

## 3. `prevent_destroy` không bảo vệ gì?

Xoá cả block resource khỏi code thì cờ cũng mất theo, Terraform xoá bình thường. Lớp chặn thật nằm ở AWS: `deletion_protection = true` cho RDS, backup, và review dòng `destroy` trong plan.

## Câu hỏi nối tiếp

- **Đã lỡ dùng `count`, muốn đổi sang `for_each`?** Viết `moved` block cho từng địa chỉ, plan không còn destroy.
- **Key của `for_each` lấy từ ID resource khác?** Không được: key phải biết lúc plan.
- **Bẫy:** tin `prevent_destroy` là đủ, rồi một PR xoá block làm mất DB.
