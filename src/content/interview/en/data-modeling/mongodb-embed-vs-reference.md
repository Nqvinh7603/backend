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

**Embed** means the child data sits inside the parent document. **Reference** means it sits in another collection and you keep an id. Embed what is read together and bounded; reference an array that grows forever.

| | Embed | Reference |
|---|---|---|
| Example | Items of an order | Comments of a post |
| Read | 1 query | 2 queries |
| Number of children | Bounded | Grows forever |

**3 points to say:**

1. Read together: embed.
2. Unbounded array: reference.
3. A document holds at most 16 MiB.

## 1. Why do the items sit inside the order?

An order has a few items and they are always read with it. A write to one document is atomic, so the order and its items are saved together, with no transaction.

```js
db.orders.insertOne({
  _id: 1001, userId: 7, status: "PAID",
  items: [
    { productId: 55, name: "Keyboard", price: 450000, qty: 1 },
    { productId: 81, name: "Mouse", price: 200000, qty: 2 }
  ]
})
```

## 2. Why do comments stay out of the post?

A popular post can have hundreds of thousands of comments. As the array grows, the document reaches the 16 MiB limit. Keep comments in their own collection, each holding `postId`:

```js
db.comments.find({ postId: 42 }).sort({ createdAt: -1 }).limit(20)
```

## 3. Is there a middle way?

Yes: embed a bounded part. The post keeps the 3 latest comments and a `commentCount` to show at once, and the rest live in `comments`.

The price: the same data lives in two places and the app has to keep them in step.

## Follow-up questions

- **How big can a document be?** 16 MiB and 100 nested levels.
- **If a product is renamed, do old orders change?** No. The order keeps a copy from the time of purchase, and for orders that is what you want.
- **Change an order and take stock at once?** Those are two documents, so you need a multi-document transaction: it needs a replica set and costs more than a single-document write.
- **Trap:** "It is MongoDB, so embed everything." An array with no bound pushes the document to the 16 MiB limit.
