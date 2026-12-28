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

IaC là mô tả hạ tầng bằng code thay cho bấm tay trên console. Terraform so code với state file rồi tạo, sửa, xoá resource cho khớp.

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

## 1. Thêm một bucket S3 bằng pull request

Bạn viết thêm vài dòng `.tf` và mở PR. CI chạy `terraform plan`, in ra `Plan: 1 to add, 0 to change, 0 to destroy.` Người review đọc dòng đó, đồng ý thì merge, rồi `apply` mới tạo bucket thật.

Nhờ vậy ai đổi gì đều có lịch sử. Staging và prod dựng từ cùng một code, và khi mất cả môi trường thì còn code để dựng lại.

## 2. Terraform nhớ bucket đó ở đâu?

Trong state file. Nó nối resource tên `logs` trong code với bucket thật trên AWS. Mất state, Terraform tưởng bucket chưa có và đòi tạo lại.

Hai người mỗi người giữ một state trên máy cũng vậy: người này không biết resource của người kia, tạo trùng hoặc ghi đè nhau. Để state ở S3 và bật lock, lúc một người đang `apply` thì người kia không chạy được. State có thể chứa mật khẩu dạng chữ thường, nên bật mã hoá và hạn chế người đọc.

## 3. Dấu `-/+` trước tên database

Có thay đổi không sửa tại chỗ được, Terraform phải xoá resource cũ rồi tạo cái mới. `plan` đánh dấu bằng `-/+` kèm chữ `must be replaced`. Thấy nó ở một RDS thì dừng lại, vì `apply` có thể xoá luôn dữ liệu.

## Câu hỏi nối tiếp

- **Resource đã có sẵn thì sao?** `terraform import` đưa nó vào state.
- **Terraform khác CloudFormation?** CloudFormation chỉ cho AWS, AWS giữ state giúp; Terraform dùng được nhiều cloud.
- **Bẫy:** Mở port tay trên console để chữa cháy rồi quên ghi vào code. Lần `apply` sau Terraform có thể đóng lại đúng port đó.
