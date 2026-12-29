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

Plan báo sẽ `destroy` database production. Người viết thay đổi đó chỉ đổi tên một resource cho dễ đọc, và may là có người chịu đọc hết plan.

Đây là lần thứ hai team 4 người này suýt gặp sự cố lớn. Ai cũng chạy Terraform từ laptop, file state thì commit chung vào repo. Lần trước hai người apply gần như cùng lúc, người sau ghi đè state của người trước, và một security group biến mất khỏi đó. Trên AWS nó vẫn còn, nhưng Terraform không biết nó tồn tại nữa.

Cả hai lần đều liên quan tới state. Terraform không hỏi AWS xem nó đã tạo những gì mà tra trong file này để biết tên trong code ứng với resource nào trên AWS. File sai hoặc tên không khớp thì nó tính ra kế hoạch sai.

## Lưu Terraform state trên S3 có khoá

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

State nằm trên S3 thì mọi người đọc cùng một bản. `use_lockfile` giữ cho mỗi lúc chỉ một người ghi. Lệnh của người thứ hai báo lỗi ngay, muốn nó đợi thì thêm `-lock-timeout=5m`. Bài cũ hay bảo tạo thêm bảng DynamoDB để khoá, từ Terraform 1.11 thì không cần nữa. Nhớ bật versioning cho bucket để khôi phục được bản state cũ. Trong state có cả mật khẩu database ở dạng đọc được, nên bucket này chỉ mở cho rất ít người.

Thỉnh thoảng bạn gặp `Error acquiring the state lock` dù chẳng ai đang chạy. Thường là một job CI bị ngắt giữa chừng, để khoá nằm lại. Hỏi cả team cho chắc rồi gỡ bằng `terraform force-unlock <LOCK_ID>`. Đừng thêm `-lock=false` để bỏ qua lỗi, vì khi đó hai người lại có thể ghi đè state của nhau.

## Tách môi trường dev và prod, dùng chung module

```mermaid
flowchart TD
  M["modules/ có version"] --> D["envs/dev"]
  M --> P["envs/prod"]
  D --> SD["state dev: S3 + lock"]
  P --> SP["state prod: S3 + lock, account riêng"]
  P --> CI["CI: plan trên PR, apply sau duyệt"]
```

Mỗi môi trường một thư mục, một state, một account AWS. Có account riêng thì người chỉ có quyền ở dev không chạm được vào prod, dù gõ nhầm lệnh gì. Terraform còn có workspace, nhiều state trên cùng một thư mục, và chọn nhầm workspace là apply thẳng vào prod. Mình chỉ dùng nó cho môi trường tạm, dựng theo pull request rồi xoá. Phần dùng chung thì đóng thành module:

```hcl
module "api" {
  source = "git::https://github.com/acme/tf-modules.git//ecs-service?ref=v2.1.0"
  name   = "api"
  cpu    = 1024                               # dev dùng 256, cùng module
}
```

Đoạn `?ref=v2.1.0` ghim phiên bản. Thiếu nó thì ai sửa module là lần apply sau prod đổi theo, dù trong repo prod không có dòng nào thay đổi. Có nó thì dev lên bản mới trước, chạy vài hôm rồi mở PR đổi số cho prod.

Đổi lại, thêm môi trường là thêm một thư mục gần giống nhau phải giữ cho khớp. State của một môi trường lớn quá thì tách tiếp theo mức nguy hiểm, mạng một chỗ, database một chỗ, app một chỗ, để sửa app không có cơ hội đụng vào database.

## Đổi tên resource bằng moved block

Khi bạn đổi tên resource hay dời nó vào module, Terraform thấy một tên cũ biến mất và một tên mới xuất hiện. Nó hiểu là xoá cái cũ, tạo cái mới. Phải nói cho nó biết hai tên là một:

```hcl
moved {
  from = aws_ecs_service.api
  to   = module.api.aws_ecs_service.this      # plan: "has moved", không destroy
}
```

Chạy plan lại, dòng `destroy` biến thành "has moved". Resource ai đó từng tạo bằng tay thì dùng block `import` để nhận vào, kèm `terraform plan -generate-config-out=generated.tf` cho nó viết nháp phần code. Cả hai đều nằm trong code nên đi qua review được, khác với việc sửa state bằng lệnh trên laptop.

## Chỉ cho CI chạy terraform apply

Mở PR thì CI chạy plan bằng một role chỉ có quyền đọc, cộng quyền ghi và xoá file khoá `.tflock`, rồi dán kết quả vào PR. Có người duyệt, merge xong thì CI mới apply bằng role khác. Hai role này lấy quyền tạm qua OIDC, không có access key nào nằm trong biến CI. Role của prod còn phải giới hạn đúng repo và đúng environment được phép dùng nó.

Người duyệt đọc plan thì tìm chữ `destroy` và ký hiệu `-/+` (xoá rồi tạo lại) trước. Hai thứ đó mà đứng cạnh database hay bucket thì dừng lại hỏi. Plan đòi đổi thứ mà PR không nhắc tới thường là có người đã sửa tay trên console. Khi đó hãy quyết định đưa thay đổi đó vào code hoặc để Terraform trả về như cũ, rồi mới apply.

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
