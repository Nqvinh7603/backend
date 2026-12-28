---
title: Reviewing Spring and the web
goal: Describe the journey of one request, and answer eight common Spring questions from it.
minutes: 30
---

Spring has a great many annotations and you do not need to remember them all. Most requests go through the same steps: Spring Security, controller, service, repository, database. Remember that order and you will know which step each question belongs to.

## The path of a request in Spring Boot

Say aloud what happens when somebody sends `POST /api/expenses`, then compare with the picture:

```mermaid
flowchart TD
    A["Request over HTTPS"] --> B["Spring Security: valid token?"]
    B -->|"no"| X["401"]
    B --> C["Controller: JSON to DTO, @Valid"]
    C -->|"bad data"| Y["400"]
    C --> D["Service: rules, finds the category"]
    D -->|"breaks a rule"| Y
    D --> E["Repository: opens a transaction, runs SQL"]
    E --> F["PostgreSQL"]
    F --> G["201 and a DTO come back"]
```

A good answer sounds like this:

> Spring Security checks the token's signature and expiry. The controller turns the JSON into a DTO, an object that only holds data, and validates it. The service checks the date and the category, then calls `save`. That opens a transaction, Hibernate sends an `INSERT`, and I return 201 with a DTO. If there is an exception from the controller inwards, `@RestControllerAdvice` turns it into a ProblemDetail, a standard JSON format for errors.

Interviewers want to know what each part does, so do not just recite annotation names. In place of "I use `@Service`", say "Spring sees `@Service`, creates one object and passes it to the controller that needs it". The next sections answer the questions that often come up at each step.

## Questions on 401, 403, 404, passwords and retrying requests

"How do 401, 403 and 404 differ?" 401 means the server does not know who the caller is. 403 means it knows, but the caller does not have permission. 404 means the data was not found. Your project answers 404 when somebody asks for another person's expense, so as not to reveal that it exists. ([Your data is yours](https://steelreed.com/en/learn/du-lieu-cua-ai-nguoi-nay-xem/))

When you mention the token, do not say "a JWT is encrypted". It is usually only signed: anyone can read it, but change one letter and the signature no longer matches.

"How do you store passwords?" Only as a BCrypt hash, a string calculated from the password that cannot be turned back into it. Each password gets its own random part (the salt), and BCrypt is slow on purpose so that guessing passwords takes a long time. ([Sign-up and passwords](https://steelreed.com/en/learn/dang-ky-va-mat-khau/))

"The network is shaky. Is it safe to send a request again?" `GET` only reads, so yes. After repeating a `PUT` or `DELETE`, the data ends up the same as after sending it once, which is called idempotent. Repeating a `POST` may create two expenses. ([How the web works](https://steelreed.com/en/learn/web-chay-the-nao/))

## Questions on dependency injection and @Transactional

"What is dependency injection, and why through the constructor?" A class receives the objects it needs from outside and does not call `new` itself. With a constructor, the object cannot be created if something is missing, and a test can pass in a fake object. ([Dependency injection](https://steelreed.com/en/learn/dependency-injection/))

"How do Spring and Spring Boot differ?" Spring creates objects and passes them to each other, and has libraries for web and data. Spring Boot looks at which libraries you added and configures them for you, with a web server built into the app. ([First Spring Boot app](https://steelreed.com/en/learn/spring-boot-dau-tien/))

"Is there a case where `@Transactional` does nothing?" Yes, when a method calls a `@Transactional` method in the same class. Spring wraps your object in another object, called a proxy, and the proxy is what opens and commits the transaction. A call through `this` does not go through the proxy. By default it also rolls back only for unchecked exceptions. ([Transactional](https://steelreed.com/en/learn/transactional/))

## Questions on N+1, entities and DTOs

"What is N+1?" One query fetches a list of N rows, then each row runs another query for related data. The fix is to fetch both in one query, for example with `@EntityGraph` or `JOIN FETCH`. ([Relationships and N+1](https://steelreed.com/en/learn/quan-he-va-n-plus-1/))

"Why not return the entity itself?" An entity has fields that correspond to the table's columns. If you return it directly, every field you add is exposed in the JSON. A DTO contains only the fields you choose. ([DTOs and validation](https://steelreed.com/en/learn/dto-va-validation/))

## Your turn

1. Redraw the picture on paper with its status codes, without looking.
2. Open the expense tracker and point to the class for each step.
3. Answer the eight questions in quotation marks aloud.
4. Do more in [Spring Boot](https://steelreed.com/en/interview/spring-boot/), [Web & REST](https://steelreed.com/en/interview/web-api/), [JPA](https://steelreed.com/en/interview/jpa-hibernate/) and [Security](https://steelreed.com/en/interview/security/).

The goal is to describe the path of `POST /api/expenses` in 90 seconds.

## Check yourself

::::deep[A service has a field `private Long currentUserId` to remember who is calling. What happens with two users at the same time?]
By default Spring creates **one** service object for the whole application, so both requests share that field. One user may see the other's data.
::::

::::deep[Why can checks in the browser not replace `@Valid`?]
Anyone can call the API directly with `curl`, without using the web page.
::::

::::deep[What is wrong with returning 200 and the text "error" in the JSON?]
Programs that call the API look at the status code first. They see 200 and carry on as if it had worked.
::::

## When an interviewer asks

:::interview[What happens between sending POST /api/expenses and getting the answer?]{level=junior}
**The request passes Spring Security, then the controller, service and repository, reaches PostgreSQL, and comes back as 201 with a DTO.**

A bad token stops at 401, bad data at 400. This request writes only once, inside the transaction of `save`. A method that writes several times, such as merging categories, needs `@Transactional` in the service, so that a failure halfway leaves nothing half done.
:::
