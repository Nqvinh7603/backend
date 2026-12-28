---
title: "What is OpenFeign? How do you declare a Feign client to call another service?"
level: mid
access: pro
order: 230
subtopic: communication
tags: [openfeign, spring-cloud, http-client]
posts: [spring-cloud-config-discovery-gateway]
related: [resttemplate-vs-webclient-vs-restclient, service-discovery-eureka-vs-kubernetes, spring-cloud-loadbalancer-resilience4j-annotations]
quiz:
  question: "A team starts a new service and wants a declarative, interface-based HTTP client. What does the Spring Cloud OpenFeign documentation point to today?"
  options:
    - "OpenFeign, because many new features are coming"
    - "A hand-written proxy with `java.lang.reflect.Proxy`"
    - "Spring's HTTP interface; OpenFeign is feature-complete"
    - "Nothing else exists besides OpenFeign"
  answer: 2
  why: "The Spring Cloud OpenFeign docs call the project feature-complete, with no new features planned, and suggest moving to Spring HTTP Service Clients (HTTP interface). Existing Feign code keeps working."
  wrong:
    - "The opposite: the project is feature-complete, so no new features are added."
    - "Spring already ships HTTP interface for this job; no hand-written proxy is needed."
    - "Spring Framework's HTTP interface is the official alternative."
---

## Short answer

OpenFeign lets you call a REST API by declaring an interface with `@FeignClient`; Spring generates the HTTP call. The client name is also used to find an instance.

| | OpenFeign | HTTP interface |
|---|---|---|
| Annotations | `@FeignClient`, `@GetMapping` | `@GetExchange` |
| Part of | Spring Cloud | Spring Framework |
| Status | Feature-complete | The path for new code |

**3 points to say:**

1. Declare an interface; write no HTTP code.
2. The client name ties into discovery and load balancing.
3. New code: consider HTTP interface.

## 1. Declaring a Feign client as an interface

The order service needs `GET /stock/{sku}` from the inventory service. With Feign you only write the method signature:

```java
@SpringBootApplication
@EnableFeignClients
public class Application { }

@FeignClient("inventory")
public interface InventoryClient {
    @GetMapping("/stock/{sku}")
    Stock getStock(@PathVariable("sku") String sku);
}
```

`@EnableFeignClients` scans for these interfaces and creates the beans. Inject `InventoryClient` where you need it and call `getStock("A1")`; Feign builds the URL, sends the request and turns the JSON into a `Stock`.

No host appears anywhere in the code. The name `inventory` goes to Spring Cloud LoadBalancer, which picks a running instance. To call a fixed address, such as a partner's API, add the `url` attribute.

## 2. Configuring timeouts and fallback in Feign

Set timeouts per client, in milliseconds:

```yaml
spring:
  cloud:
    openfeign:
      client:
        config:
          inventory:
            connectTimeout: 2000
            readTimeout: 3000
```

This waits at most 2 seconds to connect and 3 seconds for data, then throws. To return a backup result instead of an error, declare `fallback` in `@FeignClient` and set `spring.cloud.openfeign.circuitbreaker.enabled=true`. Without that setting the `fallback` never runs.

## Follow-up questions

- **Must Feign be removed now?** No. Old code keeps working; the project just adds no new features. For a new service, Feign's own docs suggest HTTP interface.
- **How is HTTP interface different?** You still declare an interface, annotate it with `@GetExchange`, and it runs on `RestClient` or `WebClient` without Spring Cloud.
- **Trap:** `getStock("A1")` looks like a local method, so it easily ends up in a loop. 100 SKUs means 100 network requests, and any of them can time out.
