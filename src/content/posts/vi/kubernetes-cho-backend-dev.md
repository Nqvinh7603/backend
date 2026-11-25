---
title: "Kubernetes cho backend dev: kiến trúc, Pod, Service, ConfigMap, autoscaling và debug pod lỗi"
description: "Kubernetes chạy theo trạng thái mong muốn và vòng reconcile, control plane và node gồm những gì, Pod, Deployment, StatefulSet, Job khác nhau ra sao, Service ClusterIP/NodePort/LoadBalancer, Ingress và Gateway API, ConfigMap và Secret, requests/limits với QoS, HPA tính số pod thế nào, và checklist debug Pending, ImagePullBackOff, CrashLoopBackOff, OOMKilled."
date: 2026-11-19
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [kubernetes, pod, service, hpa, configmap, debugging]
---

Backend dev không cần vận hành cluster, nhưng phải đọc được manifest, biết request đi từ Internet vào pod thế nào, và tự debug khi pod không chạy. Phần deploy không mất request nằm ở bài [chiến lược deploy](/posts/chien-luoc-deploy-rolling-blue-green-canary).

:::summary
- Kubernetes chạy theo **trạng thái mong muốn**: khai báo YAML, controller liên tục sửa thực tế cho khớp.
- Control plane (API server, etcd, scheduler, controller manager) quyết định; node có kubelet và kube-proxy.
- Pod có IP **tạm thời**; Deployment giữ số pod, Service cho địa chỉ ổn định tới pod **ready**.
- Ra ngoài cluster: `LoadBalancer` từng service, hoặc Ingress/Gateway API định tuyến theo host và path.
- `requests` để xếp lịch và cho HPA; vượt memory `limits` bị OOMKilled (exit 137), vượt CPU bị throttle.
- Secret chỉ là base64; biến môi trường từ ConfigMap không tự cập nhật.
- Bẫy số 1 khi debug: chỉ nhìn `kubectl get pods`; câu trả lời nằm ở `kubectl describe` (Events) và `kubectl logs --previous`.

**Hình dung:** như máy điều hoà đặt 25 độ: máy tự đo và bật tắt tới khi phòng đúng 25, bạn không ra lệnh "chạy thêm 10 phút".
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  U[kubectl apply] --> API[API server]
  API --> E[(etcd)]
  CM[Controller manager] -->|tạo Pod| API
  S[Scheduler] -->|chọn node| API
  K[kubelet trên node] -->|chạy container| P[Pod]
  API --> K
  C[Client] --> I[Ingress / Gateway] --> SV[Service] --> P
```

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
**Service** cho một tên và IP ổn định, chỉ chia tải tới pod **ready**. Một Ingress hoặc Gateway API làm cửa vào chung, định tuyến theo host và path.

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

## 1. Kubernetes giải quyết gì

**Ý chính:** Docker chạy container trên một máy; Kubernetes vận hành nhiều container trên nhiều máy và tự kéo thực tế về trạng thái bạn khai báo.

| Docker/Compose trên một máy | Kubernetes |
| --- | --- |
| `restart: always` trên một host | Pod chết hoặc node chết đều được tạo lại ở node khác |
| Scale bằng tay | `replicas` và HorizontalPodAutoscaler |
| Gọi nhau qua tên service trong Compose | Service + DNS nội bộ, chỉ trỏ tới pod ready |
| Cập nhật: dừng rồi chạy lại | Rolling update, rollback theo revision |

Production dùng **declarative**: YAML trong Git, `kubectl apply -f` hoặc GitOps (Argo CD, Flux); controller lặp **vòng reconcile** để kéo thực tế về mong muốn.

::::deep[Imperative và vòng reconcile]
- **Imperative** (ra lệnh): `kubectl run`, `kubectl scale`: tiện để thử, nhưng không ai biết cluster đang ở trạng thái do lệnh nào tạo ra.
- Kubernetes còn chia tải, cập nhật dần, cấp cấu hình và tự tăng giảm số bản chạy.
- Không có "lệnh" nào bị mất: node chết lúc nửa đêm thì controller thấy thiếu pod và tạo bù. Trạng thái mong muốn nằm trong API server.
::::

## 2. Kiến trúc: ai làm gì

**Ý chính:** mọi thứ đi qua API server và lưu trong etcd; thành phần khác chỉ theo dõi API server và phản ứng.

| Thành phần | Ở đâu | Việc |
| --- | --- | --- |
| kube-apiserver | control plane | Cửa duy nhất đọc/ghi, RBAC |
| etcd | control plane | Lưu toàn bộ trạng thái (Raft) |
| kube-scheduler | control plane | Chọn node cho pod |
| kube-controller-manager | control plane | Chạy các controller |
| kubelet | mỗi node | Chạy container, probe, báo trạng thái |
| kube-proxy | mỗi node | Luật mạng để IP của Service tới được pod |

`kubectl apply -f deployment.yaml` → lưu vào etcd → controller tạo Pod → scheduler gán node → kubelet chạy container.

::::deep[Chi tiết từng thành phần và đường đi của apply]
- kube-apiserver còn lo xác thực, phân quyền (RBAC). etcd là kho key-value đồng thuận Raft. Node làm việc nặng: kéo image, chạy container, báo trạng thái.
- kube-scheduler chọn node cho pod chưa có node, theo requests, affinity, taint.
- kube-controller-manager chạy các controller: Deployment, ReplicaSet, Node, Job...
- kubelet nhận pod được gán, gọi container runtime (containerd). kube-proxy lập luật iptables/IPVS/nftables.

| Bước | Ai | Làm gì |
| --- | --- | --- |
| 1 | API server | Kiểm tra, lưu Deployment vào etcd |
| 2 | Controller | Deployment tạo ReplicaSet; ReplicaSet tạo đủ Pod (chưa có node) |
| 3 | Scheduler | Gán Pod vào node còn đủ `requests` |
| 4 | kubelet | Kéo image, tạo container, chạy probe; ready thì vào endpoint của Service |
::::

## 3. Workload: Pod, Deployment và các loại khác

**Ý chính:** gần như không tạo Pod trực tiếp; chọn workload theo việc pod có trạng thái hay chạy xong là thôi.

**Pod** là một hoặc vài container chung IP, port, volume. Pod không "hồi sinh": chết là Pod **mới** với IP mới, nên đừng lưu IP của pod.

| Loại | Dùng cho | Đặc điểm |
| --- | --- | --- |
| Deployment | API, worker không trạng thái | pod thay thế được cho nhau |
| StatefulSet | Kafka, database | tên cố định `kafka-0`, `kafka-1`, mỗi pod một ổ |
| DaemonSet | agent log, monitoring | đúng một pod mỗi node |
| Job / CronJob | migration, batch | chạy tới khi xong; `concurrencyPolicy: Forbid` chống chạy chồng |

::::deep[Nhiều container một Pod, ReplicaSet và restartPolicy]
- Deployment: tên pod ngẫu nhiên. StatefulSet (cả ZooKeeper): mỗi pod một PersistentVolumeClaim, khởi động theo thứ tự. CronJob cho job theo lịch.
- Nhiều container trong một Pod chỉ khi chúng gắn chặt với nhau (sidecar proxy, agent đẩy log). Mỗi service một Deployment riêng, không gộp hai service vào một Pod.
- **ReplicaSet** giữ đúng N pod; **Deployment** quản lý các ReplicaSet để rolling update và rollback (`kubectl rollout undo`).

:::til[Pod trong Deployment luôn có restartPolicy Always]{level=junior}
Deployment chỉ chấp nhận `restartPolicy: Always`: container thoát với mã nào cũng được chạy lại. Job dùng `OnFailure` hoặc `Never`, cùng `backoffLimit` để giới hạn số lần thử lại.
:::
::::

## 4. Service, DNS và đường vào từ Internet

**Ý chính:** Service cho một tên và IP ảo ổn định tới các pod khớp `selector` và đang ready; loại Service quyết định ai gọi được.

| Loại | Ai gọi được | Ghi chú |
| --- | --- | --- |
| `ClusterIP` (mặc định) | chỉ trong cluster | DNS `order-service.shop.svc.cluster.local` |
| `NodePort` | ai tới được IP node | cùng port (30000–32767) trên mọi node |
| `LoadBalancer` | Internet | cloud cấp một load balancer L4 riêng |
| Headless (`clusterIP: None`) | trong cluster | DNS trả IP từng pod (`kafka-0.kafka`) |

**Ingress** là luật định tuyến HTTP (host, path, TLS) do một Ingress controller thực thi: một load balancer cho cả chục service. **Gateway API** là thế hệ sau, tách `Gateway` (hạ tầng) khỏi `HTTPRoute` (team service).

"Service không có endpoint" gần như luôn do `selector` lệch `labels` của pod, hoặc mọi pod fail readiness.

::::deep[Manifest: Service, Ingress và HTTPRoute cho cùng một service]
- `ClusterIP`: cùng namespace thì chỉ cần `order-service`. `NodePort` là dải mặc định. `LoadBalancer` có thể ra mạng nội bộ. StatefulSet dùng headless Service để gọi từng pod.
- Ingress controller: Traefik, HAProxy, NGINX của F5, controller của cloud. Gateway API hỗ trợ chia traffic theo trọng số cho canary.
- Dự án ingress-nginx của cộng đồng Kubernetes đã ngừng bảo trì từ 2026, nên dự án mới nên chọn Gateway API hoặc một controller còn được bảo trì.

```yaml
apiVersion: v1
kind: Service
metadata: { name: order-service, namespace: shop }
spec:
  type: ClusterIP
  selector: { app: order-service }        # phải khớp labels trong template của Deployment
  ports: [{ name: http, port: 80, targetPort: 8080 }]
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata: { name: shop, namespace: shop }
spec:
  ingressClassName: traefik
  tls: [{ hosts: [api.shop.vn], secretName: shop-tls }]
  rules:
    - host: api.shop.vn
      http:
        paths:
          - path: /orders
            pathType: Prefix
            backend: { service: { name: order-service, port: { number: 80 } } }
---
# Cùng ý nghĩa bằng Gateway API (Gateway "public" do team hạ tầng tạo sẵn)
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: { name: orders, namespace: shop }
spec:
  parentRefs: [{ name: public, namespace: infra }]
  hostnames: [api.shop.vn]
  rules:
    - matches: [{ path: { type: PathPrefix, value: /orders } }]
      backendRefs:
        - { name: order-service, port: 80, weight: 90 }
        - { name: order-service-canary, port: 80, weight: 10 }
```

kube-proxy không phải proxy theo nghĩa nhận rồi chuyển tiếp request: nó chỉ cài luật NAT trong kernel, nên Service ClusterIP là L4 và không retry, không hiểu HTTP. Chia tải theo connection: client giữ connection lâu (gRPC, HTTP/2, pool keep-alive) có thể dồn hết vào một pod; khi đó cần chia tải phía client hoặc service mesh.
::::

## 5. ConfigMap và Secret

**Ý chính:** tách cấu hình khỏi image để một image chạy mọi môi trường; Secret mặc định chỉ là base64 trong etcd.

| Cách đưa vào pod | Khi ConfigMap đổi |
| --- | --- |
| Biến môi trường (`envFrom`) | Chỉ đọc lúc container khởi động |
| File qua volume | kubelet cập nhật sau một lúc (thường dưới một phút), trừ khi mount bằng `subPath` |

Đổi ConfigMap không làm pod restart; đặt hash của nó vào annotation pod template (Helm, Kustomize làm sẵn) để mỗi lần đổi là một rollout.

:::pitfall[Secret base64 không phải mã hoá]{level=mid}
`echo cGFzc3dvcmQ= | base64 -d` ra ngay `password`. Bảo vệ thật nằm ở RBAC, mã hoá etcd và kho secret bên ngoài; base64 chỉ để chứa được dữ liệu nhị phân.
:::

::::deep[Bảo vệ Secret và cách Spring Boot đọc cấu hình]
- Secret: bật mã hoá etcd lúc nghỉ (encryption at rest), giới hạn RBAC ai được `get secrets`, hoặc lấy từ kho bên ngoài (Vault, AWS Secrets Manager qua External Secrets Operator / CSI driver). Đừng commit Secret YAML vào Git dù đã base64.
- Ai có quyền đọc Secret trong namespace (hoặc đọc được etcd, backup etcd) là có mật khẩu.
- ConfigMap cho cấu hình thường, Secret cho thông tin nhạy cảm.
- Spring Boot đọc được cả hai: biến môi trường `SPRING_DATASOURCE_URL`, hoặc `spring.config.import=configtree:/etc/config/` để mỗi file thành một property.
::::

## 6. Resources, QoS và autoscaling

**Ý chính:** `requests` là phần node giữ chỗ (scheduler xếp, HPA làm mẫu số), `limits` là giới hạn cứng; không đặt `requests` thì HPA theo CPU không chạy.

| Vượt `limits` | Hệ quả |
| --- | --- |
| Memory | Kernel giết process: `OOMKilled`, exit code 137 |
| CPU | Bị **throttle** (CFS quota), p99 tăng vọt; nhiều team chỉ đặt memory limit |

JVM đọc giới hạn cgroup; đặt `-XX:MaxRAMPercentage=75` để chừa chỗ ngoài heap ([JVM trong container](/posts/docker-cho-spring-boot)). Node thiếu RAM thì đuổi theo **QoS class**: `BestEffort` trước, rồi `Burstable`, cuối cùng `Guaranteed`.

**HPA** (Horizontal Pod Autoscaler) tính số pod mong muốn:

```
desired = ceil( currentReplicas × currentMetric / targetMetric )
```

CPU utilization tính theo **requests** (request 500m, dùng 450m là 90%); lệch dưới 10% thì giữ nguyên, scale down chờ 5 phút.

:::tradeoff[Autoscale theo CPU hay theo độ dài hàng đợi]{level=senior}
- **CPU**: có sẵn, hợp API; không hợp service chờ I/O, và JVM khởi động tốn CPU làm HPA tưởng cần thêm pod.
- **Hàng đợi, consumer lag** (KEDA, external metrics): bám tải thật của worker, nhưng thêm phụ thuộc; với Kafka số pod hữu ích không vượt số partition.
- Cả hai chậm hơn đợt tăng đột ngột: giữ `minReplicas` đủ tải nền, scale trước giờ cao điểm.
:::

::::deep[QoS, chi tiết HPA và giới hạn của autoscale]
- Heap chừa chỗ cho metaspace, thread stack, buffer ngoài heap.
- `BestEffort` là không đặt gì; `Guaranteed` là mọi container có requests = limits cho cả CPU và memory.
- Tolerance mặc định 0,1 để không dao động. Cửa sổ ổn định: lấy đề xuất cao nhất trong 5 phút gần nhất, tránh giảm rồi tăng liên tục.
- Cần metrics-server cho CPU/memory; theo độ dài hàng đợi hay lag Kafka thì dùng custom/external metrics (Prometheus Adapter, KEDA). Request/giây cũng là một lựa chọn.
- Service chờ I/O: CPU thấp mà vẫn quá tải. Khởi động pod JVM mất hàng chục giây.
::::

## 7. Debug pod lỗi

**Ý chính:** đi đúng thứ tự `get` → `describe` (xem Events) → `logs` (cả `--previous`) → `exec`/`port-forward`.

| Triệu chứng | Nguyên nhân hay gặp | Xem ở đâu |
| --- | --- | --- |
| `Pending` | không node nào đủ requests | Events `FailedScheduling` |
| `ImagePullBackOff` | sai tag, thiếu `imagePullSecrets` | Events |
| `CrashLoopBackOff` | lỗi cấu hình, liveness giết oan | `logs --previous`, exit code |
| `OOMKilled` (exit 137) | heap + ngoài heap > limit | `describe` → Last State |
| `0/1 READY` | readiness sai path/port | Events `Readiness probe failed` |
| Service lỗi kết nối | `selector` lệch `labels`, `targetPort` sai | endpointslices |

:::pitfall[Liveness probe giết ứng dụng khởi động chậm thành CrashLoopBackOff]{level=mid}
Spring Boot cần 40 giây để khởi động, liveness kiểm tra từ giây 10, fail 3 lần là restart: pod không bao giờ lên. Dùng `startupProbe`; chi tiết ở bài [chiến lược deploy](/posts/chien-luoc-deploy-rolling-blue-green-canary).
:::

::::deep[Bảng triệu chứng đầy đủ và các lệnh debug]
| Triệu chứng | Nghĩa | Nguyên nhân hay gặp | Xem ở đâu |
| --- | --- | --- | --- |
| `Pending` | chưa được xếp vào node | không node nào đủ requests, taint không có toleration, PVC chưa bind | `describe pod` → Events `FailedScheduling` |
| `ImagePullBackOff` / `ErrImagePull` | không kéo được image | sai tên/tag, registry riêng thiếu `imagePullSecrets`, image không có cho kiến trúc CPU của node | Events |
| `CrashLoopBackOff` | container khởi động rồi thoát, lặp lại với thời gian chờ tăng dần tới 5 phút | lỗi cấu hình, không kết nối được DB lúc khởi động, sai lệnh chạy, liveness giết oan | `logs --previous`, exit code trong `describe` |
| `OOMKilled` (exit 137) | vượt memory limit | heap + phần ngoài heap lớn hơn limit | `describe` → Last State |
| `Running` nhưng `0/1 READY` | readiness fail | endpoint health sai path/port, phụ thuộc chưa sẵn sàng | Events `Readiness probe failed` |
| Service trả lỗi kết nối | Service không có endpoint | `selector` lệch `labels`, `targetPort` sai | `kubectl get endpointslices -l kubernetes.io/service-name=...` |

Với liveness giết oan, log chỉ thấy đang khởi động thì bị SIGTERM; liveness chỉ chạy sau khi startup thành công.

```bash
kubectl get pods -n shop -o wide                    # trạng thái, node, IP, số lần restart
kubectl describe pod order-service-7c9f-abcde -n shop   # Events ở cuối: lý do thật nằm ở đây
kubectl logs order-service-7c9f-abcde -n shop --previous  # log của lần chạy vừa chết
kubectl logs deploy/order-service -n shop -f --since=10m
kubectl get events -n shop --sort-by=.lastTimestamp
kubectl exec -it order-service-7c9f-abcde -n shop -- sh   # image distroless không có shell:
kubectl debug -it order-service-7c9f-abcde -n shop --image=busybox --target=app
kubectl port-forward svc/order-service 8080:80 -n shop    # gọi thử service từ máy mình
kubectl top pods -n shop                             # CPU/memory thật (cần metrics-server)
kubectl rollout status deploy/order-service -n shop
kubectl rollout undo deploy/order-service -n shop
```

Exit code hay gặp: `1` lỗi ứng dụng (đọc log), `137` = 128 + 9 (SIGKILL, thường là OOM hoặc bị giết vì liveness), `143` = 128 + 15 (SIGTERM, dừng bình thường khi xoá pod).
::::

## Bài tập

### Bài 1: HPA sẽ chạy bao nhiêu pod

Deployment có 4 pod, mỗi pod request CPU 500m, HPA mục tiêu 70%, `minReplicas: 2`, `maxReplicas: 20`. Tính số pod HPA chọn khi CPU trung bình mỗi pod là 450m, 370m, 100m và 2000m. Viết hàm Java tính giúp.

::::deep[Lời giải Bài 1]
```java
public class HpaCalc {
    static final double TOLERANCE = 0.1;   // mặc định của HPA: lệch dưới 10% thì giữ nguyên

    /** desired = ceil(current * currentUtil / targetUtil), kẹp trong [min, max]. */
    static int desired(int current, double avgCpuMillis, double requestMillis, double targetPercent,
                       int min, int max) {
        double utilization = avgCpuMillis / requestMillis * 100;   // % so với requests, không phải limits
        double ratio = utilization / targetPercent;
        if (Math.abs(ratio - 1.0) <= TOLERANCE) return current;
        int want = (int) Math.ceil(current * ratio);
        return Math.max(min, Math.min(max, want));
    }

    public static void main(String[] args) {
        // 4 pod, request 500m, mục tiêu 70%
        System.out.println("TB 450m/pod -> " + desired(4, 450, 500, 70, 2, 20));  // 90% -> ceil(4*1.2857)=6
        System.out.println("TB 370m/pod -> " + desired(4, 370, 500, 70, 2, 20));  // 74% -> lệch 5.7%, giữ 4
        System.out.println("TB 100m/pod -> " + desired(4, 100, 500, 70, 2, 20));  // 20% -> ceil(1.14)=2
        System.out.println("TB 2000m/pod -> " + desired(4, 2000, 500, 70, 2, 20)); // 400% -> 23 -> kẹp 20
    }
}
```

Chạy `java HpaCalc.java` (JDK 21):

```
TB 450m/pod -> 6
TB 370m/pod -> 4
TB 100m/pod -> 2
TB 2000m/pod -> 20
```

Hai điều bài tập chưa mô phỏng: giảm từ 4 xuống 2 chỉ xảy ra sau cửa sổ ổn định 5 phút; và 2000m/pod chỉ có được khi không đặt CPU limit hoặc limit ≥ 2000m, nên "400%" là dấu hiệu requests đặt quá thấp so với tải thật.
::::

### Bài 2: Service không trả lời

Bạn deploy `payment-service`. Pod `Running 1/1`, nhưng từ pod khác gọi `http://payment-service/actuator/health` bị `Connection refused`. Liệt kê các bước kiểm tra theo thứ tự.

::::deep[Lời giải Bài 2]
1. `kubectl get endpointslices -l kubernetes.io/service-name=payment-service`: không có địa chỉ nào → `selector` của Service không khớp `labels` của pod (lỗi chính tả `app: payment` vs `app: payment-service`), hoặc pod chưa ready.
2. Có endpoint nhưng vẫn refused → `targetPort` của Service khác port ứng dụng thật lắng nghe (8080 vs 8081), hoặc ứng dụng chỉ nghe `127.0.0.1` thay vì `0.0.0.0`.
3. Kiểm tra trực tiếp: `kubectl port-forward pod/<pod> 8080:8080` rồi gọi; được thì lỗi ở Service, không được thì lỗi ở ứng dụng.
4. Khác namespace: phải gọi `payment-service.<namespace>`; có NetworkPolicy chặn thì lỗi thường là timeout chứ không phải refused.
5. Sửa xong, thêm kiểm tra này vào pipeline: smoke test gọi qua Service sau khi deploy.
::::

## Ghi nhớ

- [ ] Giải thích trạng thái mong muốn và vòng reconcile bằng ví dụ node chết.
- [ ] Kể việc của API server, etcd, scheduler, controller manager, kubelet, kube-proxy.
- [ ] Chọn đúng Deployment, StatefulSet, DaemonSet, Job và loại Service.
- [ ] Phân biệt requests và limits: OOMKilled, throttle, HPA.
- [ ] Biết Secret chỉ là base64 và ConfigMap qua env không tự cập nhật.
- [ ] Debug Pending, ImagePullBackOff, CrashLoopBackOff, OOMKilled theo đúng thứ tự lệnh.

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
