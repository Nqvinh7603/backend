---
title: Reviewing Spring and the web
goal: Describe the journey of one request, and answer eight common Spring questions from it.
minutes: 30
---

Spring has a hundred or more annotations and nobody remembers them all. But every request travels much the same road. Remember that road, and whatever they ask, you know which stretch it belongs to.

## The journey of one expense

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

A good telling sounds like this:

> Spring Security checks the token's signature and expiry. The controller turns the JSON into a DTO and validates it. The service checks the date and the category, then calls `save`. That opens a transaction, Hibernate sends an `INSERT`, and I return 201 with a DTO. If there is an exception from the controller inwards, `@RestControllerAdvice` turns it into a ProblemDetail.

Listeners want to know what each thing does, so do not recite annotation names. In place of "I use `@Service`", say "Spring sees it, creates one object and hands it to the controller that needs it". Now go back to the start and stop where the questions tend to come.

## At the door

"How do 401, 403 and 404 differ?" 401 means I do not know who you are. 403 means I know who you are, but you may not do this. 404 means there is no such thing. Your project answers 404 when somebody asks for another person's expense, so as not to reveal that it exists. ([Your data is yours](https://steelreed.com/en/learn/du-lieu-cua-ai-nguoi-nay-xem/))

When you mention the token, do not say "a JWT is encrypted". It is usually only signed: anyone can read it, but change one letter and the signature no longer matches.

"How do you store passwords?" Only as a BCrypt hash. It cannot be turned back, each user gets their own random part (the salt), and it is slow on purpose so that guessing is expensive. ([Sign-up and passwords](https://steelreed.com/en/learn/dang-ky-va-mat-khau/))

"The network is shaky. Is it safe to send a request again?" `GET` only reads, so yes. After repeating a `PUT` or `DELETE`, the data ends up the same as after sending it once. Repeating a `POST` may create two expenses. ([How the web works](https://steelreed.com/en/learn/web-chay-the-nao/))

## Between the objects

"What is dependency injection, and why through the constructor?" A class receives what it needs from outside and does not call `new` itself. With a constructor, the object cannot be created if something is missing, and a test can pass in a fake. ([Dependency injection](https://steelreed.com/en/learn/dependency-injection/))

"How do Spring and Spring Boot differ?" Spring creates and connects objects, and brings libraries for web and data. Spring Boot looks at the libraries you added and configures them for you, with a server built in. ([First Spring Boot app](https://steelreed.com/en/learn/spring-boot-dau-tien/))

"Is there a case where `@Transactional` does nothing?" Yes, when a method calls another method in the same class. A stand-in object (a proxy) outside yours opens and commits the transaction, and a call through `this` never reaches it. By default it also rolls back only for unchecked exceptions. ([Transactional](https://steelreed.com/en/learn/transactional/))

## Down to the database and back

"What is N+1?" One query fetches the list, then each row may trigger another query for something related. The cure is to fetch both in one query, for example with `@EntityGraph` or `JOIN FETCH`. ([Relationships and N+1](https://steelreed.com/en/learn/quan-he-va-n-plus-1/))

"Why not return the entity itself?" An entity follows the table, while an API is a promise to its callers. Return the entity and every column the table gains is exposed. ([DTOs and validation](https://steelreed.com/en/learn/dto-va-validation/))

## Your turn

1. Redraw the picture on paper with its status codes, without looking.
2. Open the expense tracker and point to the class for each stop.
3. Answer the eight questions in quotation marks aloud.
4. Do more in [Spring Boot](https://steelreed.com/en/interview/spring-boot/), [Web & REST](https://steelreed.com/en/interview/web-api/), [JPA](https://steelreed.com/en/interview/jpa-hibernate/) and [Security](https://steelreed.com/en/interview/security/).

Describing the journey of `POST /api/expenses` in 90 seconds is the goal.

## Check yourself

::::deep[A service has a field `private Long currentUserId` to remember who is calling. What happens with two users at the same time?]
By default Spring creates **one** service object for the whole application, so both requests share that field. One user may see the other's data.
::::

::::deep[Why can checks in the browser not replace `@Valid`?]
Anyone can call the API with `curl` and skip the web page.
::::

::::deep[What is wrong with returning 200 and the text "error" in the JSON?]
Programs that call the API look at the status code first. They see 200 and carry on as if it had worked.
::::

## When an interviewer asks

:::interview[What happens between sending POST /api/expenses and getting the answer?]{level=junior}
**The request passes Spring Security, then the controller, service and repository, reaches PostgreSQL, and comes back as 201 with a DTO.**

A bad token stops at 401, bad data at 400. This request writes only once, inside the transaction of `save`. A method that writes several times, such as merging categories, needs `@Transactional` in the service, so that a failure halfway leaves nothing half done.
:::
