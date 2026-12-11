---
status: hidden
title: "Terraform thực chiến: state, module và môi trường"
description: "Dựng Terraform cho team: state chung trên S3 với khoá use_lockfile, module có version, mỗi môi trường một thư mục và một account, refactor bằng moved block, và pipeline plan trên PR, apply sau khi duyệt bằng OIDC."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [terraform, iac, aws, ci-cd]
---

:::summary
```mermaid
flowchart TD
  M["modules/ có version"] --> D["envs/dev"]
  M --> P["envs/prod"]
  D --> SD["state dev: S3 + lock"]
  P --> SP["state prod: S3 + lock, account riêng"]
  P --> CI["CI: plan trên PR, apply sau duyệt"]
```

- **State** chung trên S3, bật versioning, mã hoá, khoá bằng `use_lockfile = true` (Terraform 1.11+).
- **Module** gói một khối có nghĩa, pin version; đổi version qua PR.
- **Mỗi môi trường một thư mục, một state, một account AWS**; workspace không phải ranh giới quyền.
- Refactor bằng **`moved`**, đưa resource cũ vào bằng **`import`**: không destroy, có review.
- CI: **plan trên PR** bằng role chỉ đọc, **apply sau duyệt** bằng OIDC, không access key.

**Đọc tiếp nếu:** team bạn đã có vài file `.tf` chạy từ laptop, và bắt đầu sợ mỗi lần `apply`.
:::

## 1. Vấn đề

Team 4 người, Terraform chạy từ laptop, state nằm trong repo. Hai người apply cùng lúc, một security group biến mất khỏi state. Một lần đổi tên resource, plan báo `destroy` database prod, may có người đọc kỹ.

## 2. Ý chính

Terraform giống kế toán: **state** là sổ cái, code là kế hoạch, `plan` là bảng đối chiếu. Sổ cái phải để một chỗ, một người ghi mỗi lúc, và mọi bút toán đều được duyệt.

| Mảnh | Làm gì | Hỏng khi thiếu |
| --- | --- | --- |
| Backend S3 + lock | state chung, một người ghi mỗi lúc | state ghi đè, resource mồ côi |
| Module có version | dùng lại, đổi có chủ đích | sửa module là prod đổi theo |
| Thư mục + account mỗi môi trường | tách quyền thật | chọn nhầm workspace là apply vào prod |
| `moved`, `import` | sửa state bằng code | refactor xoá rồi tạo lại DB |
| CI plan/apply | mọi thay đổi qua review | apply từ laptop, không ai biết |

### 2.1 Workspace hay thư mục?

| Dùng khi | Không dùng khi |
| --- | --- |
| Thư mục riêng: dev, staging, prod sống lâu, quyền khác nhau | chỉ cần môi trường tạm vài giờ |
| Workspace: môi trường tạm theo PR, cùng quyền | cần chặn dev chạm vào prod |

### 2.2 Refactor không destroy thế nào?

Đổi địa chỉ resource (đổi tên, dời vào module, `count` sang `for_each`) thì Terraform tưởng là resource mới. Thêm `moved { from = ..., to = ... }`; plan chỉ còn dòng "has moved". Resource tạo tay thì dùng `import` block, chạy `plan -generate-config-out` để có code nháp.

## 3. Cấu hình mẫu

```hcl
# envs/prod/main.tf
terraform {
  required_version = ">= 1.11"
  backend "s3" {
    bucket       = "acme-tfstate-prod"
    key          = "app/terraform.tfstate"
    region       = "ap-southeast-1"
    encrypt      = true
    use_lockfile = true                       # khoá bằng file .tflock trong S3
  }
}
module "api" {
  source = "git::https://github.com/acme/tf-modules.git//ecs-service?ref=v2.1.0"
  name   = "api"
  cpu    = 1024                               # dev dùng 256, cùng module
}
moved {
  from = aws_ecs_service.api
  to   = module.api.aws_ecs_service.this      # plan: "has moved", không destroy
}
```

Công cụ khác: OpenTofu dùng gần như y hệt; CDK hay Pulumi thì khái niệm state và môi trường vẫn vậy.

## 4. Làm việc với AI

**Giao cho AI:** viết module từ mô tả, sinh `moved` block khi refactor, giải thích một plan dài.

**Tự kiểm:**

- [ ] Plan không có dòng `destroy` hay `-/+` cho DB, bucket, trừ khi bạn chủ ý.
- [ ] Mọi `source` Git có `?ref=` là tag, mọi module registry có `version`.
- [ ] Backend có `use_lockfile = true`, bucket state bật versioning.
- [ ] Không có access key trong biến CI; role prod khoá `sub` theo repo và environment.

## 5. Bài tập

### Bài 1: Duyệt PR AI viết

AI mô tả: "gom ba user IAM vào một list cho gọn, không đổi gì". Plan báo 2 to change, 1 to destroy.

```hcl
variable "users" { default = ["an", "binh", "chi"] }
resource "aws_iam_user" "u" {
  count = length(var.users)
  name  = var.users[count.index]
}
```

::::deep[Lời giải Bài 1]
- Code cũ có ba resource riêng; giờ địa chỉ là `u[0]`, `u[1]`, `u[2]`. Thiếu `moved` nên Terraform không biết resource cũ là cái nào.
- Dùng `count` thì sau này xoá "an" làm index dịch, thay nhầm user. Dùng `for_each = toset(var.users)` và `name = each.key`.
- Thêm `moved { from = aws_iam_user.an, to = aws_iam_user.u["an"] }` cho từng user; plan phải là 0 to destroy.
::::

## Tóm tắt

- State chung trên S3, versioning, mã hoá, `use_lockfile`.
- Module pin version; đổi version qua PR, dev trước prod sau.
- Môi trường tách bằng thư mục và account, không chỉ workspace.
- Refactor bằng `moved`, nhận resource cũ bằng `import`; plan không được có destroy bất ngờ.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| state file | /steɪt faɪl/ | sổ ghi resource Terraform quản lý | "Our state lives in S3 with locking enabled." |
| drift | /drɪft/ | hạ tầng thật lệch khỏi code | "A nightly plan detects drift." |
| blast radius | /blæst ˈreɪ.di.əs/ | phạm vi hỏng khi có lỗi | "Separate states keep the blast radius small." |
| pin a version | /pɪn ə ˈvɝː.ʒən/ | cố định phiên bản | "We pin every module to a tag." |
| refactor | /riːˈfæk.tɚ/ | sửa cấu trúc không đổi hành vi | "We refactor with moved blocks, never by destroying." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
