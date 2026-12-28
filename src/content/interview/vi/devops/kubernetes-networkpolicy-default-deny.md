---
title: "NetworkPolicy là gì? Làm sao chỉ cho service `api` gọi được database trong cluster?"
level: mid
access: pro
order: 640
subtopic: k8s-ops
tags: [kubernetes, network-policy, security]
posts: [kubernetes-cho-backend-dev-phan-2]
related: [kubernetes-namespace-rbac-serviceaccount, kubernetes-service-discovery-dns, kubernetes-pdb-node-drain]
quiz:
  question: "Bạn tạo NetworkPolicy chỉ cho pod `api` vào Postgres cổng 5432, nhưng pod khác vẫn kết nối được. Lý do hay gặp nhất?"
  options:
    - "Postgres không hỗ trợ NetworkPolicy"
    - "Phải khởi động lại toàn bộ node"
    - "NetworkPolicy chỉ áp dụng cho Service, không cho pod"
    - "CNI của cluster không thực thi NetworkPolicy"
  answer: 3
  why: "NetworkPolicy chỉ là khai báo; CNI như Calico hay Cilium mới thực thi. CNI không hỗ trợ (ví dụ Flannel thuần) thì policy tạo được nhưng không có tác dụng."
  wrong:
    - "NetworkPolicy do tầng mạng của cluster thực thi. App chạy trong pod không cần hỗ trợ gì."
    - "CNI có hỗ trợ thì policy có hiệu lực ngay khi tạo, không cần restart node."
    - "Ngược lại: NetworkPolicy chọn pod bằng `podSelector`, không gắn vào Service."
---

## Trả lời ngắn

Mặc định mọi pod trong cluster gọi được nhau. NetworkPolicy là firewall theo nhãn pod và namespace. Chặn hết trong namespace, rồi mở từng đường cần. CNI (Calico, Cilium) phải hỗ trợ.

| Policy | Ý nghĩa |
|---|---|
| `podSelector: {}`, `Ingress`, không rule | chặn mọi traffic vào |
| `from: podSelector app=api` | chỉ pod `api` cùng namespace |
| `from: namespaceSelector` | pod từ namespace khác |
| `policyTypes: [Egress]` | chặn đường ra, nhớ mở DNS |

**3 ý phải nói:**

1. Mặc định mở hết.
2. Chặn hết rồi mở từng đường.
3. CNI phải thực thi.

## 1. Chỉ cho pod `api` kết nối tới Postgres

Khi chưa có policy, pod nào trong cluster cũng mở được kết nối tới Postgres, chỉ còn mật khẩu cản lại. Policy này chọn pod `postgres` và chỉ nhận kết nối từ pod `api` cùng namespace:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: postgres-from-api, namespace: shop }
spec:
  podSelector: { matchLabels: { app: postgres } }
  policyTypes: [Ingress]
  ingress:
    - from:
        - podSelector: { matchLabels: { app: api } }
      ports:
        - { protocol: TCP, port: 5432 }
```

Pod đã được một policy chọn thì traffic vào nào không được cho phép đều bị chặn. Nhiều policy cùng chọn một pod thì cộng dồn. Các pod khác trong `shop` vẫn mở, nên thêm một policy `podSelector: {}` không rule để chặn cả namespace.

## 2. Kiểm tra CNI có thực thi NetworkPolicy không

`kubectl apply` thành công chỉ nghĩa là khai báo đã được lưu. Chặn thật là việc của CNI: Calico và Cilium có làm, Flannel thuần thì không. Kiểm bằng một pod tạm không mang nhãn `api`:

```bash
kubectl run t -n shop --rm -it --image=nicolaka/netshoot -- nc -zv -w 3 postgres 5432
```

Hết 3 giây không kết nối được là policy đang chạy.

## 3. Kết hợp `podSelector` và `namespaceSelector` trong `from`

`podSelector` và `namespaceSelector` viết chung một mục thì pod phải khớp cả hai. Tách thành hai mục, tức hai dấu `-`, thì khớp một trong hai là vào được. Lúc đó mọi pod của namespace kia đều gọi được Postgres.

## Câu hỏi nối tiếp

- **Quyền gọi API Kubernetes?** Đó là RBAC, khác NetworkPolicy; xem [Namespace, RBAC và ServiceAccount](https://steelreed.com/interview/devops/kubernetes-namespace-rbac-serviceaccount/).
- **Lọc theo đường dẫn HTTP?** NetworkPolicy chỉ ở tầng IP và cổng; cần Cilium hoặc service mesh.
- **Bẫy:** Chặn egress mà quên mở cổng 53 tới CoreDNS thì app báo "unknown host", và cả team đi sửa CoreDNS đang chạy tốt.
