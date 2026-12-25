---
status: hidden
title: "When would you choose gRPC or GraphQL over REST?"
level: senior
access: pro
order: 340
subtopic: protocols
tier: extended
tags: [grpc, graphql, rest, protobuf]
posts: [giao-tiep-dong-bo-rest-grpc-http2, thiet-ke-rest-api-spring-boot, thiet-ke-rest-api-nang-cao]
related: [http2-http3-vs-http1, l4-vs-l7-load-balancer, rest-api-versioning-breaking-changes]
quiz:
  question: "A team picks GraphQL for its mobile and web apps. What is the most common server-side performance risk?"
  options:
    - "N+1 queries in resolvers; counter it with DataLoader and query cost limits"
    - "Each field needs its own HTTP round trip from client to server"
    - "Binary Protobuf payloads are hard for browsers to parse"
    - "The server always returns every field, even ones the client did not select"
  answer: 0
  why: "Nested resolvers easily hit the DB once per item (N+1), so batch with DataLoader. GraphQL lets clients pick fields in one round trip, so those two options state the opposite."
  wrong:
    - "The opposite: one GraphQL query fetches many fields and resources in a single round trip."
    - "Binary Protobuf belongs to gRPC. GraphQL normally returns JSON over HTTP, which browsers read fine."
    - "GraphQL returns only the fields the client selects. Over-fetching is the REST problem GraphQL was made to solve."
---

## Short answer

**REST** is the default for public APIs; **gRPC** fits **internal service calls**; **GraphQL** fits when **many kinds of clients** need differently shaped data.

```mermaid
flowchart TD
  Q{"who calls the API?"} -->|"browser, partners"| R["REST + JSON"]
  Q -->|"internal services"| G["gRPC"]
  Q -->|"many clients, complex UI"| GQ["GraphQL"]
  R -->|"mobile needs 5 APIs"| B["BFF aggregates"]
```


**3 points to say:**

1. REST is simple and uses HTTP caching.
2. gRPC is small, fast and strictly typed.
3. GraphQL must guard against N+1.

## 1. How do the three compare?

Like three ways to order food: a fixed menu (REST), calling the kitchen by dish code (gRPC), picking each item onto one tray yourself (GraphQL).

| | REST | gRPC | GraphQL |
|---|---|---|---|
| Fits | Public APIs | Service to service | Many clients, complex UIs |
| Contract | OpenAPI (optional) | `.proto` required | Schema required |
| Cache | Built-in HTTP cache | No | Hard |
| Risk | Over/under-fetching | Needs an L7 LB | N+1, expensive queries |

## 2. Adding Protobuf fields without breaking old clients?

```protobuf
message Order {
  int64 id = 1;
  reserved 3;            // removed field: never reuse the number
  string currency = 4;   // new field: new number, old clients ignore it
}
```

## 3. A mobile screen needs 5 API calls?

- **BFF** (Backend for Frontend): combine the 5 calls into one endpoint for that screen. Simple, keeps HTTP caching.
- **GraphQL**: when many screens and clients hit the same problem; needs DataLoader and query depth limits.

## Follow-up questions

- **A common architecture?** REST/GraphQL outside, gRPC inside.
- **What should the choice rest on?** The team, tools and debugging skills, not just benchmarks.
- **Trap:** "gRPC is always faster than REST, replace everything." When the DB dominates latency, the difference is negligible.
