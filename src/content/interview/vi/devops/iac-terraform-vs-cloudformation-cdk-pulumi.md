---
status: hidden
title: "Terraform, CloudFormation, CDK hay Pulumi: chọn công cụ IaC nào, và điều gì làm lựa chọn đổi?"
level: senior
access: pro
order: 1610
subtopic: iac
tags: [terraform, cloudformation, cdk, pulumi, iac]
posts: [terraform-thuc-chien-state-module-moi-truong]
related: [aws-terraform-state-plan-apply, ansible-playbook-idempotency-vs-terraform]
quiz:
  question: "Team chỉ dùng AWS, không muốn tự giữ state, muốn viết hạ tầng bằng TypeScript. Hợp nhất?"
  options:
    - "Terraform với HCL"
    - "Ansible playbook"
    - "Pulumi với state tự host trên S3"
    - "AWS CDK, sinh ra CloudFormation"
  answer: 3
  why: "CDK cho viết bằng TypeScript và sinh template CloudFormation; AWS giữ state và tự rollback stack khi lỗi. Terraform dùng HCL và cần backend state; Pulumi tự host thì team vẫn giữ state; Ansible không phải công cụ quản lý state hạ tầng."
  wrong:
    - "HCL không phải TypeScript, và với Terraform team phải tự lo backend giữ state."
    - "Ansible là công cụ cấu hình viết bằng YAML. Nó không giữ state hạ tầng và không viết bằng TypeScript."
    - "Pulumi viết được TypeScript, nhưng state tự host trên S3 nghĩa là team vẫn tự giữ state."
---

## Trả lời ngắn

Bốn tool khác nhau ở **ai giữ state**, **viết bằng gì**, **chạy trên cloud nào**. Chỉ AWS, muốn AWS lo state: CloudFormation hoặc CDK. Nhiều cloud và SaaS: Terraform hoặc OpenTofu.

| | State | Ngôn ngữ | Phạm vi |
|---|---|---|---|
| CloudFormation | AWS giữ | YAML, JSON | AWS |
| CDK | AWS giữ (qua CFN) | TS, Java, Python | AWS |
| Terraform / OpenTofu | bạn giữ (S3…) | HCL | mọi provider |
| Pulumi | Pulumi Cloud hoặc bạn | TS, Go, Java… | mọi provider |

**3 ý phải nói:**

1. Chọn theo phạm vi cloud và kỹ năng team.
2. CloudFormation tự rollback, Terraform không.
3. Ngôn ngữ thật mạnh nhưng dễ rối.

## 1. Đánh đổi chính là gì?

Như xe số tự động và số sàn: CloudFormation lo state, tự rollback khi stack lỗi, nhưng chậm, chỉ AWS. Terraform kiểm soát hơn, nhiều provider, nhưng apply lỗi giữa chừng để lại hạ tầng dở dang.

## 2. Khi nào ngôn ngữ thật (CDK, Pulumi) đáng?

- Team Java/TS, cần vòng lặp, kiểu dữ liệu, unit test hạ tầng.
- Nhiều service giống nhau, đóng gói thành class.
- Rủi ro: logic lắt léo, plan khó đọc; vẫn phải đọc diff (`cdk diff`, `pulumi preview`).

## 3. Điều gì làm lựa chọn đổi?

- Thêm cloud thứ hai hay DNS ở Cloudflare: nghiêng về Terraform.
- Giấy phép: Terraform chuyển sang BSL từ 2023; ai ngại thì dùng **OpenTofu** (fork mã nguồn mở, cú pháp gần như giống).
- Đã có hàng trăm stack CFN: đổi tool tốn hơn lợi.

## Câu hỏi nối tiếp

- **Trộn hai tool được không?** Được nếu mỗi resource chỉ một tool quản; chia theo tầng.
- **Ansible thì sao?** Hợp cấu hình bên trong máy, không thay IaC cho hạ tầng.
- **Bẫy:** chọn tool theo trend, rồi team không ai đọc nổi plan.
