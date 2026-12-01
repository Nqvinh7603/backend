---
title: "When would you choose gRPC or GraphQL over REST?"
level: senior
access: pro
order: 340
subtopic: protocols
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
---

## Short answer

**REST + JSON** is the default for public and browser APIs; **gRPC** fits **internal service-to-service** calls; **GraphQL** fits when **many kinds of clients** need differently shaped data from many sources.

```mermaid
flowchart TD
  Q{"who calls the API?"} -->|"browser, partners"| R["REST + JSON"]
  Q -->|"internal services"| G["gRPC"]
  Q -->|"many clients, complex UI"| GQ["GraphQL"]
  R -->|"mobile needs 5 APIs"| B["BFF aggregates"]
```

**3 points to say:**

1. **REST**: simple, easy to debug, uses **HTTP caching**.
2. **gRPC**: Protobuf over HTTP/2, small payloads, **strict types**, streaming; evolve by **adding new tags only**, `reserved` on removal.
3. **GraphQL**: clients pick fields, one round trip; guard against **N+1** (DataLoader) and cap query cost.

## 1. How do the three compare?

| Criterion | REST | gRPC | GraphQL |
|---|---|---|---|
| Fits | Public APIs, browsers | Service-to-service | Many clients, complex UIs |
| Contract | OpenAPI (optional) | `.proto` required | Schema required |
| Caching | Native HTTP caching | No | Hard (usually POST) |
| Streaming | Separate SSE/WebSocket | Built-in, bidirectional | Subscriptions |
| Risks | Over/under-fetching | Needs L7 LB, awkward from browsers | Resolver N+1, expensive queries |

## 2. How does JSON differ from Protobuf?

- **JSON**: self-describing text, readable, optional schema.
- **Protobuf**: binary, based on **numeric tags** in a `.proto` file; usually **3–10× smaller** and faster to parse, but not human-readable and schema-dependent.

## 3. How do you evolve Protobuf without breaking old clients?

```protobuf
message Order {
  int64 id = 1;
  string status = 2;
  reserved 3;            // removed field: never reuse the number
  string currency = 4;   // new field: new tag, old clients ignore it
}
```

Only add fields with new tags, **never change tag numbers or types**, and `reserved` both number and name on removal. Check with `buf breaking` in CI.

## 4. A mobile screen needs 5 API calls?

- **BFF** (Backend for Frontend): aggregate the 5 internal calls in parallel into one screen-specific endpoint. Simple, keeps HTTP caching.
- **GraphQL**: when many screens and clients hit the same problem. More flexible, but needs **DataLoader** against N+1 and depth/cost limits on queries.

## Follow-up questions

- **A common architecture?** REST/GraphQL at the edge, gRPC inside, a gateway translating (gRPC-JSON transcoding).
- **What to watch with gRPC?** Set a **deadline** on every call; without one the default is to wait forever.
- **How do you choose?** By team and ecosystem (tooling, observability, debugging skills), not just benchmarks.
- **Trap:** "gRPC is always faster than REST, so replace everything." With small payloads and DB-dominated latency, the gain is negligible next to the extra operational cost.

::::deep[Why gRPC is usually faster, and how to read "5–10× faster"]
Four sources of difference:

- **Binary payloads**: Protobuf sends numeric tags instead of field names and skips text parsing; `{"order_id":12345,"amount":100.5}` is about 33 bytes of JSON versus roughly 10 bytes of Protobuf.
- **HTTP/2 multiplexing**: many concurrent calls on one connection. HTTP/1.1 has keep-alive so connections are reused, but each connection carries **only one request at a time**, so clients need a pool of connections.
- **Header compression (HPACK)**: repeated headers aren't resent verbatim.
- **Generated stubs**: no dynamic JSON mapping layer.

The 5–10× figure comes from pure serialisation benchmarks. In a real request where the DB takes 20 ms, saving a few hundred microseconds is barely visible. gRPC pays off most with **very many calls, large payloads**, or streaming.
::::
