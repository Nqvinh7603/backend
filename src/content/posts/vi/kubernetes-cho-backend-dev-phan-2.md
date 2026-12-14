---
title: "Kubernetes cho dev backend phần 2: ConfigMap, Secret, Ingress, HPA"
description: "Phần tiếp của bài Kubernetes cho backend dev: nạp cấu hình bằng ConfigMap và Secret (env hay file, đổi config có restart pod không), đưa nhiều API ra ngoài qua Ingress hoặc Gateway API, và cho HPA tự thêm bớt pod Spring Boot theo đúng metric."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [kubernetes, configmap, secret, ingress, hpa]
---

:::summary
```mermaid
flowchart TD
  C["Client"] --> I["Ingress / Gateway"]
  I --> S["Service"]
  S --> P["Pod Spring Boot"]
  CM["ConfigMap + Secret"] --> P
  H["HPA"] -->|"thêm bớt pod"| P
```

- **ConfigMap** giữ cấu hình, **Secret** giữ mật khẩu; Secret chỉ là base64, không phải mã hoá.
- Nạp qua **env** thì đổi config phải rollout lại; nạp qua **file** thì tự cập nhật sau khoảng một phút.
- **Ingress** là một cửa vào HTTP chung cho nhiều Service, chia theo host và path; cần cài controller.
- **HPA** tính `ceil(số pod × hiện tại / mục tiêu)`; CPU tính theo % request.
- Scale xuống chờ 5 phút; đợt tăng đột ngột vẫn cần `minReplicas` đủ lớn.

**Đọc tiếp nếu:** bạn đã chạy được pod (xem [phần 1](/posts/kubernetes-cho-backend-dev)) và giờ cần cấu hình, mở ra Internet, tự co giãn.
:::

## 1. Vấn đề

Đổi `DB_POOL_SIZE` trong ConfigMap từ 10 lên 20, `kubectl apply` báo thành công. Một giờ sau pool vẫn 10. Cùng tuần, hoá đơn cloud có 10 load balancer cho 10 API, và HPA thêm 8 pod mỗi lần deploy.

## 2. Ý chính

Phần 1 dựng được pod và Service. Phần này trả lời ba câu: **cấu hình vào pod thế nào**, **request từ Internet vào thế nào**, **khi nào thêm pod**. Giống mở một cửa hàng: bảng giá treo tường (ConfigMap), két tiền (Secret), một cửa chính có lễ tân (Ingress), và quản lý gọi thêm nhân viên khi hàng dài (HPA).

### 2.1 Cấu hình vào pod bằng đường nào?

| Cách nạp | Đổi config thì | Hợp với |
| --- | --- | --- |
| `env` / `envFrom` | phải rollout lại pod | giá trị ít đổi |
| volume (file) | file tự đổi sau ~1 phút | cert, file cấu hình, Secret |
| volume có `subPath` | không bao giờ đổi | tránh |

File mount tự đổi, nhưng app phải đọc lại: Spring nạp `configtree` một lần lúc khởi động, không có cơ chế reload thì vẫn phải rollout pod. Kubernetes **không restart pod** khi ConfigMap đổi. Helm, Kustomize đặt hash của config vào annotation để mỗi lần đổi là một rollout. Secret cần **RBAC** chặt và **mã hoá etcd**; tốt hơn là đồng bộ từ Vault hay AWS Secrets Manager.

### 2.2 Mở nhiều API ra ngoài thế nào?

`LoadBalancer` cho mỗi Service là mỗi cái một load balancer tính tiền. Với API HTTP, dùng **một Ingress** (hoặc **Gateway API**, bản kế nhiệm đã GA) chia theo `host` và `path`, giữ TLS ở một chỗ, các Service để `ClusterIP`. Object Ingress chỉ là luật; phải có **controller** đọc nó. ingress-nginx của cộng đồng đã ngừng bảo trì từ 03/2026.

### 2.3 HPA thêm pod theo gì?

| Dùng khi | Không dùng khi |
| --- | --- |
| API tải lên xuống theo giờ, có `requests` CPU | nút cổ chai là database |
| worker đọc queue (scale theo lag với KEDA) | scale theo memory JVM |
| tải tăng dần trong vài phút | đợt tăng trong 10 giây (flash sale) |

## 3. Trong Java

Spring Boot đọc Secret dạng file bằng `configtree`: mỗi file là một property, tên file là tên key.

```yaml
# Deployment: mount Secret thành file
volumes:
  - name: db
    secret: { secretName: order-db }      # key: spring.datasource.password
containers:
  - name: app
    volumeMounts: [{ name: db, mountPath: /etc/secrets, readOnly: true }]
    env:
      - name: SPRING_CONFIG_IMPORT
        value: "optional:configtree:/etc/secrets/"
      - name: DB_POOL_SIZE                 # env: đổi phải rollout lại
        valueFrom: { configMapKeyRef: { name: order-config, key: pool-size } }
# trong app: @Value("${spring.datasource.password}") đọc từ file
```

Ngôn ngữ khác: Go, Node.js đọc biến môi trường hoặc file như nhau; bài toán reload giống hệt.

## 4. Làm việc với AI

**Giao cho AI:** viết manifest Ingress/HTTPRoute, HPA và phần mount ConfigMap, Secret.

**Tự kiểm:**

- [ ] Không có Secret YAML nào được commit vào Git.
- [ ] Không dùng `subPath` cho file cần tự cập nhật.
- [ ] Container có `requests` CPU, HPA có `minReplicas` đủ tải nền.
- [ ] Service sau Ingress là `ClusterIP`, không phải `LoadBalancer`.
- [ ] Có controller cho Ingress (hoặc Gateway) và nó còn được bảo trì.

## 5. Bài tập

### Bài 1: HPA dao động

AI cấu hình HPA mục tiêu CPU 50%, request CPU 200m, ghi chú "nhạy để chịu được tải". Mỗi lần deploy số pod nhảy từ 3 lên 10 rồi về 3. Nguyên nhân và cách sửa?

::::deep[Lời giải Bài 1]
- JVM khởi động tốn CPU, request 200m quá thấp nên % CPU vọt lên vài trăm phần trăm, HPA tính ra nhiều pod.
- Sửa: đặt request theo mức CPU ổn định thật, mục tiêu 60–70%; giữ `scaleDown` stabilization 300 giây; có `startupProbe` để pod chưa sẵn sàng không nhận tải.
- Nếu API chờ I/O nhiều, scale theo request/giây mỗi pod thay vì CPU.
::::

## Tóm tắt

- ConfigMap cho cấu hình, Secret cho mật khẩu; Secret chỉ là base64.
- Env đọc một lần lúc start; đổi config thì chủ động rollout.
- Nhiều API HTTP: một Ingress hoặc Gateway, Service để ClusterIP.
- HPA tính theo % request; không request thì không scale theo CPU.
- HPA không cứu được đợt tăng đột ngột: giữ `minReplicas`, scale theo lịch.

Đọc thêm: [Kubernetes cho backend dev (phần 1)](/posts/kubernetes-cho-backend-dev).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| ConfigMap | /kənˈfɪɡ mæp/ | object chứa cấu hình | "Non-secret settings live in a ConfigMap." |
| rollout | /ˈroʊl.aʊt/ | đợt thay pod | "Changing a ConfigMap doesn't trigger a rollout by itself." |
| ingress controller | /ˈɪn.ɡres kənˈtroʊ.lɚ/ | phần mềm thực thi luật Ingress | "An Ingress does nothing without a controller." |
| autoscaler | /ˈɔː.t̬oʊ.skeɪ.lɚ/ | bộ tự co giãn | "The autoscaler measures CPU against requests." |
| stabilization window | /ˌsteɪ.bəl.əˈzeɪ.ʃən ˈwɪn.doʊ/ | thời gian chờ trước khi scale | "A five-minute stabilization window stops the flapping." |
| burst | /bɝːst/ | đợt tăng tải đột ngột | "The HPA is too slow for a ten-second burst." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
