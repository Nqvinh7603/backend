---
status: hidden
title: "Tách dev, staging, prod trong Terraform: dùng workspace hay mỗi môi trường một thư mục và một state riêng?"
level: mid
access: pro
order: 1580
subtopic: iac
tags: [terraform, iac, environments]
posts: [terraform-thuc-chien-state-module-moi-truong]
related: [terraform-modules-design-versioning, terraform-remote-state-locking-s3]
quiz:
  question: "Team dùng một thư mục với workspace dev và prod, chung credentials AWS. Rủi ro nào lớn nhất?"
  options:
    - "Quên `terraform workspace select`, apply code dev lên prod"
    - "Workspace không hỗ trợ backend S3"
    - "Mỗi workspace phải có một bucket state riêng"
    - "Workspace làm `plan` chậm gấp đôi"
  answer: 0
  why: "Workspace chỉ đổi tên state, cùng code và cùng quyền. Chọn nhầm workspace là đủ để apply vào prod. Thư mục riêng cùng role IAM riêng cho prod tách hẳn hai môi trường."
  wrong:
    - "Backend S3 hỗ trợ workspace bình thường."
    - "Các workspace dùng chung một bucket, mỗi cái một key state riêng."
    - "`plan` của workspace nào chỉ đọc state của workspace đó, không chậm thêm."
---

## Trả lời ngắn

Workspace cho nhiều state trên cùng một code và thường cùng một quyền. Prod nên có thư mục, state và account AWS riêng, gọi chung module với dev.

| | Workspace | Thư mục riêng |
|---|---|---|
| Code | chung | chung module, root riêng |
| Quyền AWS | thường chung | prod có role riêng |
| Nhầm môi trường | chỉ cần quên `select` | phải `cd` nhầm và có quyền |
| Hợp khi | môi trường tạm theo nhánh | dev, staging, prod lâu dài |

**3 ý phải nói:**

1. Workspace không tách quyền.
2. Prod: thư mục, state, account riêng.
3. Khác biệt môi trường nằm ở biến.

## 1. Rủi ro apply nhầm prod khi dùng workspace

Sáng xem prod, chiều quay lại sửa dev, và terminal vẫn đứng ở workspace `prod`. Gõ `terraform apply` lúc này là code dev chạy thẳng lên prod, vì credentials AWS vẫn là một bộ. Thứ duy nhất khác nhau giữa hai workspace là tên state. Tài liệu của HashiCorp cũng nói workspace không hợp khi các môi trường cần quyền riêng.

## 2. Mỗi môi trường một thư mục và state riêng

```text
repo modules, service/    # code dùng chung, phát hành bằng Git tag
envs/dev/main.tf          # source = "git::https://git.example.com/infra/modules.git//service?ref=v2.1.0"
envs/prod/main.tf         # source = "git::https://git.example.com/infra/modules.git//service?ref=v2.0.3"
envs/prod/backend.tf      # key = "prod/terraform.tfstate"
```

Dev đang thử v2.1.0 còn prod vẫn ở v2.0.3. Source Git khoá version bằng `?ref=`, tham số `version` chỉ dùng được với module từ registry.

CI của prod assume role trong account prod, dev không có quyền đó. Có đứng nhầm thư mục thì AWS cũng từ chối. Cái giá là file backend và provider lặp lại ở từng thư mục.

## 3. Khi nào nên dùng workspace

Môi trường tạm cho từng PR: tạo workspace, chạy thử, merge xong thì `destroy`. Cùng một hạ tầng lặp ở nhiều region với cùng quyền cũng hợp.

## Câu hỏi nối tiếp

- **Làm sao để prod và dev không lệch nhau dần?** Dùng cùng module, chỉ khác version và biến; nâng dev trước rồi tới prod.
- **Tool như Terragrunt giúp gì?** Bớt lặp file backend và provider giữa các thư mục.
- **Bẫy:** Rải `if terraform.workspace == "prod"` khắp code thì prod chạy một nhánh logic mà dev chưa bao giờ thử. Đưa chỗ khác nhau ra biến.
