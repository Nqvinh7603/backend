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

OpenFeign lets you call a REST API by **declaring an interface**: add `@FeignClient` and Spring MVC annotations, and Spring generates the HTTP call. The client name is also used to find an instance through the load balancer.

| | OpenFeign | HTTP interface |
|---|---|---|
| Annotations | `@FeignClient`, `@GetMapping` | `@GetExchange` |
| Part of | Spring Cloud | Spring Framework |
| Status | Feature-complete | The path for new code |

**3 points to say:**

1. Declare an interface; write no HTTP code.
2. The client name ties into discovery and load balancing.
3. New code: consider HTTP interface.

## 1. What does the code look like?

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

Other services inject `InventoryClient` and call it like any bean.

## 2. How does Feign find the service address?

The name `inventory` goes to Spring Cloud LoadBalancer, which picks an instance. For a fixed address, add the `url` attribute.

## 3. How are timeouts and errors handled?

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

With `spring.cloud.openfeign.circuitbreaker.enabled=true` you can use `fallback` in `@FeignClient`.

## Follow-up questions

- **Must Feign be removed now?** No. Old code keeps working; it just gets no new features.
- **How is HTTP interface different?** It is also an interface, annotated with `@GetExchange`, running on `RestClient` or `WebClient`.
- **Trap:** "A Feign call is like a local method call." It is still a network call: set timeouts and survive failures.
