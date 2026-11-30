---
title: "How does service discovery work in Kubernetes, from the DNS name to the pod?"
level: mid
access: pro
order: 430
subtopic: kubernetes
tags: [kubernetes, service-discovery, dns, kube-proxy]
posts: [kubernetes-cho-backend-dev]
related: [service-discovery-eureka-vs-kubernetes, kubernetes-pod-deployment-service, kubernetes-readiness-liveness-probes]
---

## Short answer

Three pieces work together: the **EndpointSlice controller** watches pods matching the selector that are **ready** and writes their IPs into EndpointSlices; **CoreDNS** resolves `order.shop.svc.cluster.local` to the Service's **ClusterIP** (a virtual IP); **kube-proxy** (iptables or nftables) or an eBPF dataplane like Cilium programs rules on **every node** so packets sent to the ClusterIP are **DNATed** to one pod's IP. No proxy sits in between, and no Eureka is needed.

## 1. Which steps does a call to `http://order/orders` go through?

1. The app resolves `order`; the pod's `/etc/resolv.conf` has `search shop.svc.cluster.local svc.cluster.local cluster.local`, so it becomes `order.shop.svc.cluster.local`.
2. **CoreDNS** returns the ClusterIP, say `10.96.12.7`.
3. The app opens a TCP connection to `10.96.12.7:80`.
4. A rule on the node **picks a ready pod** and rewrites the destination to `10.244.3.15:8080`.
5. A pod dies or fails readiness: the controller removes it from the EndpointSlice, and the rules on every node update within seconds.

## 2. How do Service types affect discovery?

| Type | DNS returns | Use when |
|---|---|---|
| ClusterIP (default) | One virtual IP | Internal calls, balanced per connection |
| Headless (`clusterIP: None`) | **Each pod's** IP | StatefulSets, clients choosing a pod, gRPC balancing itself |
| ExternalName | A CNAME record | An internal name for an external service (a managed DB) |

## 3. Which production traps are common?

- **Balancing per connection, not per request**: gRPC or HTTP/2 keeps one long connection, every request lands on **one pod**, and adding pods doesn't help. Fix: headless + client-side load balancing, or a service mesh that balances per request.
- **`ndots:5`**: names with fewer than 5 dots are first tried with each search domain appended, so calling `api.partner.com` generates several wasted DNS queries. Use the fully qualified name with a trailing dot (`api.partner.com.`) or lower `ndots` via `dnsConfig`.
- **The JVM caches DNS**: lookups are kept; harmless with a ClusterIP since it never changes, but a headless Service needs a short TTL (`networkaddress.cache.ttl`).

## Summary

- EndpointSlices hold the list of ready pods.
- CoreDNS: name → ClusterIP; kube-proxy/eBPF: ClusterIP → pod.
- No proxy hop; readiness decides who gets traffic.
- Long connections (gRPC) need headless or a mesh to balance.

## Follow-up questions

- **Which mode does kube-proxy use now?** iptables is still the default; **nftables** is GA since 1.33; **IPVS is deprecated** since 1.35 and scheduled for removal.
- **Pinging a ClusterIP fails: is that a bug?** No: the virtual IP only has rules for the Service's ports and usually doesn't answer ICMP; test with `curl` or `nc`.
- **Trap:** "A Service is a load balancer process running somewhere." It is just rules on every node; traffic goes straight from the calling pod to the target pod.

::::deep[Debugging "can't reach the service" in order]
```bash
kubectl get svc order -n shop                       # does the Service exist, right port
kubectl get endpointslice -n shop -l kubernetes.io/service-name=order   # any pod IPs
kubectl get pods -n shop -l app=order -o wide       # do labels match, are pods Ready
kubectl run tmp -n shop --rm -it --image=nicolaka/netshoot -- \
  sh -c "dig order.shop.svc.cluster.local; curl -sv order/actuator/health"
```

- **Empty** EndpointSlice: wrong selector labels or pods not ready.
- DNS failing: check the CoreDNS pods in `kube-system`.
- DNS right but timing out: wrong `targetPort`, the app listening on `127.0.0.1`, or a NetworkPolicy blocking it.

`spec.trafficDistribution: PreferSameZone` asks the dataplane to prefer pods in the caller's zone, cutting latency and cross-zone transfer costs (`PreferClose` is the older, deprecated name).
::::
