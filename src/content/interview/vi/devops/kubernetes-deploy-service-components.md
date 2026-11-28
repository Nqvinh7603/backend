---
title: "Để triển khai một service lên Kubernetes cần những thành phần nào, và mỗi thành phần để làm gì?"
level: mid
access: pro
order: 75
tags: [kubernetes, deployment, manifest]
posts: [kubernetes-cho-backend-dev]
related: [kubernetes-pod-deployment-service, kubernetes-readiness-liveness-probes, kubernetes-requests-limits-jvm-hpa, secrets-management-ci-kubernetes]
---

## Trả lời ngắn

Tối thiểu cần **Deployment** (chạy N pod từ image, rolling update) và **Service** (tên DNS ổn định trước các pod). Đưa ra ngoài thì thêm **Ingress** hoặc **Gateway API** (`HTTPRoute`). Cấu hình tách khỏi image bằng **ConfigMap** và **Secret**. Để chạy ổn định ở production cần thêm: **probe**, **requests/limits**, **HPA** (tự scale), **PodDisruptionBudget** (không mất hết pod khi bảo trì node), **ServiceAccount** quyền tối thiểu và **NetworkPolicy**.

## 1. Mỗi thành phần trả lời câu hỏi gì?

| Thành phần | Trả lời câu hỏi |
|---|---|
| Namespace | Service thuộc đội/môi trường nào, quota bao nhiêu |
| Deployment | Chạy image nào, bao nhiêu bản, cập nhật ra sao |
| Service | Gọi service này bằng tên gì |
| Ingress / HTTPRoute | Request ngoài theo host/path nào vào đây, TLS ở đâu |
| ConfigMap / Secret | Cấu hình và mật khẩu lấy từ đâu |
| HPA | Bao giờ tăng giảm số pod |
| PodDisruptionBudget | Lúc drain node được tắt tối đa mấy pod |
| ServiceAccount, NetworkPolicy | Pod được gọi API nào, ai được gọi tới pod |

## 2. Phần Deployment quan trọng nhất trông thế nào?

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: order, namespace: shop }
spec:
  replicas: 3
  selector: { matchLabels: { app: order } }
  template:
    metadata: { labels: { app: order } }
    spec:
      containers:
        - name: app
          image: ghcr.io/acme/order:1.4.0          # tag bất biến, không dùng latest
          ports: [{ containerPort: 8080 }]
          envFrom: [{ configMapRef: { name: order-config } }, { secretRef: { name: order-db } }]
          resources:
            requests: { cpu: 500m, memory: 768Mi }
            limits: { memory: 768Mi }
          readinessProbe: { httpGet: { path: /actuator/health/readiness, port: 8080 } }
          livenessProbe:  { httpGet: { path: /actuator/health/liveness, port: 8080 } }
```

## 3. Thiếu thành phần nào thì hỏng gì?

- **Không readiness probe**: pod nhận traffic khi app chưa khởi động xong, mỗi lần deploy lỗi 502.
- **Không requests**: scheduler xếp pod lung tung, HPA theo CPU không tính được.
- **Không PDB**: drain node có thể tắt cùng lúc mọi pod của service.
- **Secret ghi thẳng trong YAML trên Git**: base64 không phải mã hoá; dùng External Secrets, Sealed Secrets hoặc secret manager của cloud.

## Tóm tắt

- Tối thiểu: Deployment + Service; ra ngoài thêm Ingress/Gateway.
- Config và secret tách khỏi image.
- Production: probe, requests/limits, HPA, PDB.
- Bảo mật: ServiceAccount quyền tối thiểu, NetworkPolicy.

## Câu hỏi nối tiếp

- **Quản lý nhiều môi trường thế nào?** Helm chart hoặc Kustomize overlay; deploy bằng GitOps (Argo CD, Flux) để cluster luôn khớp Git.
- **Đổi ConfigMap thì pod có nhận không?** Biến môi trường thì không, phải rollout lại; mount thành file thì cập nhật sau một lúc nhưng app phải tự đọc lại.
- **Bẫy:** "`kubectl apply` thành công là deploy xong." Phải chờ `kubectl rollout status` và xem readiness; apply chỉ ghi spec mong muốn.

::::deep[Ba mảnh còn lại: Service, HTTPRoute, PDB và HPA]
```yaml
apiVersion: v1
kind: Service
metadata: { name: order, namespace: shop }
spec: { selector: { app: order }, ports: [{ port: 80, targetPort: 8080 }] }
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: { name: order, namespace: shop }
spec:
  parentRefs: [{ name: public-gw, namespace: infra }]
  hostnames: ["api.shop.vn"]
  rules: [{ matches: [{ path: { type: PathPrefix, value: /orders } }],
            backendRefs: [{ name: order, port: 80 }] }]
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: order, namespace: shop }
spec: { minAvailable: 2, selector: { matchLabels: { app: order } } }
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata: { name: order, namespace: shop }
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: order }
  minReplicas: 3
  maxReplicas: 10
  metrics: [{ type: Resource, resource: { name: cpu, target: { type: Utilization, averageUtilization: 70 } } }]
```

Spring Boot tự bật endpoint `/actuator/health/liveness` và `/readiness` khi phát hiện đang chạy trên Kubernetes. Khi có HPA, bỏ `replicas` khỏi Deployment trong Git, nếu không mỗi lần apply sẽ đặt lại số pod HPA đã chọn.
::::
