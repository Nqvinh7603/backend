---
title: "Quản lý secret trong CI/CD và Kubernetes thế nào? Lỡ push secret lên Git thì làm gì?"
level: senior
access: pro
order: 660
subtopic: delivery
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
---

## Trả lời ngắn

Secret **không bao giờ nằm trong code hay image**. Pipeline dùng **OIDC** lấy credential cloud **sống vài phút** thay key dài hạn; Kubernetes Secret **chỉ là base64**, nên nguồn sự thật nên là **secret manager** đồng bộ vào cluster.

```mermaid
flowchart TD
  CI["Job CI"] -->|"OIDC token"| CL["Cloud: credential vài phút"]
  SM["Vault / Secrets Manager"] -->|"External Secrets"| KS["K8s Secret<br/>bật mã hoá etcd, RBAC"]
  KS -->|"mount dạng file"| P["Pod"]
```

**3 ý phải nói:**

1. CI: **OIDC** thay key dài hạn, **pin action theo SHA**, `permissions` tối thiểu, **không secret cho PR fork**.
2. K8s Secret là **base64, không phải mã hoá**: bật encryption at rest, RBAC chặt, **mount file**, nguồn từ **secret manager**.
3. Lỡ push secret: **thu hồi và xoay vòng ngay**, kiểm log truy cập, rồi mới dọn lịch sử Git.

## 1. Bảo vệ secret trong pipeline thế nào?

- **OIDC**: job xin token có chữ ký từ GitHub, cloud đổi lấy credential **sống vài phút**, giới hạn theo repo/branch/environment. Không còn access key để lộ.
- **Pin action bên thứ ba theo commit SHA**, không theo tag (tag bị dời được).
- `permissions:` **tối thiểu** (`contents: read`).
- **Không truyền secret** vào job chạy code từ PR fork.
- Tách job **build** (không secret) và job **deploy** (có secret, cần duyệt).
- Secret bị **mask** trong log, nhưng mask không chống được code độc cố ý gửi ra ngoài.

## 2. Vì sao Kubernetes Secret chưa đủ?

- **Base64 không phải mã hoá**: ai có `get secrets` trong namespace hoặc đọc được etcd/backup là có giá trị.
- Cải thiện:
  - **Encryption at rest** với KMS.
  - **RBAC** hạn chế.
  - **Mount dạng file** thay vì biến môi trường (biến môi trường dễ lọt vào log, crash dump, `/proc`).
  - **External Secrets / Secrets Store CSI**: nguồn sự thật ở secret manager có audit và xoay vòng.
- Lưu trong Git (GitOps) thì dùng **Sealed Secrets** hoặc **SOPS**.

## 3. Lỡ push secret lên main thì làm gì?

1. **Thu hồi và xoay vòng ngay**: bot quét GitHub công khai trong vài phút.
2. Kiểm **log truy cập** xem key đã bị dùng chưa.
3. Xoá khỏi lịch sử bằng `git filter-repo` hoặc BFG, force push, mọi người clone lại; fork, cache, PR cũ vẫn có thể giữ bản sao, nên **bước 1 mới quan trọng**.
4. Phòng ngừa: **secret scanning + push protection**, pre-commit `gitleaks`.

## Câu hỏi nối tiếp

- **Xoay password DB không downtime?** Hai credential hợp lệ cùng lúc, hoặc dynamic secret của Vault.
- **Spring Boot đọc secret mount file?** `spring.config.import=configtree:/etc/secrets/`.
- **Bẫy:** "Xoá commit chứa secret là đủ." Secret đã lộ phải coi là bị lộ và thay mới.

::::deep[Vụ dời tag action và danh tính workload]
Tag của action có thể bị dời sang commit khác: vụ `tj-actions/changed-files` năm 2025 và `aquasecurity/trivy-action` tháng 3/2026, khi 76 trên 77 tag bị dời sang mã đánh cắp secret. Pin theo SHA (kèm Dependabot cập nhật SHA) chặn được kiểu tấn công này. Hướng tốt hơn nữa là bỏ hẳn secret tĩnh: **danh tính workload** (IRSA trên EKS, Workload Identity trên GKE) cho pod lấy credential cloud ngắn hạn theo service account.
::::

::::deep[Chọn kho secret: Vault, secret manager của cloud, Kubernetes Secret hay biến môi trường]
| | Vault / OpenBao | AWS Secrets Manager, GCP Secret Manager, Azure Key Vault | Kubernetes Secret | Biến môi trường, `.env` |
|---|---|---|---|---|
| Xoay vòng tự động | Mạnh, có **dynamic secret** | Có (AWS qua Lambda) | Không | Không |
| Audit | Có | Có (CloudTrail…) | Hạn chế | Không |
| Vận hành | Nặng: HA, unseal | Managed | Có sẵn | Không cần |
| Hợp với | Nhiều môi trường, on-prem | Đã ở trên một cloud | Lớp trung gian tới pod | Dev local |

**Dynamic secret**: Vault sinh tài khoản DB riêng cho từng lần xin, TTL vài chục phút, hết hạn tự thu hồi; lộ thì thiệt hại ngắn. Ứng dụng xác thực vào kho bằng **danh tính** (service account Kubernetes, IAM role), không bằng một API key khác. Lưu ý giấy phép: HashiCorp chuyển Vault sang BSL từ 2023; cần bản mã nguồn mở thì có **OpenBao** (Linux Foundation).
::::
