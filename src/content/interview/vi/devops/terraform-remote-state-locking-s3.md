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

**Remote state** là state để chung ở S3. **Lock** (khoá) cho mỗi lúc chỉ một lệnh ghi state. S3 tự khoá bằng **`use_lockfile = true`** (Terraform 1.10, GA từ 1.11); khoá DynamoDB đã **deprecated** (sắp bỏ).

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

## 1. Thiếu lock thì hỏng gì?

Như hai người cùng sửa một file Excel rồi lưu đè. Hai `apply` cùng lúc đọc state cũ, mỗi bên ghi bản của mình. Kết quả: resource có trên AWS nhưng **mất khỏi state** (mồ côi, tốn tiền) hoặc bị tạo trùng.

## 2. Cấu hình gọn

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

## 3. Bucket state cần gì?

- **Versioning**: state hỏng thì quay về bản trước.
- **Mã hoá** (SSE-KMS) và chặn public: state chứa mật khẩu dạng chữ thường.
- IAM chỉ cho CI và vài người; mỗi môi trường một `key`. Role cần `s3:GetObject`, `PutObject`, `DeleteObject` trên cả file `<key>.tflock`.

## Câu hỏi nối tiếp

- **Lock bị kẹt vì CI chết giữa chừng?** Xác nhận không ai đang chạy, rồi `terraform force-unlock <LOCK_ID>`.
- **Chuyển từ DynamoDB sang lockfile?** Bật cả hai một thời gian, rồi bỏ `dynamodb_table`.
- **Bẫy:** `force-unlock` khi apply khác vẫn chạy, hai bên ghi đè state.
