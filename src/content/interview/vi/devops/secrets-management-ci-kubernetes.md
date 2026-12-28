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

Không để secret trong code hay image. CI dùng OIDC để lấy quyền cloud ngắn hạn. Secret gốc nằm ở Vault hoặc secret manager, vì Kubernetes Secret chỉ là base64.

```mermaid
flowchart TD
  CI["Job CI"] -->|"OIDC token"| CL["Cloud: credential vài phút"]
  SM["Vault / Secrets Manager"] -->|"External Secrets"| KS["K8s Secret<br/>bật mã hoá etcd, RBAC"]
  KS -->|"mount dạng file"| P["Pod"]
```

**3 ý phải nói:**

1. CI dùng OIDC, không giữ key dài hạn.
2. Base64 không phải mã hoá.
3. Lộ secret: thu hồi trước.

## 1. Job deploy lấy quyền cloud bằng OIDC

Job deploy cần quyền đẩy image lên cloud. Access key lưu trong CI dùng được tới khi có người thu hồi. Với OIDC, job xin GitHub một token có chữ ký ghi rõ repo và nhánh. Cloud kiểm token rồi cấp credential sống vài phút tới một giờ.

Để code lạ không đọc được secret còn lại trong CI, hãy ghim action bên thứ ba theo commit SHA, đặt `permissions:` tối thiểu, và không đưa secret vào job chạy code từ PR của người ngoài.

## 2. Kubernetes Secret đọc ra được bằng một lệnh

```bash
kubectl get secret db -o jsonpath='{.data.password}' | base64 -d
```

Ai có quyền đọc Secret trong namespace đều chạy được. Vì vậy cần siết RBAC và bật mã hoá etcd.

Secret gốc nên đặt ở Vault hoặc secret manager, nơi có log truy cập và đổi key định kỳ, rồi External Secrets đồng bộ vào cụm. Pod nên mount secret dạng file. Biến môi trường dễ bị in ra log và không đổi được khi container đang chạy.

## 3. Xử lý API key đã push lên `main`

1. Thu hồi và cấp key mới ngay. Bot quét GitHub có thể tìm ra key trong vài phút.
2. Xem log truy cập để biết key đã bị dùng chưa.
3. Sau đó mới xoá key khỏi lịch sử Git; bản clone và fork vẫn còn nó.

## Câu hỏi nối tiếp

- **Đổi mật khẩu DB mà không downtime?** Cho hai credential cùng hợp lệ, chuyển app sang cái mới rồi khoá cái cũ.
- **Spring Boot đọc secret mount dạng file?** `spring.config.import=configtree:/etc/secrets/`.
- **Bẫy:** Force push xoá commit rồi coi như xong thì key vẫn còn hiệu lực, ai đã chép vẫn dùng được.
