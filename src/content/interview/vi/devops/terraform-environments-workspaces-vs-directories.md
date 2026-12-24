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

**Workspace** là nhiều state cho **cùng một code và cùng quyền**. Prod cần tách thật: **mỗi môi trường một thư mục, một state, một account AWS riêng**, gọi chung module.

| | Workspace | Thư mục riêng |
|---|---|---|
| Code | chung | chung module, root riêng |
| Quyền AWS | thường chung | prod có role riêng |
| Nhầm môi trường | chỉ cần quên `select` | phải `cd` nhầm và có quyền |
| Hợp khi | môi trường tạm theo nhánh | dev, staging, prod lâu dài |

**3 ý phải nói:**

1. Workspace không phải ranh giới bảo mật.
2. Prod: thư mục, state, account riêng.
3. Khác biệt môi trường nằm ở biến.

## 1. Vì sao workspace chưa đủ cho prod?

Như một chìa khoá mở cả nhà kho lẫn két sắt: chỉ khác bạn nhớ mở cửa nào. Workspace dùng chung code, chung credentials; tài liệu của HashiCorp cũng nói nó không hợp khi cần tách quyền giữa môi trường.

## 2. Bố cục hay gặp

```text
repo modules, service/    # code dùng chung, phát hành bằng Git tag
envs/dev/main.tf          # source = "git::https://git.example.com/infra/modules.git//service?ref=v2.1.0"
envs/prod/main.tf         # source = "git::https://git.example.com/infra/modules.git//service?ref=v2.0.3"
envs/prod/backend.tf      # key = "prod/terraform.tfstate"
```

Source Git khoá version bằng `?ref=`; tham số `version` chỉ dùng được với module từ registry. Mỗi thư mục có backend `key` riêng; CI của prod assume role trong **account prod**, dev không có quyền đó.

## 3. Workspace còn dùng vào đâu?

- Môi trường tạm cho từng PR hay từng nhánh, xoá sau khi merge.
- Cùng hạ tầng lặp ở nhiều region, cùng quyền.

## Câu hỏi nối tiếp

- **Code prod và dev lệch nhau dần?** Cùng module, chỉ khác version và biến; nâng dev trước rồi prod.
- **Tool như Terragrunt giúp gì?** Bớt lặp file backend và provider giữa các thư mục.
- **Bẫy:** `if terraform.workspace == "prod"` rải trong code, mỗi môi trường thành một nhánh logic.
