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

Khác nhau ở chỗ ai giữ state, viết bằng gì, chạy trên cloud nào. Chỉ dùng AWS thì CloudFormation hoặc CDK. Nhiều cloud hay SaaS thì Terraform hoặc OpenTofu.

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

## 1. Rollback: Terraform so với CloudFormation

Tạo 10 resource, cái thứ tám lỗi. Với `terraform apply`, bảy cái đã tạo vẫn còn, có trong state. Sửa lỗi rồi apply tiếp. CloudFormation mặc định tự đưa stack về trạng thái trước.

State của CloudFormation do AWS giữ. Với Terraform, bạn phải lo backend như S3, đổi lại quản được cả thứ ngoài AWS.

## 2. Viết hạ tầng bằng CDK và Pulumi

Team chỉ dùng AWS thì chọn CDK: code sinh ra template CloudFormation, nên state và rollback vẫn do AWS lo. Pulumi cũng viết được TypeScript, đi nhiều cloud, nhưng state nằm ở Pulumi Cloud hoặc do bạn giữ.

Cách này đáng dùng khi nhiều service giống nhau cần gói thành class. Code nhiều điều kiện thì khó đoán kết quả, nên luôn đọc `cdk diff` hay `pulumi preview` trước.

## 3. Khi nào chọn Terraform, OpenTofu hay CloudFormation

- Thêm cloud thứ hai, hoặc DNS nằm ở Cloudflare: nghiêng về Terraform.
- Ngại giấy phép BSL mà Terraform dùng từ 2023: chọn OpenTofu, bản fork mã nguồn mở, cú pháp gần giống.
- Đã có hàng trăm stack CloudFormation: ở lại, chuyển tốn hơn lợi.

## Câu hỏi nối tiếp

- **Trộn hai công cụ được không?** Được, miễn mỗi resource chỉ một công cụ quản.
- **Ansible thì sao?** Hợp để cấu hình bên trong máy. Nó không giữ state hạ tầng.
- **Bẫy:** Chọn theo trào lưu, không ai đọc nổi plan, rồi dòng xoá database lọt review.
