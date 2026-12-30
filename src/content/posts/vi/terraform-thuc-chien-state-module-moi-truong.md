---
status: hidden
title: "Terraform thực chiến: state, module và môi trường"
description: "Bốn người chạy Terraform từ laptop, state nằm trong repo, và một lần đổi tên resource suýt xoá database production. Đưa state lên S3 có khoá, đổi tên bằng moved block, tách dev với prod, rồi để CI là nơi duy nhất được apply."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [terraform, iac, aws, ci-cd]
---

:::summary
Terraform nhớ những gì nó đã tạo trong một file state, và phần lớn tai nạn của team đến từ file này. Để nó ở một chỗ chung có khoá, tách riêng cho từng môi trường, và khi đổi tên resource thì khai báo bằng `moved`. Sau đó chỉ cho CI apply, dựa trên một plan đã có người đọc.
:::

Một team 4 người chạy Terraform từ laptop, file state commit chung vào repo. Hai người apply gần như cùng lúc, người sau ghi đè state của người trước, và Terraform không còn biết một security group vẫn đang có trên AWS. Lần sau, chỉ đổi tên một resource mà plan báo sẽ `destroy` database production. State là file ghi tên trong code ứng với resource nào trên AWS, sai file này thì plan cũng sai.

## Lưu Terraform state trên S3 có khoá

**Để state trên S3 có khoá, thì mọi người đọc cùng một bản và mỗi lúc chỉ một người ghi.**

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
```

- `use_lockfile` làm lệnh của người thứ hai báo lỗi ngay, muốn đợi thì thêm `-lock-timeout=5m`. Từ Terraform 1.11 không cần bảng DynamoDB để khoá nữa.
- Bật versioning cho bucket để khôi phục được bản state cũ.
- State có cả mật khẩu database ở dạng đọc được, nên bucket chỉ mở cho rất ít người.

Gặp `Error acquiring the state lock` dù không ai đang chạy thì thường là một job CI bị ngắt giữa chừng. Hỏi cả team rồi gỡ bằng `terraform force-unlock <LOCK_ID>`. Đừng thêm `-lock=false`, vì hai người lại có thể ghi đè state của nhau.

## Tách môi trường dev và prod, dùng chung module

**Mỗi môi trường một thư mục, một state, một account AWS, thì người chỉ có quyền ở dev không chạm được vào prod.**

```mermaid
flowchart TD
  M["modules/ có version"] --> D["envs/dev"]
  M --> P["envs/prod"]
  D --> SD["state dev: S3 + lock"]
  P --> SP["state prod: S3 + lock, account riêng"]
  P --> CI["CI: plan trên PR, apply sau duyệt"]
```

Workspace (nhiều state trên cùng một thư mục) chỉ nên dùng cho môi trường tạm theo pull request, vì chọn nhầm workspace là apply thẳng vào prod. Phần dùng chung thì đóng thành module:

```hcl
module "api" {
  source = "git::https://github.com/acme/tf-modules.git//ecs-service?ref=v2.1.0"
  name   = "api"
  cpu    = 1024                               # dev dùng 256, cùng module
}
```

- `?ref=v2.1.0` ghim phiên bản. Thiếu phần này thì ai sửa module là lần apply sau prod đổi theo. Có thì dev lên bản mới trước, chạy vài hôm rồi mở PR đổi số cho prod.
- Đổi lại, mỗi môi trường là thêm một thư mục gần giống nhau phải giữ cho khớp.
- State lớn quá thì tách riêng mạng, database, app, để sửa app không đụng vào database.

## Đổi tên resource bằng moved block

**Khai báo `moved` khi đổi tên resource hay dời vào module, nếu không Terraform sẽ xoá resource cũ rồi tạo resource mới.**

```hcl
moved {
  from = aws_ecs_service.api
  to   = module.api.aws_ecs_service.this      # plan: "has moved", không destroy
}
```

Resource từng tạo bằng tay thì nhận vào bằng block `import`, kèm `terraform plan -generate-config-out=generated.tf` để có bản nháp code. Cả hai nằm trong code nên review được, khác với sửa state bằng lệnh trên laptop.

## Chỉ cho CI chạy terraform apply

**Chỉ CI được apply, và chỉ sau khi có người đọc plan và duyệt.**

1. Mở PR, CI chạy plan bằng role chỉ đọc, cộng quyền ghi và xoá file khoá `.tflock`, rồi dán kết quả vào PR.
2. Người duyệt tìm `destroy` và `-/+` (xoá rồi tạo lại) trước. Hai thứ đó đứng cạnh database hay bucket thì dừng lại hỏi.
3. Merge xong, CI apply bằng role khác. Role của prod giới hạn đúng repo và đúng environment.

Hai role lấy quyền tạm qua OIDC, nên không có access key nào trong biến CI.

Plan đòi đổi thứ PR không nhắc tới thường là có người sửa tay trên console. Quyết định đưa thay đổi đó vào code hoặc để Terraform trả về như cũ, rồi mới apply.

## Bài tập

### Bài 1: Duyệt PR gom user IAM bằng count

AI mô tả PR là "gom ba user IAM vào một list cho gọn, không đổi gì". Plan báo 3 to add, 3 to destroy. Sai ở đâu, sửa thế nào?

```hcl
variable "users" { default = ["an", "binh", "chi"] }
resource "aws_iam_user" "u" {
  count = length(var.users)
  name  = var.users[count.index]
}
```

::::deep[Lời giải Bài 1]
Trước đó có ba resource riêng, giờ tên của chúng là `u[0]`, `u[1]`, `u[2]`. Không có `moved` nên Terraform tưởng là ba user mới.

Ngoài ra `count` đánh số theo vị trí. Sau này xoá "an" khỏi list là "binh" tụt xuống số 0, Terraform đi sửa nhầm người. Đổi sang `for_each = toset(var.users)` với `name = each.key`.

Rồi thêm cho mỗi user một block `moved`, `from = aws_iam_user.an`, `to = aws_iam_user.u["an"]`, viết thành hai dòng vì block một dòng chỉ nhận một tham số. Plan phải ra 0 to destroy mới merge.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| state file | /steɪt faɪl/ | sổ ghi resource Terraform quản lý | "Our state lives in S3 with locking enabled." |
| drift | /drɪft/ | hạ tầng thật lệch khỏi code | "A nightly plan detects drift." |
| blast radius | /blæst ˈreɪ.di.əs/ | phạm vi hỏng khi có lỗi | "Separate states keep the blast radius small." |
| pin a version | /pɪn ə ˈvɝː.ʒən/ | cố định phiên bản | "We pin every module to a tag." |
| refactor | /riːˈfæk.tɚ/ | sửa cấu trúc không đổi hành vi | "We refactor with moved blocks, never by destroying." |
