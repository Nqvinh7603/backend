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

Bạn đổi `DB_POOL_SIZE` trong ConfigMap từ 10 lên 20. `kubectl apply` báo thành công. Một giờ sau, pool vẫn là 10. Cùng tuần đó, hoá đơn cloud có 10 load balancer cho 10 API, và HPA thêm 8 pod sau mỗi lần deploy dù khách không đông hơn.

Pod và Service thì [phần 1](https://steelreed.com/posts/kubernetes-cho-backend-dev/) đã dựng xong. Phần này gỡ ba chuyện trên, theo thứ tự.

## Pool vẫn là 10

ConfigMap là chỗ để cấu hình bên ngoài image, Secret cũng vậy nhưng dành cho mật khẩu. Cả hai vào pod bằng một trong hai đường: biến môi trường, hoặc file.

Biến môi trường chỉ được đặt một lần, lúc container khởi động. `kubectl apply` đã sửa ConfigMap thật, nhưng không ai khởi động lại pod, nên app vẫn cầm số 10. Gõ `kubectl rollout restart deploy/order-service` là xong.

Đi bằng file thì Kubernetes tự cập nhật file sau khoảng một phút, trừ khi bạn mount bằng `subPath`, kiểu đó không bao giờ cập nhật. Nghe hay hơn, nhưng Spring đọc file một lần lúc khởi động rồi thôi. Rốt cuộc vẫn phải thay pod.

Vì vậy mình coi mỗi lần sửa cấu hình là một lần deploy, và để công cụ nhớ hộ. Kustomize gắn hash của nội dung vào tên ConfigMap, với Helm thì người ta đặt hash đó vào annotation của pod. Cấu hình đổi thì bản khai của Deployment đổi theo, và pod được thay lần lượt.

## Mật khẩu thì đi bằng file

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

`configtree` của Spring Boot biến mỗi file thành một property, tên file là tên key. Mình thích để mật khẩu ở file hơn, vì biến môi trường hay bị in ra trong log lỗi và trang debug.

Secret chỉ được viết bằng base64, ai đọc được object đó là đọc được mật khẩu. Giới hạn người đọc bằng RBAC, bật mã hoá cho etcd, và đừng commit file Secret vào Git. Đã có Vault hay AWS Secrets Manager thì đồng bộ từ đó sang.

## Mười load balancer trên hoá đơn

Mỗi Service kiểu `LoadBalancer` xin cloud một cái riêng, và cái nào cũng tính tiền. Mười API HTTP chỉ cần một cửa vào chung:

```mermaid
flowchart TD
  C["Client"] --> I["Ingress / Gateway"]
  I --> S["Service"]
  S --> P["Pod Spring Boot"]
  CM["ConfigMap + Secret"] --> P
  H["HPA"] -->|"thêm bớt pod"| P
```

Cửa đó nhìn tên miền và đường dẫn rồi chuyển tới đúng Service. Chứng chỉ TLS cũng gom về một chỗ. Mười Service phía sau đổi hết sang `ClusterIP`.

Có hai cách viết luật cho cửa này, Ingress và Gateway API. Làm mới thì mình chọn Gateway API, vì tính năng mới được thêm ở đó. Dù chọn cái nào, bản thân luật không làm gì cả, phải cài một controller để đọc và chạy nó. Nhiều bài hướng dẫn vẫn chỉ cài ingress-nginx, bản đó đã ngừng bảo trì từ 03/2026.

## Tám pod mọc thêm sau mỗi lần deploy

HPA tính số pod bằng `ceil(số pod × mức hiện tại / mục tiêu)`, trong đó CPU là phần trăm so với `requests`. Pod không khai `requests` thì nó không tính được. Khai quá thấp thì phần trăm nhảy rất cao mỗi khi CPU nhích lên. Vì sao cứ deploy là CPU nhích lên thì để bạn tìm trong bài 1.

HPA cũng không chữa được mọi thứ. Nếu chỗ nghẽn là database thì thêm pod chỉ thêm connection dồn vào đó. Đo theo bộ nhớ của JVM cũng ít khi có ích, vì JVM giữ lại heap đã xin và số pod khó mà giảm xuống. Còn flash sale tăng vọt trong 10 giây thì HPA tới muộn: nó cần vài chục giây để thấy, pod Java cần thêm chừng đó để lên. Hãy giữ `minReplicas` đủ lớn, hoặc tăng số pod theo lịch trước giờ mở bán.

Chiều đi xuống thì chậm có chủ ý, mặc định chờ 5 phút rồi mới bớt pod. Đừng vội rút ngắn, nó giữ cho số pod khỏi nhảy lên nhảy xuống.

## Bài tập

### Bài 1: HPA dao động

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
