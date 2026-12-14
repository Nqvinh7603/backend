---
title: "Kubernetes cho backend dev: kiến trúc, Pod, Service, ConfigMap, autoscaling và debug pod lỗi"
description: "Kubernetes chạy theo trạng thái mong muốn và vòng reconcile, control plane và node gồm những gì, Pod, Deployment, StatefulSet, Job khác nhau ra sao, Service ClusterIP/NodePort/LoadBalancer, Ingress và Gateway API, ConfigMap và Secret, requests/limits với QoS, HPA tính số pod thế nào, và checklist debug Pending, ImagePullBackOff, CrashLoopBackOff, OOMKilled."
date: 2026-11-19
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [kubernetes, pod, service, hpa, configmap, debugging]
---

:::summary
```mermaid
flowchart LR
  U["kubectl apply"] --> API["API server + etcd"]
  API --> CM["Controller: đủ N pod"]
  API --> S["Scheduler: chọn node"]
  S --> K["kubelet chạy container"]
  C["Client"] --> I["Ingress / Gateway"] --> SV["Service"] --> P["Pod ready"]
```

- Kubernetes chạy theo **trạng thái mong muốn**: khai báo YAML, controller liên tục kéo thực tế về cho khớp.
- Pod có IP **tạm thời**; Deployment giữ số pod, Service cho địa chỉ ổn định tới pod **ready**.
- `requests` để xếp lịch và cho HPA; vượt memory `limits` bị OOMKilled (exit 137), vượt CPU bị throttle.
- Secret chỉ là base64; ConfigMap qua biến môi trường không tự cập nhật.
- Debug: `describe` (xem Events) và `logs --previous`, không chỉ `get pods`.

**Đọc tiếp nếu:** pod của bạn kẹt `CrashLoopBackOff` mà log trống trơn.
:::

::::sheet
### Trạng thái mong muốn
Bạn **khai báo** trạng thái muốn có bằng YAML; các controller liên tục so với thực tế và làm từng bước cho khớp. Node chết lúc nửa đêm, controller tự tạo pod bù.

```mermaid
flowchart TD
  Y["YAML trong Git"] -->|"kubectl apply"| A["API server lưu vào etcd"]
  A --> C["Controller so mong muốn với thực tế"]
  C -->|"thiếu pod"| P["Tạo pod mới"]
  P --> C
```

### Ai làm gì trong cluster
Mọi thứ đi qua **API server** và được lưu trong etcd; các thành phần khác chỉ theo dõi API server và phản ứng.

| Thành phần | Việc |
| --- | --- |
| API server | Cửa duy nhất đọc ghi, RBAC |
| etcd | Lưu toàn bộ trạng thái, Raft |
| Scheduler | Chọn node theo requests, taint |
| kubelet (mỗi node) | Chạy container, probe, báo trạng thái |

### Pod và các workload
**Pod** có IP riêng nhưng **tạm thời**: chết là có pod mới, IP mới. Gần như không tạo pod trực tiếp mà qua workload.

- **Deployment**: API không trạng thái, rolling update
- **StatefulSet**: `kafka-0`, `kafka-1`, mỗi pod một ổ
- **DaemonSet**: đúng một pod mỗi node, agent log
- **Job, CronJob**: migration, batch chạy xong là thôi

### Service và đường vào
**Service** cho một tên và IP ổn định, chỉ chia tải tới pod **ready**. Một Ingress hoặc Gateway API làm cửa vào chung, routing theo host và path.

```mermaid
flowchart TD
  I["Internet"] --> G["Ingress hoặc Gateway API"]
  G -->|"host, path"| S["Service ClusterIP"]
  S --> P1["Pod ready"]
  S --> P2["Pod ready"]
```

### requests, limits và HPA
**requests** để xếp lịch và làm mẫu số cho HPA; **limits** là giới hạn cứng. HPA: `desired = ceil(hiện tại × metric / mục tiêu)`.

| | Dùng cho | Vượt thì |
| --- | --- | --- |
| `requests` | Xếp lịch, HPA tính % CPU | Không bị phạt |
| Memory `limits` | RAM tối đa | `OOMKilled`, exit 137 |
| CPU `limits` | CPU tối đa | Bị throttle, p99 tăng |

### Debug pod lỗi
Đi đúng thứ tự: `get` → `describe` (xem **Events**) → `logs --previous` → `exec`. Mỗi trạng thái có nhóm nguyên nhân quen thuộc.

- `Pending`: không node nào đủ requests
- `ImagePullBackOff`: sai tag, thiếu `imagePullSecrets`
- `CrashLoopBackOff`: lỗi cấu hình, liveness giết oan
- `0/1 READY`: readiness sai path hoặc port

### Ghi nhớ
- Không bao giờ lưu IP của pod; gọi qua Service.
- Secret chỉ là base64, không phải mã hoá.
- Biến môi trường từ ConfigMap không tự cập nhật.
- Spring Boot khởi động chậm: dùng `startupProbe`.
### Điểm phỏng vấn
- Deployment khác Service? → Deployment giữ số pod; Service cho địa chỉ ổn định.
- requests khác limits? → requests để xếp lịch, limits là giới hạn cứng.
- Pod CrashLoopBackOff, điều tra thế nào? → `describe` xem Events, `logs --previous`, exit code.
### Lỗi thường gặp
- Chỉ nhìn `kubectl get pods`; lý do thật nằm trong Events và log cũ.
- Không đặt `requests`: xếp lịch không có căn cứ, HPA theo CPU không chạy.
- Service không có endpoint vì `selector` lệch `labels` của pod.
::::

## 1. Vấn đề

Spring Boot mất 40 giây để khởi động. Liveness probe kiểm từ giây 10, fail 3 lần là restart. Pod kẹt `CrashLoopBackOff` mãi, trong khi `kubectl get pods` chỉ báo "đang restart".

## 2. Ý chính

Docker chạy container trên một máy. **Kubernetes** vận hành container trên nhiều máy theo kiểu máy điều hoà: bạn đặt "3 pod", **controller** tự đo và sửa tới khi đủ 3. Node chết lúc nửa đêm thì pod được tạo lại ở node khác. Mọi thứ đi qua **API server**, lưu trong **etcd**; **scheduler** chọn node, **kubelet** trên node chạy container.

### 2.1 Chọn workload nào?

**Pod** là một hoặc vài container chung IP. Pod chết thì có Pod **mới**, IP mới, nên đừng lưu IP pod.

| Loại | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **Deployment** | API, worker không trạng thái | cần tên và ổ đĩa cố định |
| **StatefulSet** | Kafka, database: `kafka-0`, mỗi pod một ổ | service stateless |
| **DaemonSet** | agent log, monitoring: một pod mỗi node | app nghiệp vụ |
| **Job / CronJob** | migration, batch chạy xong là thôi | service chạy mãi |

### 2.2 Request đi vào pod thế nào?

**Service** cho một tên DNS và IP ảo ổn định tới các pod khớp `selector` **và đang ready**. `ClusterIP` (mặc định) chỉ gọi được trong cluster; `LoadBalancer` xin cloud một load balancer. **Ingress** hoặc **Gateway API** route HTTP theo host, path cho nhiều service qua một cửa. "Service không có endpoint" gần như luôn do `selector` lệch `labels`, hoặc mọi pod fail readiness.

### 2.3 requests, limits và autoscale

- **requests**: phần node giữ chỗ; scheduler dựa vào đó, HPA lấy làm mẫu số.
- **limits**: giới hạn cứng. Vượt memory thì bị giết (`OOMKilled`, exit 137); vượt CPU thì bị **throttle**, p99 tăng.
- **HPA**: `desired = ceil(current × metric / target)`. CPU tính theo % **requests**; không đặt requests thì HPA theo CPU không chạy.
- **Secret** chỉ là base64. Bảo vệ thật ở RBAC, mã hoá etcd, kho secret ngoài.

## 3. Manifest mẫu

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: order-service }
spec:
  replicas: 3
  selector: { matchLabels: { app: order-service } }   # phải khớp labels bên dưới
  template:
    metadata: { labels: { app: order-service } }
    spec:
      containers:
        - name: app
          image: registry.local/order-service:1.4.2     # tag cố định, không :latest
          ports: [{ containerPort: 8080 }]
          env: [{ name: JAVA_TOOL_OPTIONS, value: "-XX:MaxRAMPercentage=75" }]
          resources:
            requests: { cpu: 500m, memory: 768Mi }
            limits: { memory: 768Mi }                   # vượt là OOMKilled
          startupProbe:   { httpGet: { path: /actuator/health/liveness, port: 8080 }, failureThreshold: 30, periodSeconds: 2 }
          livenessProbe:  { httpGet: { path: /actuator/health/liveness, port: 8080 } }
          readinessProbe: { httpGet: { path: /actuator/health/readiness, port: 8080 } }
```

`startupProbe` cho 60 giây để khởi động; liveness chỉ chạy sau khi startup qua. Đổi ConfigMap không làm pod restart; Helm, Kustomize đặt hash vào annotation để mỗi lần đổi là một rollout.

::::deep[Debug pod lỗi: triệu chứng và lệnh]
| Triệu chứng | Nguyên nhân hay gặp | Xem ở đâu |
| --- | --- | --- |
| `Pending` | không node nào đủ requests | Events `FailedScheduling` |
| `ImagePullBackOff` | sai tag, thiếu `imagePullSecrets` | Events |
| `CrashLoopBackOff` | lỗi cấu hình, liveness giết oan | `logs --previous`, exit code |
| `OOMKilled` (137) | heap + ngoài heap > limit | `describe` → Last State |
| `0/1 READY` | readiness sai path/port | Events |

```bash
kubectl describe pod <pod> -n shop        # Events ở cuối: lý do thật
kubectl logs <pod> -n shop --previous     # log của lần vừa chết
kubectl get endpointslices -l kubernetes.io/service-name=order-service -n shop
kubectl port-forward svc/order-service 8080:80 -n shop
kubectl rollout undo deploy/order-service -n shop
```

Exit code: `1` lỗi app, `137` = SIGKILL (OOM, hoặc không dừng kịp trong grace period), `143` = SIGTERM (dừng bình thường).
::::

## 4. Làm việc với AI

**Giao cho AI:** viết manifest, Helm chart, đọc output `describe` dài.

**Tự kiểm:**

- [ ] `selector` của Service khớp `labels` của pod template.
- [ ] Có `requests` CPU và memory; memory limit đủ cho heap + ngoài heap.
- [ ] App khởi động chậm có `startupProbe`; liveness không kiểm DB.
- [ ] Image có tag cố định, Secret không commit vào Git.

## 5. Bài tập

### Bài 1: HPA chạy bao nhiêu pod?

AI cấu hình: 4 pod, request CPU 500m, HPA mục tiêu 70%, `minReplicas: 2`, `maxReplicas: 20`, và ghi "đủ cho mọi đợt tăng tải". Tính số pod khi CPU trung bình mỗi pod là 450m, 370m, 2000m. Câu "đủ cho mọi đợt" có đúng không?

::::deep[Lời giải Bài 1]
- **450m** = 90% → `ceil(4 × 90/70)` = **6**.
- **370m** = 74% → lệch dưới 10% (tolerance mặc định), giữ **4**.
- **2000m** = 400% → 23, kẹp **20**. Con số 400% cho thấy requests đặt quá thấp so với tải thật.
- Không đúng: HPA phản ứng sau metrics vài chục giây, pod JVM mất thêm hàng chục giây để ready. Giữ `minReplicas` đủ tải nền, scale trước giờ cao điểm. Worker đọc hàng đợi thì scale theo lag (KEDA) hợp hơn CPU.
::::

### Bài 2: Service không trả lời

Pod `payment-service` `Running 1/1`, nhưng gọi `http://payment-service/actuator/health` từ pod khác bị `Connection refused`. Kiểm theo thứ tự nào?

::::deep[Lời giải Bài 2]
1. `kubectl get endpointslices -l kubernetes.io/service-name=payment-service`: rỗng → `selector` lệch `labels` hoặc pod chưa ready.
2. Có endpoint mà vẫn refused → `targetPort` khác port app nghe, hoặc app chỉ nghe `127.0.0.1`.
3. `kubectl port-forward pod/<pod> 8080:8080`: gọi được thì lỗi ở Service, không được thì lỗi ở app.
4. Khác namespace thì gọi `payment-service.<namespace>`. NetworkPolicy chặn thường ra timeout, không phải refused.
::::

## Tóm tắt

- Khai báo trạng thái mong muốn; controller tự sửa thực tế cho khớp.
- Pod tạm thời; Service trỏ tới pod ready qua `selector`.
- `requests` cho scheduler và HPA; vượt memory limit là OOMKilled 137.
- App khởi động chậm cần `startupProbe`.
- Debug bằng Events và `logs --previous`.

Đọc thêm: [Chiến lược deploy](/posts/chien-luoc-deploy-rolling-blue-green-canary).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| desired state | /dɪˈzaɪrd steɪt/ | trạng thái mong muốn | "Controllers keep reconciling the actual state towards the desired state." |
| reconcile | /ˈrek.ən.saɪl/ | đối chiếu và sửa cho khớp | "The ReplicaSet controller reconciles the pod count every time something changes." |
| control plane | /kənˈtroʊl pleɪn/ | phần điều khiển cluster | "etcd is the source of truth for the control plane." |
| scheduler | /ˈskedʒ.uː.lɚ/ | bộ xếp lịch | "The scheduler places pods based on their resource requests." |
| ClusterIP | /ˈklʌs.tɚ aɪ piː/ | IP ảo nội bộ của Service | "Internal services only need a ClusterIP." |
| ingress | /ˈɪn.ɡres/ | cửa vào HTTP | "We expose ten services through one ingress and one load balancer." |
| resource requests | /ˈriː.sɔːrs rɪˈkwests/ | tài nguyên giữ chỗ | "CPU utilization in the HPA is measured against requests." |
| throttling | /ˈθrɑː.t̬əl.ɪŋ/ | bị bóp CPU | "CPU throttling explained the p99 spikes." |
| eviction | /ɪˈvɪk.ʃən/ | bị đuổi khỏi node | "BestEffort pods are evicted first under memory pressure." |
| crash loop | /kræʃ luːp/ | khởi động rồi chết lặp lại | "The pod was in a crash loop because the liveness probe started too early." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
