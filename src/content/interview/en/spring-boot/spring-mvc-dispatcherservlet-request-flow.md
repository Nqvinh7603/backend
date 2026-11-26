---
title: "Walk through the path of a request in Spring MVC via the DispatcherServlet?"
level: mid
access: free
order: 150
tags: [spring-mvc, dispatcherservlet, request-flow]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-controller-vs-restcontroller, servlet-filter-vs-handlerinterceptor, spring-restcontrolleradvice-exception-handling]
---

## Short answer

The request goes through the servlet container (Tomcat) and the filter chain, then reaches the `DispatcherServlet`. It asks the `HandlerMapping`s for a handler (controller method) plus interceptors, then uses a `HandlerAdapter` to invoke it, where argument resolvers bind parameters and message converters read/write the body. The result is either a JSON body or a view name rendered by a `ViewResolver`. If an exception occurs, `HandlerExceptionResolver`s (where `@ControllerAdvice` lives) handle it.

## Deep dive

Step by step:

1. **Filter chain** (servlet): encoding, Spring Security, CORS, logging. Runs before Spring MVC.
2. **HandlerMapping**: `RequestMappingHandlerMapping` matches URL, HTTP method, headers and `produces/consumes` against `@RequestMapping`.
3. **Interceptor `preHandle`**: can stop the request (return `false`).
4. **HandlerAdapter**: `RequestMappingHandlerAdapter` invokes the method. `HandlerMethodArgumentResolver`s build arguments (`@PathVariable`, `@RequestBody` via Jackson, `Pageable`...) and run `@Valid`.
5. **Return value handler**: `@ResponseBody` → an `HttpMessageConverter` chosen by the `Accept` header; otherwise → `ModelAndView`.
6. **`postHandle`**, view rendering, then **`afterCompletion`**.

The HandlerAdapter exists so `DispatcherServlet` does not depend on handler types (annotated methods, `HttpRequestHandler`, functional endpoints). To let controllers receive a custom argument directly (e.g. `CurrentUser user`), write a `HandlerMethodArgumentResolver` and register it via `WebMvcConfigurer`:

```java
@Configuration
class WebConfig implements WebMvcConfigurer {
    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new CurrentUserArgumentResolver());
    }
}
```

Don't add `@EnableWebMvc` to a Spring Boot app: it switches off `WebMvcAutoConfiguration`, losing Boot's Jackson setup, static resources and default converters. To customise, just implement `WebMvcConfigurer`.

## Tips & follow-ups

- Follow-up: a 406 Not Acceptable means no converter can write the type requested by `Accept`.
- Scoring point: with Tomcat each request holds a thread for this whole path; on Java 21 you can enable `spring.threads.virtual.enabled=true`.
- Know that Spring Boot 3 dropped trailing-slash matching by default: `/users/` no longer matches `/users`.
- **Common misconception:** "Spring Security is an interceptor". It is a servlet filter (`DelegatingFilterProxy`) running before the `DispatcherServlet`.
