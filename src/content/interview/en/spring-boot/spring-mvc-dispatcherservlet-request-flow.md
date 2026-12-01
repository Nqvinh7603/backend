---
title: "Walk through the path of a request in Spring MVC via the DispatcherServlet?"
level: mid
access: free
order: 350
subtopic: web-mvc
tags: [spring-mvc, dispatcherservlet, request-flow]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-controller-vs-restcontroller, servlet-filter-vs-handlerinterceptor, spring-restcontrolleradvice-exception-handling]
quiz:
  question: "You want to add an interceptor and a converter to a Spring Boot app. What goes wrong if you put `@EnableWebMvc` on a config class?"
  options:
    - "Nothing: that is the standard way to customize MVC"
    - "Interceptors start running before filters instead of after"
    - "Every controller switches to returning views instead of JSON"
    - "It turns off Boot's MVC auto-config; just implement `WebMvcConfigurer`"
  answer: 3
  why: "`@EnableWebMvc` imports manual MVC config, so `WebMvcAutoConfiguration` backs off and you lose defaults like static resources and converters. Implementing `WebMvcConfigurer` adds to them and keeps the defaults."
---

## Short answer

The request passes the **filter chain** to **`DispatcherServlet`**; it asks **`HandlerMapping`** for the controller, uses a **`HandlerAdapter`** to call the method, then writes JSON or renders a view. Exceptions go to a **`HandlerExceptionResolver`**, which is where `@ControllerAdvice` lives.

```mermaid
flowchart TD
  F["Filter chain"] --> D["DispatcherServlet"]
  D --> M["HandlerMapping<br/>controller + interceptors"]
  M --> A["HandlerAdapter<br/>bind args, call method"]
  A --> C["Message converter<br/>writes JSON"]
  A -->|"exception"| E["HandlerExceptionResolver<br/>@ControllerAdvice"]
```

**3 points to say:**

1. Filters → **DispatcherServlet** → **HandlerMapping** → interceptors → **HandlerAdapter** → converter or view.
2. **Argument resolvers** bind parameters, **message converters** read/write the body.
3. Exceptions go through **`HandlerExceptionResolver`** (`@ControllerAdvice`); customize with **`WebMvcConfigurer`**, don't add `@EnableWebMvc`.

## 1. What are the steps?

1. **Filter chain** (servlet): encoding, Spring Security, CORS, logging. Runs before Spring MVC.
2. **HandlerMapping**: `RequestMappingHandlerMapping` matches URL, HTTP method, headers, `produces/consumes`.
3. **Interceptor `preHandle`**: return `false` to stop the request.
4. **HandlerAdapter**: calls the method; `HandlerMethodArgumentResolver`s build parameters (`@PathVariable`, `@RequestBody` via Jackson, `Pageable`) and run `@Valid`.
5. **Return value**: `@ResponseBody` → an `HttpMessageConverter` chosen by the `Accept` header; otherwise → `ModelAndView`.
6. **`postHandle`**, view rendering, **`afterCompletion`**.

## 2. What is the HandlerAdapter for?

So that `DispatcherServlet` **doesn't depend on the handler type**: annotated methods, `HttpRequestHandler`s and functional endpoints are all called through a matching adapter.

## 3. Want a controller to take a custom parameter?

Write a `HandlerMethodArgumentResolver` and register it through `WebMvcConfigurer`:

```java
@Configuration
class WebConfig implements WebMvcConfigurer {
    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new CurrentUserArgumentResolver());   // controllers receive CurrentUser directly
    }
}
```

## 4. Why not add `@EnableWebMvc`?

It **switches off `WebMvcAutoConfiguration`**: you lose Boot's Jackson setup, static resources and default message converters. To customize, just implement `WebMvcConfigurer`.

## Follow-up questions

- **A 406 Not Acceptable?** No converter can write the type the `Accept` header asks for.
- **How many threads per request?** With Tomcat, one thread for the whole flow; since Java 21 (now Java 25 LTS) you can turn on `spring.threads.virtual.enabled=true`.
- **Does `/users/` still match `/users`?** No. Since Spring Framework 6 (Boot 3), trailing slashes no longer match by default.
- **Trap:** "Spring Security is an interceptor." It's a servlet filter (`DelegatingFilterProxy`) that runs before `DispatcherServlet`.
