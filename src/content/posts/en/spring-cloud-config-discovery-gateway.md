---
title: "Service discovery, central config and gateways: platform or library (Spring Cloud)"
description: "With hard-coded addresses, new machines get no calls and dead ones still do. How a service registry works, why half the requests kept failing for 200 seconds with one in place, and when to let Kubernetes do the job instead of Spring Cloud."
date: 2026-11-19
area: spring
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [spring-cloud, eureka, api-gateway, config-server, service-discovery]
---

:::summary
When services call each other, something has to keep the list of machines that are alive, and that list is always a little behind. So the caller still needs short timeouts, and retries for requests that are safe to repeat. If you already run on Kubernetes, let it find machines and hand out configuration, and keep only the gateway from Spring Cloud if you need it.
:::

::::sheet
### The parts of Spring Cloud
Spring Cloud projects ship together on a **release train**. Version 2025.1 goes with Boot 4.0/4.1, and 2026.0 goes with Boot 4.2.

| Problem | Spring Cloud | On Kubernetes |
| --- | --- | --- |
| Central configuration | Config Server | ConfigMap, Secret |
| Find running instances | Eureka | Service + DNS |
| Single entry point | Gateway | Ingress or still Gateway |

### Config Server serves configuration from Git
Services fetch configuration at startup through `spring.config.import`, and changing it at runtime needs a refresh call.

- `@RefreshScope` recreates beans on `POST /actuator/refresh`.
- DataSource, port and thread pools usually need a restart.
- Encrypt passwords with `{cipher}`, or better, keep them in Vault.
- If the Config Server is down, new instances fail unless the import is `optional:`.

### Eureka stores instance addresses
Eureka only keeps a list of addresses and doesn't forward requests. Each instance sends a heartbeat every 30 seconds. It favours availability (**AP**), so the list can be tens of seconds old.

```mermaid
flowchart TD
  O["order-service"] -->|"heartbeat 30 s"| E["Eureka registry"]
  E -->|"fetch every 30 s"| L["LoadBalancer cache 35 s"]
  G["Gateway lb://order-service"] --> L
  L -->|"round robin"| O
```

### Self-preservation keeps dead instances
After `kill -9` on one of two instances, 98 of 194 requests failed. Heartbeats fell below 85%, so Eureka entered **self-preservation** and kept the dead one.

```text
no retry: ok=96  fail=98
Retry=2:  ok=40  fail=0
```

### Routes, predicates and filters in Spring Cloud Gateway
A predicate picks the route, then filters rewrite the path, authenticate, rate-limit or retry. The gateway only does shared work and holds no business logic.

```text
uri=lb://order-service
predicates[0]=Path=/api/orders/**
filters[0]=StripPrefix=1
filters[1]=Retry=2
```

### Choosing Spring Cloud or Kubernetes
Spring Cloud runs inside the Java app, and Kubernetes runs outside it. On Kubernetes, drop Eureka and usually the Config Server, and keep Gateway if needed.

- A library in the app picks instances and retries.
- Kubernetes works for any language and skips pods whose readiness check fails.
- Don't run two service discovery systems side by side.

### Remember
- Service discovery always needs timeouts and retries with it.
- Without `@LoadBalanced`, calling a service by name gives `UnknownHostException`.
- Ribbon, Hystrix and Zuul 1 are retired, and only Eureka is maintained.
- A Spring Cloud version that doesn't match Boot usually causes `ClassNotFoundException`.
### Interview points
- Does Eureka forward requests? → No, it only keeps the address list and callers pick a machine.
- One instance died and half the requests still fail? → Self-preservation keeps it listed, so callers need retries.
- The gateway sometimes freezes for seconds? → A filter runs blocking code on the event loop.
### Common mistakes
- Calling JDBC or `Thread.sleep` in a WebFlux gateway filter.
- Turning on gateway retries for non-idempotent requests such as POST.
- Believing Eureka knows an instance returning 500 is broken.
::::

`payment-service` calls `order-service` through a list of six `host:port` addresses in a config file. On Friday evening traffic climbs and the system adds two machines by itself. They get no requests all night, because their addresses aren't in the file. That same evening one of the old machines dies, and one call in six keeps going to it.

Editing the file and deploying again helps for a day. Machines are added and removed all the time, so each one has to register its own address in the list.

## Service discovery with Kubernetes and Eureka

The idea is to call each other by name. Wherever `order-service` starts, it reports that address to a shared place, and callers ask that place. This is called service discovery. Either the platform does this work, or a library inside the app does.

```mermaid
flowchart LR
  A["Call a service by name"] --> P["Platform: K8s DNS, ConfigMap, mesh"]
  A --> L["Library: Eureka, Config Server, Resilience4j"]
  P --> R["The caller still needs timeout + retry"]
  L --> R
```

The first way is to leave it to the platform. In Kubernetes you call `http://order-service`, and the cluster's DNS and Service take the request to a pod that is ready, whatever language the app is written in. The second way is a library inside the app, and in Java the familiar one is Spring Cloud's Eureka. Each machine registers itself and reports every 30 seconds that it is still alive. Eureka is only a service registry: it keeps the list of addresses and never forwards requests. Callers download the list and pick a machine themselves.

With Eureka, calling from code needs a `RestClient.Builder` marked `@LoadBalanced`. Forget it and `http://order-service` goes to DNS, and you get an `UnknownHostException`.

## Eureka still returns a dead instance after kill -9

Put two `order-service` machines behind a gateway with Eureka, `kill -9` one of them, and keep calling for 200 seconds. The result was 96 successes and 98 failures. For more than three minutes, about half the requests still went to the dead machine.

A machine that dies suddenly has no time to say so. Eureka only notices after 90 seconds without a signal, and it sweeps once every 60 seconds. The gateway keeps its own copy of the list and refreshes it every 30 seconds. The component that picks a machine (the LoadBalancer) has another cache of 35 seconds.

There is one more reason here. Losing one of two machines halves the number of signals, which is below the 85% threshold. Eureka assumes its own network may be broken and stops removing entries, so as not to drop machines that are fine. This mode is called self-preservation. It makes sense with a few hundred machines; with two, the dead one stays in the registry for good.

You can shorten these numbers, but you can't bring them to zero. Every registry is a little behind, including the one in Kubernetes, where the delay is just shorter. The caller has to take care of what's left.

## Retry on another instance in Spring Cloud Gateway

```properties
# order-service: fetch config at startup, register with Eureka
spring.application.name=order-service
spring.config.import=optional:configserver:http://config:8888
eureka.client.service-url.defaultZone=http://localhost:18761/eureka

# gateway: route by service name, retry when an instance is dead
spring.cloud.gateway.server.webflux.routes[0].id=orders
spring.cloud.gateway.server.webflux.routes[0].uri=lb://order-service
spring.cloud.gateway.server.webflux.routes[0].predicates[0]=Path=/orders/**
spring.cloud.gateway.server.webflux.routes[0].filters[0]=Retry=2
spring.cloud.gateway.server.webflux.httpclient.connect-timeout=500
spring.cloud.gateway.server.webflux.httpclient.response-timeout=2s
# kill -9 one instance: ok=40 fail=0
```

With `Retry=2` added and the experiment repeated, all 40 calls succeed even though the dead machine is still in the registry. Each attempt goes through the machine picker again, so the next one lands on a machine that is alive. The 500 ms connect timeout keeps a failed call from holding the customer up.

By default this filter only retries GET requests, and you should leave it that way. `POST /payments` may have taken the money before the connection broke. Retry in one layer only, too: if the gateway tries 3 times and the service inside tries 3 times, one click becomes 9 calls into a system that is already weak. How to choose timeouts, and when to stop calling altogether, is in the [post on timeouts, retries and circuit breakers](https://steelreed.com/en/posts/timeout-retry-va-circuit-breaker/).

A gateway on WebFlux serves a great many requests with very few threads. One filter that calls JDBC is enough to leave every route waiting. If your team is used to blocking code, choose the MVC version of the gateway.

## Drop Eureka and Config Server on Kubernetes

With Kubernetes in place I drop Eureka, and usually the Config Server as well, because ConfigMaps and Secrets are enough. If you run two service discovery systems side by side, their lists can disagree. The gateway depends: if all you need is TLS and routing by path, an Ingress or the Gateway API will do; if you need logic in Java, keep Spring Cloud Gateway.

On virtual machines, with all services in Java and nobody to run Kubernetes, Eureka and the Config Server are still worth using. The Config Server reads from Git, so you get a history of changes.

Before copying configuration from the web, check the version numbers. Spring Cloud 2026.0 goes with Boot 4.2, and 2025.1 goes with Boot 4.0 and 4.1. When they don't match, the app usually dies at startup with a `ClassNotFoundException`.

## Exercises

### Exercise 1: Review a Spring Cloud Gateway config

An AI writes this, with the note "fault tolerant: retries every request 3 times, checks quotas in a filter":

```properties
spring.cloud.gateway.routes[0].uri=lb://payment-service
spring.cloud.gateway.routes[0].predicates[0]=Path=/api/payments/**
spring.cloud.gateway.routes[0].filters[0].name=Retry
spring.cloud.gateway.routes[0].filters[0].args.retries=3
spring.cloud.gateway.routes[0].filters[0].args.methods=GET,POST
# QuotaFilter: reads quotas with JdbcTemplate
spring.cloud.gateway.routes[0].filters[1]=QuotaFilter
```

There are three bugs. Which one is the most dangerous?

::::deep[Solution to Exercise 1]
The most dangerous is retrying `POST /api/payments`. The request may have taken the money before the connection was lost, and sending it again takes it twice. Retry GET only, or require an idempotency key.

`QuotaFilter` calls JDBC on the event loop. A few slow requests occupy all the `reactor-http-nio-*` threads and every route stops. Use `RequestRateLimiter` with reactive Redis, or move to the MVC gateway.

The prefix is out of date. Current versions read `spring.cloud.gateway.server.webflux.routes`, so these routes are never loaded and every request gets a 404. Ironically, that is what keeps the other two bugs from doing harm yet.
::::

### Exercise 2: Turn off self-preservation and shorten the Eureka lease

After the 98-of-194 incident, a colleague suggests turning off self-preservation and cutting the lease from 90 seconds to 10, "so we don't need retries". What do you answer?

::::deep[Solution to Exercise 2]
The dead machine would disappear sooner, but you'd still have more than ten seconds of errors, plus the two caches in the gateway and the LoadBalancer. Trying again on another machine helps from the very first request.

It has a risk of its own: after a 10-second network interruption, Eureka removes machines that are perfectly healthy, turning a small incident into a big one.

Suggest the other order: `Retry=2` for GET and a 500 ms connect timeout, then repeat the same `kill -9` experiment and look at the numbers together. With only a few machines, turning off self-preservation can be acceptable, but do it afterwards.
::::

## Useful phrases for interviews

- "Eureka is just a registry; it never forwards requests."
- "Every layer caches, so the caller's view of instances always lags reality."
- "Self-preservation kept the dead instance in the registry, so we fixed it on the caller side with timeouts and retries."
- "Without @LoadBalanced the service name is treated as a hostname."
- "The gateway only does cross-cutting work: routing, authentication, rate limiting."
- "Blocking calls on the event loop froze every route."
- "On Kubernetes we use Service DNS and ConfigMaps, and keep Resilience4j for circuit breaking."
- "Our release train has to match the Spring Boot line."
- "Hard-coded settings on six hosts caused config drift."
