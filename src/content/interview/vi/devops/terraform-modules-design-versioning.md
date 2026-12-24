---
status: hidden
title: "Thiết kế module Terraform thế nào cho dùng lại được? Pin version ra sao, và khi nào không nên tách module?"
level: mid
access: pro
order: 1570
subtopic: iac
tags: [terraform, iac, modules]
posts: [terraform-thuc-chien-state-module-moi-truong]
related: [terraform-environments-workspaces-vs-directories, terraform-drift-import-moved-blocks]
quiz:
  question: "Module VPC dùng chung được gọi bằng `source = \"git::https://.../vpc.git\"` không có `ref`. Rủi ro lớn nhất?"
  options:
    - "Terraform không tải được module từ Git"
    - "Module chạy chậm hơn vì không được cache"
    - "Output của module không đọc được ở root"
    - "Mỗi lần `init` lấy bản mới nhất ở nhánh mặc định, prod có thể đổi ngoài ý muốn"
  answer: 3
  why: "Không pin `ref` thì module trôi theo nhánh mặc định: một commit ở repo module có thể đổi hạ tầng prod ở lần apply sau. Pin tag `?ref=v1.4.0` (hoặc `version` với registry) và nâng có chủ đích."
  wrong:
    - "Terraform tải module từ Git bình thường. Thiếu `ref` thì nó lấy nhánh mặc định."
    - "Module vẫn được tải về `.terraform/modules` lúc `init`. Tốc độ không phải vấn đề ở đây."
    - "Output vẫn đọc được qua `module.<tên>.<output>` như mọi module khác. `ref` không ảnh hưởng tới việc này."
---

## Trả lời ngắn

**Module** là một thư mục `.tf` có **input** (variable) và **output**, gọi như một hàm. Module tốt gói **một khối có nghĩa** (VPC, service ECS kèm IAM), **pin version** và đổi version qua PR.

```mermaid
flowchart TD
  R["Root prod"] -->|"vpc v1.4.0"| V["Module VPC"]
  R -->|"service v2.1.0"| S["Module ECS service"]
  S --> I["IAM role, log group, SG"]
```

**3 ý phải nói:**

1. Module = input, output, một trách nhiệm.
2. Pin version, nâng qua PR.
3. Đừng bọc một resource thành module.

## 1. Module tốt trông thế nào?

Như ổ cắm chuẩn: bên ngoài chỉ thấy vài lỗ cắm (input, output), bên trong đi dây gì kệ nó.

- Input ít, có `description`, `type`, `validation`; giá trị mặc định an toàn.
- Output đủ cho người gọi (ID, ARN), không lộ chi tiết thừa.
- Không đặt block `provider` trong module con; root truyền vào.

## 2. Pin version thế nào?

```hcl
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 5.0"          # registry: nhận 5.x, không nhận 6.0
}
module "svc" {
  source = "git::https://github.com/acme/tf-svc.git?ref=v2.1.0"   # Git: pin tag
}
```

Đổi tên resource bên trong module là thay đổi phá vỡ: thêm `moved` block và tăng version chính.

## 3. Khi nào không tách module?

- Bọc đúng một resource, chỉ đổi tên tham số: thêm một lớp mà không gói gì.
- Module "làm mọi thứ" với 50 biến và `count` khắp nơi: khó đọc hơn code thẳng.
- Mới dùng một chỗ: viết thẳng trước, lặp lần hai mới rút ra.

## Câu hỏi nối tiếp

- **Thử module mới mà không ảnh hưởng prod?** Nâng version ở dev trước, prod giữ version cũ.
- **Module lồng nhiều tầng?** Giữ một tầng; lồng sâu làm plan khó đọc.
- **Bẫy:** `source` Git không có `ref`, module đổi là prod đổi theo.
