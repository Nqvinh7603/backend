---
title: "Quản lý secret trong CI/CD và Kubernetes thế nào? Lỡ push secret lên Git thì làm gì?"
level: senior
access: max
order: 1030
subtopic: delivery
tier: extended
tags: [security, secrets, ci-cd, kubernetes]
posts: [ci-cd-pipeline-cho-backend, kubernetes-cho-backend-dev, git]
related: [ci-cd-pipeline-stages-spring-boot]
quiz:
  question: "Lỡ push một API key thật lên `main`. Việc đầu tiên cần làm là gì?"
  options:
    - "Viết lại lịch sử Git để xoá key rồi force push"
    - "Xoá file chứa key trong một commit mới là đủ"
    - "Chuyển repo sang private để không ai xem được"
    - "Thu hồi và xoay vòng key ngay, rồi kiểm log truy cập"
  answer: 3
  why: "Key đã lên Git phải coi như đã lộ (bản clone, fork, cache vẫn giữ), nên thu hồi trước rồi mới dọn lịch sử. Xoá file hay viết lại lịch sử không làm key hết hiệu lực."
  wrong:
    - "Cần làm, nhưng làm sau: key vẫn còn hiệu lực, và các bản clone, fork vẫn giữ nó."
    - "Key vẫn nằm trong lịch sử commit, ai cũng `git log -p` ra được."
    - "Ai đã clone hay quét repo trước đó vẫn giữ key, và key vẫn dùng được."
---

## Trả lời ngắn

Secret **không bao giờ nằm trong code hay image**. Pipeline dùng **OIDC** lấy quyền cloud **sống vài phút** thay key dài hạn. Kubernetes Secret **chỉ là base64**, nên nguồn gốc nên là **kho secret** riêng.

```mermaid
flowchart TD
  CI["Job CI"] -->|"OIDC token"| CL["Cloud: credential vài phút"]
  SM["Vault / Secrets Manager"] -->|"External Secrets"| KS["K8s Secret<br/>bật mã hoá etcd, RBAC"]
  KS -->|"mount dạng file"| P["Pod"]
```




**3 ý phải nói:**

1. CI dùng OIDC.
2. K8s Secret không phải mã hoá.
3. Lộ secret: thu hồi trước.

## 1. Bảo vệ secret trong pipeline thế nào?

Giống thẻ khách ra vào toà nhà: phát cho từng lần, hết giờ là vô hiệu, thay vì đưa chìa khoá chính.

- **OIDC**: job xin token có chữ ký, cloud đổi lấy quyền **sống vài phút**. Không còn key nào để lộ.
- **Ghim action bên thứ ba theo commit SHA**, không theo tag, vì tag có thể bị dời sang mã độc.
- `permissions:` tối thiểu; **không đưa secret** vào job chạy code từ PR của người ngoài.

## 2. Vì sao Kubernetes Secret chưa đủ?

- **Base64 không phải mã hoá**: ai đọc được Secret trong namespace là có giá trị.
- Cải thiện: bật **mã hoá khi lưu**, phân quyền chặt, **mount dạng file** thay vì biến môi trường, đồng bộ từ **Vault hoặc secret manager của cloud** (có audit và xoay vòng).

## 3. Lỡ push secret lên `main` thì làm gì?

1. **Thu hồi và thay key mới ngay**: bot quét GitHub công khai trong vài phút.
2. Kiểm **log truy cập** xem key đã bị dùng chưa.
3. Rồi mới xoá khỏi lịch sử Git; bản clone và fork vẫn giữ bản sao.

## Câu hỏi nối tiếp

- **Đổi mật khẩu DB không downtime?** Cho hai mật khẩu cùng hợp lệ một thời gian.
- **Spring Boot đọc secret mount file?** `spring.config.import=configtree:/etc/secrets/`.
- **Bẫy:** "Xoá commit chứa secret là đủ." Key đã lên Git phải coi như đã lộ và thay mới.
