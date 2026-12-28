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

Deployment coi pod như nhau. StatefulSet cho mỗi pod tên cố định và ổ đĩa riêng. Postgres production nên dùng bản managed như RDS.

| | Deployment | StatefulSet |
| --- | --- | --- |
| Tên pod | ngẫu nhiên | `db-0`, `db-1` cố định |
| Ổ đĩa | dùng chung hoặc không có | mỗi pod một PVC |
| Hợp với | API, worker | Kafka, Postgres, Redis cluster |

**3 ý phải nói:**

1. StatefulSet giữ danh tính, không lo backup.
2. Managed DB là mặc định an toàn.
3. Trong Kubernetes thì dùng operator.

## 1. StatefulSet giữ tên pod và PVC

Xoá `postgres-0`, pod mới vẫn tên đó và gắn lại đúng ổ cũ, dữ liệu còn nguyên. Được vậy là nhờ `volumeClaimTemplates`: mỗi pod có một PVC riêng, xoá pod không xoá PVC.

Headless Service cho nó địa chỉ cố định, ví dụ `postgres-0.postgres.db.svc`, để các pod tìm được nhau. Pod cũng lên theo thứ tự: `0` ready rồi mới tới `1`, tắt thì ngược lại.

## 2. StatefulSet không lo failover và backup

StatefulSet chỉ biết dựng lại pod. Nó không biết Postgres là gì, nên việc đưa replica lên làm primary, backup liên tục, khôi phục về một thời điểm hay nâng phiên bản đều chưa ai lo. Tự viết thì team phải trực khi nó hỏng.

## 3. Chọn managed database hay operator

Trên cloud, nhất là team nhỏ, chọn RDS hoặc Cloud SQL: tốn tiền hơn nhưng failover và backup có người lo. On-premise và có người hiểu Postgres thì dùng operator như CloudNativePG để tự động hoá các việc ở mục 2. Dev, test thì một StatefulSet đơn giản là đủ.

## Câu hỏi nối tiếp

- **Xoá StatefulSet thì PVC còn không?** Mặc định còn, phải xoá riêng.
- **Node chết, `db-0` có sang node khác ngay không?** Không, pod kẹt `Terminating`, vì StatefulSet tránh để hai Postgres ghi cùng ổ. Chắc chắn node đã tắt thì xoá node hoặc force delete pod.
- **Bẫy:** Tăng `replicas: 3` rồi tưởng đã có high availability. Chưa cấu hình replication thì đó là ba database rời nhau, mỗi cái một dữ liệu.
