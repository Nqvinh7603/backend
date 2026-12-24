---
status: hidden
title: "StatefulSet khác Deployment thế nào? Có nên chạy PostgreSQL trong Kubernetes không?"
level: senior
access: pro
order: 600
subtopic: kubernetes
tags: [kubernetes, statefulset, postgresql, storage]
posts: [kubernetes-cho-backend-dev-phan-2, kubernetes-cho-backend-dev]
related: [kubernetes-pod-deployment-service, aws-rds-multi-az-vs-read-replica, kubernetes-service-discovery-dns]
quiz:
  question: "Pod `postgres-0` của StatefulSet bị xoá. Pod mới được tạo ra thế nào?"
  options:
    - "Tên ngẫu nhiên mới, ổ đĩa mới trống, như pod của Deployment"
    - "Tên ngẫu nhiên mới nhưng gắn lại ổ đĩa cũ"
    - "Không tạo lại; StatefulSet chờ người tạo tay"
    - "Vẫn tên `postgres-0`, gắn lại đúng PVC cũ của nó"
  answer: 3
  why: "StatefulSet giữ danh tính: tên cố định theo số thứ tự và mỗi pod một PVC riêng, tạo lại là gắn lại đúng ổ cũ. Deployment thì pod nào cũng như nhau, tên ngẫu nhiên."
  wrong:
    - "Đó là cách của Deployment. StatefulSet giữ tên theo số thứ tự và giữ PVC riêng của từng pod."
    - "Ổ cũ được gắn lại là đúng, nhưng tên cũng giữ nguyên `postgres-0` chứ không ngẫu nhiên."
    - "Controller của StatefulSet tự tạo lại pod bị thiếu, không cần ai tạo tay."
---

## Trả lời ngắn

**Deployment** coi pod như nhau. **StatefulSet** cho mỗi pod **tên cố định** và **ổ đĩa riêng** (PVC). Postgres production: mặc định dùng **managed** (RDS); trong Kubernetes thì qua **operator**.

| | Deployment | StatefulSet |
| --- | --- | --- |
| Tên pod | ngẫu nhiên | `db-0`, `db-1` cố định |
| Ổ đĩa | dùng chung hoặc không có | mỗi pod một PVC |
| Hợp với | API, worker | Kafka, Postgres, Redis cluster |

**3 ý phải nói:**

1. StatefulSet giữ danh tính, không lo backup.
2. Managed DB là mặc định an toàn.
3. Trong Kubernetes thì dùng operator.

## 1. StatefulSet cho thêm gì?

Giống ghế có tên trong lớp: học sinh nghỉ rồi quay lại vẫn ngồi đúng ghế, đúng ngăn bàn của mình.

- **Tên DNS ổn định** qua headless Service: `postgres-0.postgres.db.svc`.
- **`volumeClaimTemplates`**: mỗi pod một PVC, xoá pod không xoá ổ.
- **Thứ tự**: `0` chạy xong mới tới `1`; tắt ngược lại.

## 2. Vì sao StatefulSet chưa đủ cho database?

Nó không biết Postgres là gì. Ai lo **failover** (chuyển primary), **backup** liên tục, khôi phục tới một thời điểm, nâng phiên bản? Tự viết là tự gánh trực đêm.

## 3. Chọn thế nào?

| Tình huống | Chọn |
| --- | --- |
| Trên cloud, team nhỏ | RDS / Cloud SQL |
| On-premise, có người hiểu Postgres | operator (CloudNativePG) |
| Môi trường dev, test | StatefulSet đơn giản là đủ |

## Câu hỏi nối tiếp

- **Xoá StatefulSet thì PVC còn không?** Mặc định còn; phải xoá riêng.
- **Node chết, pod `db-0` có sang node khác ngay?** Không. Pod kẹt `Terminating`: StatefulSet không tạo bản thứ hai khi chưa chắc bản cũ đã dừng (tránh hai Postgres ghi cùng ổ). Phải xoá node hoặc force delete pod khi chắc node đã tắt.
- **Bẫy:** "Dùng StatefulSet là có high availability." Ba pod Postgres không tự sao chép dữ liệu cho nhau nếu không có replication.
