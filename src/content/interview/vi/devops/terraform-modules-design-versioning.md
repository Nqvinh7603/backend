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

Module là một thư mục `.tf` có input và output, gọi như gọi hàm. Nên gói một khối có nghĩa, chẳng hạn VPC hay service ECS kèm IAM.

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

## 1. Thiết kế input và output của module

Đội khác cần chạy một service ECS. Họ chỉ truyền tên, image và port, còn IAM role, log group và security group thì module tự tạo. Muốn được vậy, giữ ít input, mỗi input có `description`, `type`, `validation` và mặc định an toàn. Output chỉ gồm thứ người gọi cần dùng tiếp, thường là ID và ARN.

Block `provider` để ở root rồi truyền vào, đừng đặt trong module con.

## 2. Khoá version module bằng `version` và `ref`

Một commit ở repo module có thể làm đổi prod khi `source` trỏ tới Git mà không có `ref`: `init` trên máy CI mới lấy bản mới nhất của nhánh mặc định, gồm cả thay đổi vừa merge. Khoá version lại:

```hcl
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 5.0"          # registry: nhận 5.x, không nhận 6.0
}
module "svc" {
  source = "git::https://github.com/acme/tf-svc.git?ref=v2.1.0"   # Git: pin tag
}
```

Phía người viết module, đổi tên một resource bên trong cũng là thay đổi phá vỡ, vì địa chỉ trong state đổi theo. Thêm `moved` block và tăng version chính.

## 3. Khi nào chưa nên tách module

Mới dùng ở một chỗ thì viết thẳng, tới lần thứ hai hãy rút ra. Khi đó bạn mới biết phần nào thật sự cần thành input.

Module bọc đúng một resource rồi đổi tên tham số chỉ bắt người đọc mở thêm một file. Module 50 biến với `count` khắp nơi còn khó đọc hơn code thẳng.

## Câu hỏi nối tiếp

- **Thử bản module mới mà không ảnh hưởng prod?** Nâng version ở dev trước, prod giữ version cũ.
- **Module lồng nhiều tầng có sao không?** Nên giữ một tầng; lồng sâu làm địa chỉ dài và plan khó đọc.
- **Bẫy:** Pin `?ref=main` thì cũng như chưa pin, vì nhánh vẫn chạy tiếp. Dùng tag hoặc commit SHA.
