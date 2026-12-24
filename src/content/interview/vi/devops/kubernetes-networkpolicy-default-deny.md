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

Mặc định mọi pod trong cluster **gọi được nhau**. **NetworkPolicy** là firewall theo nhãn pod và namespace. Cách làm chuẩn: **chặn hết** trong namespace, rồi mở từng đường cần. CNI (Calico, Cilium) phải hỗ trợ.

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

## 1. Chỉ `api` vào Postgres

Như toà nhà: khoá mọi phòng, phát thẻ từ cho đúng người vào đúng phòng.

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

## 2. Lưu ý gì?

- Có policy chọn pod thì chỉ traffic được cho phép mới vào; các policy cộng dồn.
- Chặn egress thì nhớ mở cổng 53 tới CoreDNS.
- `podSelector` và `namespaceSelector` trong **cùng một mục** `from` là VÀ; tách thành hai mục (hai dấu `-`) là HOẶC, mở rộng hơn ý định.
- Thử bằng pod tạm: `kubectl run t --rm -it --image=nicolaka/netshoot -- nc -zv postgres 5432`.

## Câu hỏi nối tiếp

- **Quyền gọi API Kubernetes?** Đó là RBAC, khác NetworkPolicy; xem [Namespace, RBAC và ServiceAccount](https://steelreed.com/interview/devops/kubernetes-namespace-rbac-serviceaccount/).
- **Lọc theo đường dẫn HTTP?** NetworkPolicy chỉ ở tầng IP và cổng; cần Cilium hoặc service mesh.
- **Bẫy:** chặn egress mà quên DNS: app báo "unknown host" và ai cũng tưởng CoreDNS hỏng.
