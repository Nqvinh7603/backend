---
title: "Kubernetes cho backend dev: kiến trúc, Pod, Service, ConfigMap, autoscaling và debug pod lỗi"
description: "Một pod Spring Boot cần 40 giây để khởi động nhưng cứ tới giây 30 là bị khởi động lại. Lần theo nó để biết Kubernetes giữ số pod ra sao, đặt probe và requests thế nào, và request từ ngoài vào pod bằng đường nào."
date: 2026-11-19
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [kubernetes, pod, service, hpa, configmap, debugging]
---

:::summary
Bạn khai báo muốn có mấy pod như thế nào, Kubernetes liên tục so với cái đang chạy rồi sửa cho khớp. Pod lỗi thì xem Events trong `kubectl describe` và log của lần chạy trước, `kubectl get pods` không đủ để biết lý do. Với Spring Boot, đặt `startupProbe` cho lúc khởi động chậm, đặt `requests`, và gọi nhau qua Service vì IP của pod đổi mỗi lần nó được tạo lại.
:::

::::sheet
### Desired state: khai báo trạng thái mong muốn
Bạn khai báo trạng thái muốn có bằng YAML, controller liên tục so với thực tế và sửa cho khớp. Khi node chết, controller tự tạo pod thay thế.

```mermaid
flowchart TD
  Y["YAML trong Git"] -->|"kubectl apply"| A["API server lưu vào etcd"]
  A --> C["Controller so mong muốn với thực tế"]
  C -->|"thiếu pod"| P["Tạo pod mới"]
  P --> C
```

### Các thành phần của Kubernetes cluster
Mọi thay đổi đi qua API server và được lưu trong etcd. Các thành phần khác theo dõi API server rồi làm phần việc của mình.

| Thành phần | Việc |
| --- | --- |
| API server | Nhận mọi yêu cầu đọc ghi, kiểm quyền RBAC |
| etcd | Lưu toàn bộ trạng thái, đồng bộ bằng Raft |
| Scheduler | Chọn node theo requests, taint |
| kubelet (mỗi node) | Chạy container, gọi probe, báo trạng thái |

### Pod và các loại workload
**Pod** có IP riêng, khi chết thì pod thay thế có IP khác. Pod thường được tạo qua một workload.

- Deployment chạy API không giữ trạng thái, có rolling update
- StatefulSet cho mỗi pod tên (`kafka-0`) và ổ đĩa riêng
- DaemonSet chạy một pod trên mỗi node, như agent gom log
- Job, CronJob chạy việc có điểm kết thúc như migration

### Service, Ingress và Gateway API
**Service** có tên và IP ổn định, chỉ chia request tới pod đang ready. Ingress hoặc Gateway API nhận request từ Internet rồi chuyển tới Service theo host và path.

```mermaid
flowchart TD
  I["Internet"] --> G["Ingress hoặc Gateway API"]
  G -->|"host, path"| S["Service ClusterIP"]
  S --> P1["Pod ready"]
  S --> P2["Pod ready"]
```

### requests, limits và HPA
**requests** là tài nguyên giữ chỗ, dùng để chọn node và tính % CPU cho HPA. **limits** là mức tối đa. HPA tính `desired = ceil(hiện tại × metric / mục tiêu)`.

| | Dùng cho | Khi vượt mức |
| --- | --- | --- |
| `requests` | Chọn node, HPA tính % CPU | Vẫn chạy, dễ bị evict khi thiếu RAM |
| Memory `limits` | RAM tối đa | `OOMKilled`, exit 137 |
| CPU `limits` | CPU tối đa | Chạy chậm lại (throttle), p99 tăng |

### Debug pod lỗi
Chạy lần lượt `get`, `describe` để xem Events, `logs --previous`, rồi `exec`. Mỗi trạng thái có vài nguyên nhân quen thuộc.

- `Pending`: không node nào còn đủ tài nguyên cho `requests`
- `ImagePullBackOff`: sai tag hoặc thiếu `imagePullSecrets`
- `CrashLoopBackOff`: app lỗi cấu hình hoặc liveness chạy quá sớm
- `0/1 READY`: readiness sai path hoặc port

### Ghi nhớ
- Không lưu IP của pod, hãy gọi qua Service.
- Secret chỉ là base64, chưa được mã hoá.
- Biến môi trường từ ConfigMap không tự cập nhật.
- Spring Boot khởi động chậm thì dùng `startupProbe`.
### Điểm phỏng vấn
- Deployment khác Service thế nào? → Deployment giữ đủ số pod, Service cho địa chỉ ổn định.
- requests khác limits thế nào? → requests dùng để chọn node, limits là mức tối đa.
- Điều tra pod CrashLoopBackOff thế nào? → Xem Events, `logs --previous` và exit code.
### Lỗi thường gặp
- Chỉ xem `kubectl get pods`, trong khi lý do nằm ở Events và log lần trước.
- Không đặt `requests` nên scheduler thiếu căn cứ và HPA theo CPU không chạy.
- Service không có endpoint vì `selector` lệch `labels` của pod.
::::

Service của bạn cần 40 giây để khởi động. Liveness probe bắt đầu kiểm tra từ giây thứ 10, mười giây một lần, thất bại ba lần thì coi như container đã chết. Vì vậy cứ tới giây 30 container bị khởi động lại, lần sau cũng như lần trước, và app không bao giờ khởi động xong.

Các lệnh quen dùng không cho biết lý do. `kubectl get pods` báo `CrashLoopBackOff`. Gõ `kubectl logs` thì gần như trống, vì đó là log của container vừa mới bật lại.

## Tìm lý do pod lỗi bằng kubectl describe và logs

```bash
kubectl describe pod <pod> -n shop        # Events ở cuối: lý do thật
kubectl logs <pod> -n shop --previous     # log của lần vừa chết
kubectl get endpointslices -l kubernetes.io/service-name=order-service -n shop
kubectl port-forward svc/order-service 8080:80 -n shop
kubectl rollout undo deploy/order-service -n shop
```

Hai lệnh đầu đủ cho phần lớn trường hợp. `describe` có mục Events ở cuối, trong đó sẽ có `Liveness probe failed`. `--previous` cho xem log của lần chạy vừa chết. Nhìn thêm mã thoát: 1 là app tự lỗi, 137 là bị giết, vì quá bộ nhớ hoặc không tắt kịp.

Pod đứng ở `Pending` thì Events cho biết vì sao chưa xếp được nó vào node nào. `ImagePullBackOff` thường là sai tag, hoặc cluster không có quyền kéo image.

## API server, controller, scheduler và kubelet làm gì

Container bị khởi động lại dù không ai gõ lệnh nào. Với Kubernetes, bạn gửi lên một bản khai, ví dụ muốn có 3 pod chạy image này, rồi Kubernetes tự làm cho đúng. Pod là một hoặc vài container chạy cùng nhau, có chung một IP. API server nhận bản khai và lưu vào etcd. Từ đó các controller cứ so cái đang có với cái đã khai, thiếu thì tạo thêm.

```mermaid
flowchart LR
  U["kubectl apply"] --> API["API server + etcd"]
  API --> CM["Controller: đủ N pod"]
  API --> S["Scheduler: chọn node"]
  S --> K["kubelet chạy container"]
  C["Client"] --> I["Ingress / Gateway"] --> SV["Service"] --> P["Pod ready"]
```

Scheduler chọn máy (node) cho từng pod, kubelet trên máy đó chạy container và gọi các probe. Chính kubelet đã khởi động lại container của bạn, đúng theo những gì bản khai viết.

Cũng nhờ vậy, một node chết lúc nửa đêm thì pod được tạo lại ở node khác mà không cần ai can thiệp. Pod mới có IP mới, nên đừng ghi IP của pod vào đâu cả.

## Cấu hình probe, requests và limits trong Deployment

Bản khai dưới đây sửa lỗi ở đầu bài bằng `startupProbe`:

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

`startupProbe` kiểm tra tối đa 30 lần, cách nhau 2 giây, tức là cho app 60 giây. Trong lúc đó liveness chưa chạy. Liveness chỉ nên kiểm tra app còn chạy không. Nếu liveness kiểm tra cả database thì khi database chậm, tất cả pod sẽ bị khởi động lại cùng lúc. Readiness quyết định có gửi request vào pod hay chưa, và khi thất bại thì container không bị khởi động lại.

`requests` là phần tài nguyên giữ chỗ, scheduler dựa vào đó để chọn node. `limits` là mức tối đa. Vượt mức bộ nhớ thì container bị giết với `OOMKilled`. Vượt mức CPU thì container chỉ bị chạy chậm lại (throttling), và bạn thấy p99 tăng mà không rõ vì sao. Vì vậy bản trên đặt `limits` cho bộ nhớ và không đặt cho CPU.

## Service và Ingress đưa request tới pod

Service cho một nhóm pod một cái tên cố định, như `order-service`, và chia request tới những pod khớp `selector` và đang ready. Gọi Service không được thì xem `endpointslices` như trong mấy lệnh ở trên. Danh sách trống thường vì `selector` lệch với `labels`, hoặc chưa pod nào ready.

Service kiểu `ClusterIP` chỉ gọi được từ trong cluster. Muốn mở ra Internet thì đặt một Ingress hoặc Gateway phía trước, chia request theo tên miền và đường dẫn. [Phần 2](https://steelreed.com/posts/kubernetes-cho-backend-dev-phan-2/) làm tiếp chỗ này, cùng với ConfigMap và Secret.

## Chọn Deployment, StatefulSet, DaemonSet, Job và dùng HPA

Deployment coi mọi pod như nhau, thay cái nào cũng được, hợp với API và worker. Kafka hay database thì mỗi pod cần tên và ổ đĩa của riêng nó, dùng StatefulSet. Agent gom log cần đúng một cái trên mỗi node, đó là DaemonSet. Việc chạy một lần rồi kết thúc, như migration, thì dùng Job.

Với Deployment, bạn không cần tự chỉnh `replicas` bằng tay. HPA tính lại số này theo tải, bằng `ceil(số pod × mức hiện tại / mục tiêu)`. CPU được tính theo phần trăm của `requests`, nên pod không khai `requests` thì HPA không tính được. Bài 1 cho bạn thử vài con số.

## Bài tập

### Bài 1: Tính số pod HPA sẽ chạy

AI cấu hình 4 pod, request CPU 500m, HPA mục tiêu 70%, `minReplicas: 2`, `maxReplicas: 20`, và ghi "đủ cho mọi đợt tăng tải". Tính số pod khi CPU trung bình mỗi pod là 450m, 370m, rồi 2000m. Câu "đủ cho mọi đợt" có đúng không?

::::deep[Lời giải Bài 1]
450m là 90% của request, `ceil(4 × 90/70)` ra 6 pod.

370m là 74%. Lệch chưa tới 10% so với mục tiêu thì HPA bỏ qua, giữ 4 pod.

2000m là 400%, tính ra 23 và bị chặn ở 20. Con số 400% cũng cho thấy request đặt thấp hơn nhiều so với tải thật.

Câu kia không đúng. HPA chỉ biết tải tăng sau vài chục giây, pod JVM mất thêm hàng chục giây để sẵn sàng. Giữ `minReplicas` đủ cho tải nền, và tăng trước giờ cao điểm. Worker đọc hàng đợi thì nên tính theo số message còn tồn (dùng KEDA), vì CPU không phản ánh đúng lượng việc đang chờ.
::::

### Bài 2: Gọi Service bị Connection refused

Pod `payment-service` đang `Running 1/1`, nhưng gọi `http://payment-service/actuator/health` từ pod khác thì bị `Connection refused`. Bạn kiểm theo thứ tự nào?

::::deep[Lời giải Bài 2]
1. `kubectl get endpointslices -l kubernetes.io/service-name=payment-service`. Trống thì `selector` lệch `labels`, hoặc pod chưa ready.
2. Có endpoint mà vẫn refused thì xem `targetPort` có đúng port app đang nghe không, và app có chỉ nghe ở `127.0.0.1` không.
3. `kubectl port-forward pod/<pod> 8080:8080` rồi gọi thử. Được thì lỗi ở Service, không được thì lỗi ở app.
4. Khác namespace thì phải gọi `payment-service.<namespace>`. Còn NetworkPolicy chặn thì thường ra timeout, ít khi ra refused.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| desired state | /dɪˈzaɪrd steɪt/ | trạng thái mong muốn | "Controllers keep reconciling the actual state towards the desired state." |
| reconcile | /ˈrek.ən.saɪl/ | đối chiếu và sửa cho khớp | "The ReplicaSet controller reconciles the pod count every time something changes." |
| control plane | /kənˈtroʊl pleɪn/ | phần điều khiển cluster | "etcd is the source of truth for the control plane." |
| scheduler | /ˈskedʒ.uː.lɚ/ | bộ xếp lịch | "The scheduler places pods based on their resource requests." |
| ClusterIP | /ˈklʌs.tɚ aɪ piː/ | IP ảo nội bộ của Service | "Internal services only need a ClusterIP." |
| ingress | /ˈɪn.ɡres/ | điểm vào HTTP của cluster | "We expose ten services through one ingress and one load balancer." |
| resource requests | /ˈriː.sɔːrs rɪˈkwests/ | tài nguyên giữ chỗ | "CPU utilization in the HPA is measured against requests." |
| throttling | /ˈθrɑː.t̬əl.ɪŋ/ | bị giới hạn CPU nên chạy chậm lại | "CPU throttling explained the p99 spikes." |
| eviction | /ɪˈvɪk.ʃən/ | bị đuổi khỏi node | "BestEffort pods are evicted first under memory pressure." |
| crash loop | /kræʃ luːp/ | khởi động rồi chết lặp lại | "The pod was in a crash loop because the liveness probe started too early." |
