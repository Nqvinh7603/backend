---
title: Reviewing Spring and the web
goal: Describe the journey of one request, and answer eight common Spring questions from it.
minutes: 30
---

Spring has a great many annotations and nobody remembers them all. What you need to remember is where a request goes. Every question below belongs to a stop on that journey.

## In plain words

Picture an application form moving from desk to desk: the first checks your identity, the next checks that everything is filled in, then it is processed, then filed. Each desk sends a form back for a different reason. For a request, that reason is the **status code**.

## Try it

Describe the journey of `POST /api/expenses` aloud, then compare with the diagram:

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

A sample answer: "Spring Security checks the token's signature and expiry. The controller turns the JSON into a DTO and validates it. The service checks the date and the category, then calls `save`. That opens a transaction, Hibernate sends an `INSERT`, and I return 201 with a DTO. If there is an exception from the controller inwards, `@RestControllerAdvice` turns it into a ProblemDetail."

## Inside the machine

### Idea 1: the status code tells you where the request stopped

**How do 401, 403 and 404 differ?** 401: I do not know who you are. 403: I know who you are, but you may not do this. 404: there is no such thing. For someone else's expense the project answers 404, so as not to reveal that it exists. ([Your data is yours](https://steelreed.com/en/learn/du-lieu-cua-ai-nguoi-nay-xem/))

**The network is shaky. Is it safe to send a request again?** `GET` only reads, so yes. After repeating a `PUT` or `DELETE`, the data ends up the same as after sending it once. Repeating a `POST` may create two expenses. ([How the web works](https://steelreed.com/en/learn/web-chay-the-nao/))

### Idea 2: Spring creates objects and connects them

**What is dependency injection, and why through the constructor?** A class receives what it needs from outside instead of calling `new` itself. With a constructor, the object cannot be created if something is missing, and a test can pass in a fake. ([Dependency injection](https://steelreed.com/en/learn/dependency-injection/))

**How do Spring and Spring Boot differ?** Spring creates and connects objects, and brings libraries for web and data. Spring Boot looks at the libraries you added and configures them for you, with a server built in. ([First Spring Boot app](https://steelreed.com/en/learn/spring-boot-dau-tien/))

### Idea 3: something stands between the caller and your object

**Is there a case where `@Transactional` does nothing?** Yes: when a method calls another method **in the same class**. A stand-in object (a proxy) outside yours opens and commits the transaction, and a call through `this` never reaches it. By default it also rolls back only for unchecked exceptions. ([Transactional](https://steelreed.com/en/learn/transactional/))

### Idea 4: JPA turns objects into SQL, and you have to look at that SQL

**What is N+1?** One query fetches the list, then each row may trigger another query for something related. Fetch both in one query instead, for example with `@EntityGraph` or `JOIN FETCH`. ([Relationships and N+1](https://steelreed.com/en/learn/quan-he-va-n-plus-1/))

### Idea 5: keep and reveal only what is needed

**Why not return the entity itself?** An entity follows the table, while an API is a promise to its callers. Return the entity and every new column is exposed. ([DTOs and validation](https://steelreed.com/en/learn/dto-va-validation/))

**How do you store passwords?** Only as a BCrypt hash. It cannot be turned back, each user gets their own random part (the salt), and it is slow on purpose so that guessing is expensive. ([Sign-up and passwords](https://steelreed.com/en/learn/dang-ky-va-mat-khau/))

## Common mistakes

**Naming the annotation instead of what it does.** For `@Service`, say: "Spring sees it, creates one object and hands it to the controller that needs it".

**Saying that a JWT is encrypted.** Tokens are usually only **signed**: anyone can read them, but change one letter and the signature no longer matches. Keep secrets out of them.

## Your turn

1. Redraw the diagram on paper with its status codes, without looking.
2. Open the expense tracker and point to the class for each stop.
3. Cover the answers and say all eight.
4. Do more in [Spring Boot](https://steelreed.com/en/interview/spring-boot/), [Web & REST](https://steelreed.com/en/interview/web-api/), [JPA](https://steelreed.com/en/interview/jpa-hibernate/) and [Security](https://steelreed.com/en/interview/security/).

You are done when you can describe the journey of `POST /api/expenses` in 90 seconds.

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
