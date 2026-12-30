---
title: "Kubernetes cho dev backend phần 2: ConfigMap, Secret, Ingress, HPA"
description: "Đổi ConfigMap mà app vẫn chạy số cũ, 10 API thành 10 load balancer trên hoá đơn, và HPA thêm 8 pod mỗi lần deploy. Ba chuyện của một tuần, cùng cách đưa cấu hình, đường vào và tự co giãn vào Kubernetes cho đúng."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [kubernetes, configmap, secret, ingress, hpa]
---

:::summary
Kubernetes không khởi động lại pod khi ConfigMap đổi, nên hãy coi mỗi lần sửa cấu hình là một lần deploy. Nhiều API HTTP thì đi chung một Gateway hoặc Ingress, các Service bên trong để `ClusterIP`. HPA hợp với tải tăng dần trong vài phút, còn đợt tăng trong mười giây thì phải có sẵn đủ pod từ trước.
:::

Bạn đổi `DB_POOL_SIZE` trong ConfigMap từ 10 lên 20, `kubectl apply` báo thành công, mà một giờ sau pool vẫn là 10. Cùng tuần đó, hoá đơn cloud có 10 load balancer cho 10 API, và HPA thêm 8 pod sau mỗi lần deploy dù khách không đông hơn. Pod và Service đã dựng ở [phần 1](https://steelreed.com/posts/kubernetes-cho-backend-dev/), phần này sửa ba lỗi trên theo thứ tự.

## Đổi ConfigMap nhưng pod không tự khởi động lại

**Biến môi trường chỉ được đặt lúc container khởi động, nên sửa ConfigMap xong phải thay pod. Hãy coi mỗi lần sửa cấu hình là một lần deploy.**

ConfigMap giữ cấu hình bên ngoài image, Secret cũng vậy nhưng dành cho mật khẩu. Cả hai vào pod bằng một trong hai đường:

| Đường vào | Khi ConfigMap đổi |
| --- | --- |
| Biến môi trường | Giữ giá trị cũ tới khi pod được thay |
| File | Tự cập nhật sau khoảng một phút, trừ khi mount bằng `subPath`. Spring chỉ đọc lúc khởi động nên vẫn phải thay pod |

- Thay pod bằng tay: `kubectl rollout restart deploy/order-service`.
- Để công cụ tự làm: Kustomize gắn hash nội dung vào tên ConfigMap, với Helm thì đặt hash vào annotation của pod. Cấu hình đổi thì Deployment đổi theo và pod được thay lần lượt.

## Mount Secret thành file cho Spring Boot

**Nên đưa mật khẩu vào pod bằng file, vì biến môi trường hay bị in ra trong log lỗi và trang debug.**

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

`configtree` của Spring Boot biến mỗi file thành một property, tên file là tên key.

Secret chỉ được ghi ở dạng base64, chưa mã hoá, nên ai đọc được object là đọc được mật khẩu:

- Giới hạn người đọc bằng RBAC và bật mã hoá cho etcd.
- Đừng commit file Secret vào Git.
- Đã có Vault hay AWS Secrets Manager thì đồng bộ từ đó sang.

## Gom nhiều API qua một Ingress hoặc Gateway

**Mỗi Service kiểu `LoadBalancer` là một load balancer tính tiền riêng. Mười API HTTP chỉ cần một điểm vào chung.**

```mermaid
flowchart TD
  C["Client"] --> I["Ingress / Gateway"]
  I --> S["Service"]
  S --> P["Pod Spring Boot"]
  CM["ConfigMap + Secret"] --> P
  H["HPA"] -->|"thêm bớt pod"| P
```

Điểm vào này chọn Service theo tên miền và đường dẫn, và giữ luôn chứng chỉ TLS. Mười Service phía sau đổi hết sang `ClusterIP`.

Luật định tuyến viết bằng Ingress hoặc Gateway API. Làm mới thì nên chọn Gateway API, vì tính năng mới được thêm ở đó. Luật chỉ chạy khi có cài controller. Tránh ingress-nginx mà nhiều bài vẫn chỉ, bản đó đã ngừng bảo trì từ 03/2026.

## HPA tính số pod theo CPU requests

**HPA so CPU đang dùng với `requests`, nên khai `requests` quá thấp thì CPU tăng một chút là HPA thêm pod thừa.**

Công thức là `ceil(số pod × mức hiện tại / mục tiêu)`. Pod không khai `requests` thì HPA không tính được. Vì sao CPU tăng sau mỗi lần deploy thì bạn tự tìm trong bài 1.

| Trường hợp HPA không giúp được | Vì sao |
| --- | --- |
| Nghẽn ở database | Thêm pod chỉ thêm connection dồn vào đó |
| Đo theo bộ nhớ của JVM | JVM giữ lại heap đã xin, số pod khó giảm |
| Flash sale tăng vọt trong 10 giây | HPA cần vài chục giây để thấy, pod Java cần chừng đó để lên. Giữ `minReplicas` đủ lớn hoặc tăng pod theo lịch |

HPA mặc định chờ 5 phút rồi mới bớt pod. Đừng vội rút ngắn, vì khoảng chờ này giữ cho số pod khỏi tăng giảm liên tục.

## Bài tập

### Bài 1: HPA tăng rồi giảm pod sau mỗi lần deploy

AI cấu hình HPA mục tiêu CPU 50%, request CPU 200m, ghi chú "nhạy để chịu được tải". Mỗi lần deploy, số pod nhảy từ 3 lên 10 rồi lại về 3. Vì sao, và bạn sửa thế nào?

::::deep[Lời giải Bài 1]
JVM mới khởi động rất tốn CPU, vì phải nạp class và biên dịch code nóng. So với request 200m thì mức đó thành vài trăm phần trăm, và HPA tính ra cần thêm nhiều pod. Vài phút sau CPU xuống, số pod xuống theo.

Đặt request gần với mức CPU lúc chạy ổn định, nâng mục tiêu lên 60 tới 70%. Giữ `stabilizationWindowSeconds` của `scaleDown` ở 300 giây. Thêm `startupProbe` để pod chưa sẵn sàng không nhận request.

Nếu API chủ yếu ngồi chờ database hay API khác thì CPU không nói lên tải. Khi đó tính theo số request mỗi giây trên mỗi pod.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| ConfigMap | /kənˈfɪɡ mæp/ | object chứa cấu hình | "Non-secret settings live in a ConfigMap." |
| rollout | /ˈroʊl.aʊt/ | đợt thay pod | "Changing a ConfigMap doesn't trigger a rollout by itself." |
| ingress controller | /ˈɪn.ɡres kənˈtroʊ.lɚ/ | phần mềm thực thi luật Ingress | "An Ingress does nothing without a controller." |
| autoscaler | /ˈɔː.t̬oʊ.skeɪ.lɚ/ | bộ tự co giãn | "The autoscaler measures CPU against requests." |
| stabilization window | /ˌsteɪ.bəl.əˈzeɪ.ʃən ˈwɪn.doʊ/ | thời gian chờ trước khi scale | "A five-minute stabilization window stops the flapping." |
| burst | /bɝːst/ | đợt tăng tải đột ngột | "The HPA is too slow for a ten-second burst." |
