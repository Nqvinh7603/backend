---
title: "How does a load balancer work, and which balancing algorithms are there?"
level: junior
access: free
order: 210
subtopic: building-blocks
tags: [load-balancer, health-check, sticky-session]
posts: [nguyen-tac-scalability-performance-availability, reverse-proxy-nginx-routing]
related: [l4-vs-l7-load-balancer, scale-up-vs-scale-out, service-discovery-eureka-vs-kubernetes]
quiz:
  question: "Requests vary widely in processing time, from a few ms to several seconds. Which balancing algorithm fits better than round robin?"
  options:
    - "Hash by IP so each client sticks to one server"
    - "Round robin with cookie-based sticky sessions"
    - "Least connections: pick the server with the fewest in flight"
    - "Always send to the first healthy server in the list"
  answer: 2
  why: "Round robin spreads request counts, not load, so servers stuck with long requests pile up. Least connections looks at what is in flight; hashing and sticky sessions only pin a client to one machine."
---

## Short answer

A **load balancer** sits in front of a group of identical servers and **spreads requests across the healthy ones** using an **algorithm**. It enables **horizontal scaling** and raises **availability**: dead machines drop out of the list.

```mermaid
flowchart TD
  C["Client"] -->|"DNS"| LB["Load balancer"]
  LB --> H{"Health check:<br/>which servers are up?"}
  H -->|"algorithm picks"| A["Healthy server"]
  H -.->|"removed"| X["Failed server"]
```

**3 points to say:**

1. **Health checks**: active (polls `/actuator/health/readiness` periodically) and passive (consecutive real failures temporarily remove a server).
2. **Round robin** by default; **least connections** when request durations vary; **hashing** when a client must stick to one server.
3. **Stateless** apps don't need sticky sessions; the **LB itself needs redundancy** (active–standby, managed LB, DNS/anycast).

## 1. Which steps does a request go through?

1. DNS points the domain at the LB's address.
2. The LB filters the server list via **health checks**:
   - **Active**: it calls `/actuator/health/readiness` every few seconds.
   - **Passive**: after consecutive failures on real requests, it temporarily drops the server.
3. It picks a server by the algorithm, forwards, receives the response, returns it to the client.

## 2. Which algorithms are there?

| Algorithm | How it picks | Fits when |
|---|---|---|
| Round robin | In turn A → B → C | Identical servers, uniform requests |
| Weighted round robin | Stronger machines get a bigger share | Mixed server sizes, a 5% canary |
| Least connections | Fewest open connections | Request durations vary widely |
| Power of two choices | Pick 2 at random, take the lighter | Many LBs balancing at once; close to least-conn but cheap |
| IP hash / consistent hash | By IP or a key (`userId`) | The same client must reach the same server (local cache) |

## 3. Should you use sticky sessions?

- Stickiness (an LB cookie, IP hash) keeps a user on one server because **the session lives in that server's RAM**.
- Consequences: skewed load, users lose their session when the server dies, scaling in is hard.
- Better: a **stateless application**, with sessions in Redis or tokens; then the LB can pick freely.

## 4. Is the LB a single point of failure?

- Yes, if it's one machine. Run an **active–standby pair** with a virtual IP (keepalived/VRRP), or use a **managed cloud LB** (already many nodes).
- At larger scale: several LBs behind **DNS** or **anycast**.

## Follow-up questions

- **Server-side or client-side LB?** Server-side: the client calls one address (Nginx, ALB, a Kubernetes Service). Client-side: a library in the client picks the instance (Spring Cloud LoadBalancer, gRPC).
- **How do you deploy without dropping requests?** Fail readiness before shutting down, let the LB **drain** in-flight connections, then stop the process.
- **Trap:** "Nginx actively checks server health on a schedule." The open-source build only has **passive** health checks (`max_fails`, `fail_timeout`); active checks are an NGINX Plus feature, or you use HAProxy/Envoy.

::::deep[How a Kubernetes Service balances load]
In iptables mode, kube-proxy picks a **random** endpoint per **new connection**; IPVS mode supports round robin, least connection and a few others. Both work at L4, so long-lived connections (HTTP/2, gRPC, keep-alive pools) stick to the pod they first chose. For per-request balancing, use an L7 LB or a service mesh.
::::
