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
  wrong:
    - "IP hash only pins a client to one server. It ignores load, so a server with long requests still piles up."
    - "Sticky sessions keep a client on one machine for its session; the split is still load-blind round robin."
    - "The first server takes all the load while the rest sit idle. That is not balancing."
---

## Short answer

A load balancer (LB) sits in front of a group of identical servers and forwards each request to a healthy one. That lets you add machines as load grows, and dead machines are taken out.

```mermaid
flowchart TD
  C["Client"] -->|"DNS"| LB["Load balancer"]
  LB --> H{"Health check:<br/>which servers are up?"}
  H -->|"algorithm picks"| A["Healthy server"]
  H -.->|"removed"| X["Failed server"]
```

**3 points to say:**

1. Health checks remove broken servers.
2. Uneven request lengths: least connections.
3. Stateless apps need no sticky sessions.

## 1. The path of a request through the load balancer

The browser asks DNS and gets the LB's address; it has no idea how many servers are behind it. Meanwhile the LB regularly calls `/actuator/health/readiness` on each machine and drops any that fail several times in a row. When the request arrives, the LB picks one of the remaining machines and forwards it.

## 2. Choosing between round robin and least connections

Round robin takes servers in turn, which suits identical servers and requests that take about the same time. If the servers differ in size, or you want to send 5% of requests to a canary, add weights (weighted round robin).

When requests of a few ms mix with requests of several seconds, choose least connections. Round robin still spreads the request count evenly, but one machine can collect the long ones and pile up. Least connections avoids that by picking the machine with the fewest open connections. Hashing by key is only for when the same user must reach the same server.

## 3. A single load balancer machine can take the whole system down

The servers behind it are still healthy, but nothing can reach them. If you run it yourself, use an active-standby pair so the spare can take over. In the cloud, use a managed LB and the provider handles this.

## Follow-up questions

- **Should you use sticky sessions?** Better not. Move sessions to Redis so the LB can pick any server.
- **How do you deploy without dropping requests?** Fail readiness first, wait for the LB to stop sending and for running requests to finish, then stop the app.
- **Trap:** Open-source Nginx doesn't run periodic health checks. It only learns a server is down when a real request fails, so some users see the error first.
