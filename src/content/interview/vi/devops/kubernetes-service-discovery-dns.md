---
title: "Service discovery trong Kubernetes hoạt động thế nào, từ tên DNS tới pod?"
level: mid
access: pro
order: 430
subtopic: kubernetes
tags: [kubernetes, service-discovery, dns, kube-proxy]
posts: [kubernetes-cho-backend-dev]
related: [service-discovery-eureka-vs-kubernetes, kubernetes-pod-deployment-service, kubernetes-readiness-liveness-probes]
quiz:
  question: "Client gRPC gọi một Service ClusterIP có 5 pod đều ready, nhưng gần như mọi request dồn vào một pod. Vì sao?"
  options:
    - "CoreDNS luôn trả IP của cùng một pod cho mọi client"
    - "kube-proxy là proxy trung tâm bị quá tải nên chỉ chuyển tới một pod"
    - "ClusterIP cân bằng theo kết nối; gRPC giữ một kết nối HTTP/2 lâu dài"
    - "EndpointSlice chỉ giữ được một pod ready tại một thời điểm"
  answer: 2
  why: "kube-proxy/eBPF chọn pod lúc mở kết nối, mà gRPC dùng một kết nối HTTP/2 lâu dài nên mọi request đi cùng một pod; cần headless Service + client-side LB hoặc service mesh. CoreDNS trả ClusterIP chứ không trả IP pod."
---

## Trả lời ngắn

**CoreDNS** trả tên Service về **ClusterIP** (IP ảo); **kube-proxy** (iptables, nftables) hoặc **eBPF** lập trình rule trên **từng node** để **DNAT** ClusterIP sang IP một pod **ready** lấy từ **EndpointSlice**. Không có proxy đứng giữa, không cần Eureka.

```mermaid
flowchart TD
  A["Pod gọi http://order"] -->|"hỏi DNS"| D["CoreDNS"]
  D -->|"trả ClusterIP"| A
  A --> K["Rule kube-proxy / eBPF<br/>trên chính node đó"]
  K -->|"DNAT"| P["IP một pod ready"]
  E["EndpointSlice:<br/>pod ready khớp selector"] --> K
```

**3 ý phải nói:**

1. **EndpointSlice** giữ danh sách pod **ready**; **CoreDNS**: tên → ClusterIP; **kube-proxy/eBPF**: ClusterIP → pod.
2. **Không có hop proxy**: traffic đi thẳng từ pod gọi tới pod đích; **readiness** quyết định ai nhận traffic.
3. Cân bằng **theo kết nối**: gRPC/HTTP/2 dồn vào một pod, cần **headless** + client-side LB hoặc service mesh.

## 1. Một lời gọi `http://order/orders` đi qua những bước nào?

1. App tra DNS `order`; `/etc/resolv.conf` của pod có `search shop.svc.cluster.local svc.cluster.local cluster.local` nên thành `order.shop.svc.cluster.local`.
2. **CoreDNS** trả ClusterIP, ví dụ `10.96.12.7`.
3. App mở kết nối TCP tới `10.96.12.7:80`.
4. Rule trên node **chọn một pod ready** và đổi đích thành `10.244.3.15:8080`.
5. Pod chết hoặc readiness fail: controller gỡ khỏi EndpointSlice, rule trên mọi node cập nhật sau vài giây.

## 2. Các kiểu Service ảnh hưởng discovery thế nào?

| Kiểu | DNS trả về | Dùng khi |
|---|---|---|
| ClusterIP (mặc định) | Một IP ảo | Gọi nội bộ, cân bằng theo kết nối |
| Headless (`clusterIP: None`) | IP **từng pod** | StatefulSet, client tự chọn pod, gRPC tự cân bằng |
| ExternalName | Bản ghi CNAME | Đặt tên nội bộ cho dịch vụ ngoài (DB managed) |

## 3. Cái bẫy hay gặp ở production?

- **Cân bằng theo kết nối, không theo request**: gRPC hay HTTP/2 giữ một kết nối lâu, mọi request dồn vào **một pod**, scale thêm pod không đỡ tải. Sửa: headless + client-side load balancing, hoặc service mesh cân bằng theo request.
- **`ndots:5`**: tên có ít hơn 5 dấu chấm được thử ghép lần lượt các search domain trước, nên gọi `api.partner.com` sinh vài truy vấn DNS thừa. Gọi tên đầy đủ có dấu chấm cuối (`api.partner.com.`) hoặc giảm `ndots` qua `dnsConfig`.
- **JVM cache DNS**: kết quả tra cứu được giữ lại; với ClusterIP không sao vì IP không đổi, nhưng với headless cần TTL ngắn (`networkaddress.cache.ttl`).

## Câu hỏi nối tiếp

- **kube-proxy hiện dùng chế độ nào?** iptables vẫn là mặc định; **nftables** GA từ 1.33; **IPVS bị deprecate** từ 1.35 và đã có lịch gỡ bỏ.
- **Ping ClusterIP không được có phải lỗi?** Không: IP ảo chỉ có rule cho cổng của Service, ICMP thường không trả lời; thử bằng `curl` hoặc `nc`.
- **Bẫy:** "Service là một load balancer process chạy đâu đó." Chỉ là rule trên mỗi node; traffic đi thẳng từ pod gọi tới pod đích.

::::deep[Gỡ lỗi "gọi service không được" theo thứ tự]
```bash
kubectl get svc order -n shop                       # có Service, đúng port không
kubectl get endpointslice -n shop -l kubernetes.io/service-name=order   # có IP pod nào không
kubectl get pods -n shop -l app=order -o wide       # selector có khớp label, pod có Ready không
kubectl run tmp -n shop --rm -it --image=nicolaka/netshoot -- \
  sh -c "dig order.shop.svc.cluster.local; curl -sv order/actuator/health"
```

- EndpointSlice **rỗng**: selector sai label hoặc pod chưa ready.
- DNS lỗi: xem pod CoreDNS trong `kube-system`.
- DNS đúng mà timeout: `targetPort` sai, app nghe `127.0.0.1`, hoặc NetworkPolicy chặn.

`spec.trafficDistribution: PreferSameZone` bảo dataplane ưu tiên pod cùng zone với bên gọi, giảm độ trễ và phí truyền dữ liệu giữa zone (`PreferClose` là tên cũ đã deprecate).
::::
