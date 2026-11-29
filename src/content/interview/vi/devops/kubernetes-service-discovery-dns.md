---
title: "Service discovery trong Kubernetes hoạt động thế nào, từ tên DNS tới pod?"
level: mid
access: pro
order: 330
subtopic: kubernetes
tags: [kubernetes, service-discovery, dns, kube-proxy]
posts: [kubernetes-cho-backend-dev]
related: [service-discovery-eureka-vs-kubernetes, kubernetes-pod-deployment-service, kubernetes-readiness-liveness-probes]
---

## Trả lời ngắn

Ba mảnh phối hợp: **EndpointSlice controller** theo dõi pod khớp selector và **đang ready**, ghi IP của chúng vào EndpointSlice; **CoreDNS** trả tên `order.shop.svc.cluster.local` về **ClusterIP** (IP ảo) của Service; **kube-proxy** (iptables hoặc nftables) hay một dataplane eBPF như Cilium lập trình rule trên **từng node** để gói tin gửi tới ClusterIP được **DNAT** sang IP một pod. Không có proxy đứng giữa, và không cần Eureka.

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

## Tóm tắt

- EndpointSlice giữ danh sách pod ready.
- CoreDNS: tên → ClusterIP; kube-proxy/eBPF: ClusterIP → pod.
- Không có hop proxy; readiness quyết định ai nhận traffic.
- Kết nối dài (gRPC) cần headless hoặc mesh để cân bằng.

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
