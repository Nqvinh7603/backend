---
title: "Quản lý secret trong CI/CD và Kubernetes thế nào? Lỡ push secret lên Git thì làm gì?"
level: senior
access: pro
order: 210
tags: [security, secrets, ci-cd, kubernetes]
posts: [ci-cd-pipeline-cho-backend, kubernetes-cho-backend-dev, git]
related: [ci-cd-pipeline-stages-spring-boot, build-once-promote-artifact]
---

## Trả lời ngắn

Secret không bao giờ nằm trong code hay image. Trong pipeline: lưu theo environment (GitHub Environments có người duyệt), quyền tối thiểu cho từng job, và dùng OIDC để lấy credential cloud ngắn hạn thay vì key dài hạn. Trong Kubernetes: Secret chỉ là base64, nên cần mã hoá etcd, RBAC chặt và tốt hơn là đồng bộ từ secret manager (Vault, AWS Secrets Manager) qua External Secrets Operator. Lỡ push secret: coi như đã lộ, thu hồi và xoay vòng ngay, rồi mới dọn lịch sử.

## Giải thích sâu

### Pipeline và supply chain

- **OIDC:** job xin token có chữ ký từ GitHub, cloud đổi lấy credential sống vài phút, giới hạn theo repo/branch/environment. Không còn access key để lộ.
- **Action bên thứ ba:** pin theo commit SHA chứ không theo tag (tag bị dời được, như vụ `tj-actions/changed-files` năm 2025 và `aquasecurity/trivy-action` tháng 3/2026, khi 76 trên 77 tag bị dời sang mã đánh cắp secret), đặt `permissions:` tối thiểu (`contents: read`), không truyền secret vào job chạy code từ PR fork, tách job build (không secret) và job deploy (có secret, cần duyệt).
- Secret bị mask trong log nhưng mask không chống được code độc cố ý gửi ra ngoài.

### Vì sao Kubernetes Secret chưa đủ

Base64 không phải mã hoá; ai có quyền `get secrets` trong namespace hoặc đọc được etcd/backup là có giá trị. Cải thiện: bật encryption at rest với KMS, RBAC hạn chế, mount dạng file thay vì biến môi trường (biến môi trường dễ lọt vào log, crash dump, `/proc`), và External Secrets/Secrets Store CSI để nguồn sự thật nằm ở secret manager có audit và xoay vòng. Muốn lưu trong Git (GitOps) thì dùng Sealed Secrets hoặc SOPS.

### Lỡ push secret lên main

1. **Thu hồi và xoay vòng ngay** — bot quét GitHub công khai trong vài phút.
2. Kiểm tra log truy cập xem key đã bị dùng chưa.
3. Xoá khỏi lịch sử bằng `git filter-repo` hoặc BFG, force push, yêu cầu mọi người clone lại; nhưng fork, cache, PR cũ vẫn có thể giữ bản sao, nên bước 1 mới là bước quan trọng.
4. Phòng ngừa: secret scanning + push protection, pre-commit `gitleaks`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: ưu tiên credential ngắn hạn và danh tính workload (IRSA, Workload Identity) thay vì secret tĩnh.
- Hỏi tiếp: "Xoay vòng password DB không downtime?" — hỗ trợ hai credential hợp lệ cùng lúc, hoặc dynamic secret của Vault.
- Spring Boot đọc secret mount file qua `spring.config.import=configtree:/etc/secrets/`.
- **Hiểu lầm thường gặp:** xoá commit chứa secret là đủ; secret đã lộ phải được coi là bị lộ và thay mới.
