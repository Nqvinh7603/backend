---
title: "MongoDB: when do you embed and when do you reference? An order with its items, a post with comments that grow forever?"
level: junior
access: pro
order: 810
subtopic: mongodb
tags: [mongodb, nosql, data-modeling, schema-design]
posts: [chon-database-sql-nosql-newsql]
related: [json-column-vs-relational-columns, when-to-denormalize-sql-schema, mongodb-atomic-update-stock-decrement]
quiz:
  question: "A post has comments that grow forever; a popular post has hundreds of thousands. How do you store the comments?"
  options:
    - "Embed them all in the post, because one read returns everything"
    - "A separate collection, each comment holding `postId`"
    - "Embed them all, because a document has no size limit"
    - "Each comment as its own field of the post"
  answer: 1
  why: "The comment array has no limit, and a document holds at most 16 MiB. Keep comments in their own collection with `postId`; the post can keep the latest few to show at once."
  wrong:
    - "One read is handy, but the document grows with every comment and reaches the 16 MiB limit."
    - "There is a limit: a document holds at most 16 MiB."
    - "It is still one document. It grows just as it does with an array."
---

## Short answer

Embedding puts the child data inside the parent document. Referencing keeps it in another collection and stores an id. Embed what is read together and bounded; reference an array that grows forever.

| | Embed | Reference |
|---|---|---|
| Example | Items of an order | Comments of a post |
| Read | 1 query | 2 queries |
| Number of children | Bounded | Grows forever |

**3 points to say:**

1. Read together: embed.
2. Unbounded array: reference.
3. A document holds at most 16 MiB.

## 1. Embedding items in the order document

A customer buys one keyboard and two mice. Both items go inside the order:

```js
db.orders.insertOne({
  _id: 1001, userId: 7, status: "PAID",
  items: [
    { productId: 55, name: "Keyboard", price: 450000, qty: 1 },
    { productId: 81, name: "Mouse", price: 200000, qty: 2 }
  ]
})
```

The order page needs a single read. A write to one document is atomic, so you never end up with a saved order that is missing its items, and no transaction is needed.

## 2. Referencing comments that grow without limit

A document holds at most 16 MiB. For a post with 300,000 comments, that leaves about 55 bytes each, less than a sentence. It hurts well before the limit too, because opening the post drags the whole array along.

So comments get their own collection, each holding `postId`, and you fetch 20 at a time:

```js
db.comments.find({ postId: 42 }).sort({ createdAt: -1 }).limit(20)
```

## 3. Partial embedding: keep the three latest comments

You can embed a small, bounded part: the post keeps its 3 latest comments and a `commentCount` to show at once, and the rest live in `comments`. In exchange, the same comment sits in two places. When someone edits or deletes it, the app has to change both.

## Follow-up questions

- **Any limit besides 16 MiB?** Documents can nest at most 100 levels deep.
- **If a product is renamed, do old orders change?** No. The order keeps a copy from the time of purchase, which is right for an order.
- **Change an order and take stock at once?** Those are two documents, so you need a multi-document transaction: it needs a replica set and costs more than a single-document write.
- **Trap:** Embedding everything because it's MongoDB. An array of ten looks fine in testing; in production it keeps growing until writes are rejected for passing 16 MiB.
