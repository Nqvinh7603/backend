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

A **load balancer** sits in front of identical servers and **sends each request to a healthy one** using an **algorithm**. It enables **horizontal scaling** and raises **availability**: dead machines are dropped.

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

## 1. What steps does a request go through?

Like supermarket checkouts: a coordinator sends shoppers to open tills with the shortest queue.

1. DNS points the domain at the LB.
2. The LB filters servers via **health checks**: calling `/actuator/health/readiness` periodically.
3. It picks a server by algorithm and forwards the request.

## 2. Which algorithms exist?

| Algorithm | Fits when |
|---|---|
| Round robin (in turn) | Identical servers, even requests |
| Weighted round robin | Different server sizes, 5% canary |
| Least connections | Very uneven request durations |
| Hash by key | Same user must hit the same server |

Round robin spreads **request counts**, not **load**: servers stuck with long requests pile up.

## 3. Is the LB a single point of failure?

Yes, if it's one machine. Run an **active–standby pair** or use the cloud's **managed LB**.

## Follow-up questions

- **Sticky sessions?** Avoid; move sessions to Redis so the LB can choose freely.
- **Deploy without dropping requests?** Fail readiness first, let the LB drain connections, then stop.
- **Trap:** "Nginx actively health checks servers." The open-source version only checks passively via real requests.
