---
status: hidden
title: "Remote state và state locking trong Terraform: cấu hình S3 backend thế nào, `use_lockfile` khác DynamoDB ra sao, thiếu lock thì hỏng gì?"
level: mid
access: pro
order: 1550
subtopic: iac
tags: [terraform, iac, aws, s3]
posts: [terraform-thuc-chien-state-module-moi-truong]
related: [aws-terraform-state-plan-apply, terraform-ci-plan-apply-oidc]
quiz:
  question: "Terraform 1.11+, backend S3 đang dùng `dynamodb_table` để khoá. Team muốn bỏ bảng DynamoDB. Làm gì?"
  options:
    - "Xoá dòng `dynamodb_table`, Terraform tự khoá bằng ETag của S3"
    - "Bật versioning cho bucket là đủ thay lock"
    - "Thêm `use_lockfile = true`, chạy song song cả hai một thời gian rồi bỏ `dynamodb_table`"
    - "Chuyển state về máy local để tránh tranh chấp"
  answer: 2
  why: "`use_lockfile` tạo file `.tflock` trong S3 bằng ghi có điều kiện; DynamoDB đã bị đánh dấu deprecated. Bỏ dòng DynamoDB mà không bật lockfile là chạy không khoá; versioning chỉ giúp khôi phục, không chặn hai người apply."
  wrong:
    - "Bỏ `dynamodb_table` mà chưa bật `use_lockfile` thì backend S3 không khoá gì cả."
    - "Versioning giúp lấy lại bản state cũ khi hỏng, không ngăn hai lệnh `apply` ghi cùng lúc."
    - "State local thì mỗi người một bản, không ai thấy thay đổi của ai; remote state sinh ra để tránh đúng chuyện đó."
---

## Trả lời ngắn

State để chung ở S3, và lock cho mỗi lúc một lệnh được ghi. Bật `use_lockfile = true` (có từ Terraform 1.10, GA ở 1.11); khoá bằng DynamoDB đã deprecated.

```mermaid
flowchart TD
  A["Dev A: apply"] -->|"tạo .tflock"| L["Lock trong S3"]
  B["Dev B: apply"] -->|"lock đã có"| X["Báo lỗi, chờ"]
  L --> S["State: versioning + mã hoá"]
```

**3 ý phải nói:**

1. State chung ở S3, bật versioning.
2. `use_lockfile` thay bảng DynamoDB.
3. Không lock thì hai apply ghi đè state.

## 1. Hai người cùng `apply`, một resource biến mất khỏi state

Dev A và Dev B chạy `apply` gần như cùng lúc, cả hai đọc cùng một bản state cũ. A tạo xong một load balancer và ghi state. Vài giây sau B ghi bản của mình lên, trong đó không có load balancer kia.

Nó vẫn chạy trên AWS và vẫn tính tiền, nhưng Terraform không còn biết tới. Lần `apply` sau sẽ tìm cách tạo thêm một cái nữa.

## 2. Một dòng để khoá

```hcl
terraform {
  backend "s3" {
    bucket       = "acme-tfstate"
    key          = "prod/network/terraform.tfstate"
    region       = "ap-southeast-1"
    encrypt      = true
    use_lockfile = true   # khoá bằng file .tflock trong S3
  }
}
```

Terraform ghi file `.tflock` với điều kiện file đó chưa có. A ghi được thì B bị S3 từ chối và dừng lại, xong việc A xoá file. Cách cũ cũng khoá như vậy nhưng phải nuôi thêm một bảng DynamoDB, nên dự án mới cứ dùng `use_lockfile`.

## 3. Ai đọc được bucket là đọc được mật khẩu

State có thể chứa mật khẩu DB dạng chữ thường. Vì vậy bucket phải chặn public, mã hoá bằng SSE-KMS, và chỉ CI cùng vài người có quyền. Bật versioning để state hỏng còn quay lại bản trước. Mỗi môi trường một `key`.

Role chạy Terraform cần `s3:GetObject`, `PutObject`, `DeleteObject` trên cả `<key>.tflock`.

## Câu hỏi nối tiếp

- **Lock bị kẹt vì CI chết giữa chừng?** Xác nhận không ai đang chạy, rồi `terraform force-unlock <LOCK_ID>`.
- **Chuyển từ DynamoDB sang lockfile?** Bật cả hai một thời gian, rồi bỏ `dynamodb_table`.
- **Bẫy:** `force-unlock` trong lúc apply của người khác còn chạy là tự tay mở đường cho hai bên ghi đè state.
