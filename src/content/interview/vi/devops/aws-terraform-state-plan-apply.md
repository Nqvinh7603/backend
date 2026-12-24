---
status: hidden
title: "Terraform và IaC để làm gì? State file là gì, plan và apply làm gì?"
level: mid
access: pro
order: 1510
subtopic: iac
tags: [aws, terraform, iac]
related: [ci-cd-pipeline-stages-spring-boot]
quiz:
  question: "Hai kỹ sư cùng chạy `terraform apply` trên cùng hạ tầng, state để trong thư mục máy mỗi người. Hậu quả hay gặp?"
  options:
    - "State lệch nhau, resource bị tạo trùng hoặc bị ghi đè"
    - "Terraform tự merge hai state"
    - "AWS từ chối vì có hai người dùng"
    - "Không có gì, state chỉ là cache"
  answer: 0
  why: "State là sổ ghi resource Terraform quản lý. Mỗi người một bản thì Terraform không biết resource của nhau và tạo trùng hoặc xoá nhầm. Dùng remote backend có lock cho cả nhóm."
  wrong:
    - "Terraform không merge state; mỗi lần chạy nó chỉ tin file state đang cầm."
    - "AWS chỉ thấy các lệnh gọi API hợp lệ, không biết có mấy người đang chạy Terraform."
    - "State là sổ nối resource trong code với resource thật; thiếu nó Terraform coi resource là chưa có và tạo lại."
---

## Trả lời ngắn

IaC là mô tả hạ tầng bằng code thay vì bấm tay trên console. Terraform so code với **state file** rồi tạo, sửa, xoá resource cho khớp.

```mermaid
flowchart LR
  C["Code .tf"] --> P["plan"]
  S["State"] --> P
  P --> A["apply"] --> W["AWS"]
  A --> S
```

**3 ý phải nói:**

1. `plan` xem trước thay đổi, `apply` mới làm thật.
2. State là sổ ghi resource đang quản lý.
3. State ở remote backend có lock, không ở Git.

## 1. Vì sao dùng IaC

- Dev, staging, prod cùng một code, lặp lại được.
- Thay đổi qua pull request, có review và lịch sử.
- Sự cố nặng thì dựng lại từ code. Bấm tay gây drift mà không ai nhớ.

## 2. State

- State ghép resource trong code với resource thật trên AWS.
- State có thể chứa secret dạng chữ thường: đặt ở S3 bật mã hoá, có lock, và hạn chế người đọc.

## 3. Quy trình nhóm

CI chạy `plan` trên pull request, người review xem. Merge xong mới `apply`. Chú ý dòng replace (`-/+`) vì có thể xoá rồi tạo lại DB.

## Câu hỏi nối tiếp

- **Resource đã có sẵn thì sao?** `terraform import` đưa nó vào state.
- **Terraform khác CloudFormation?** CloudFormation chỉ cho AWS, AWS giữ state giúp; Terraform dùng được nhiều cloud.
- **Bẫy:** commit `terraform.tfstate` lên Git hoặc sửa tay trên console rồi apply đè.
