---
title: "MongoDB: khi nào embed, khi nào reference? Đơn hàng với các món, bài viết với comment tăng mãi thì sao?"
level: junior
access: pro
order: 810
subtopic: mongodb
tags: [mongodb, nosql, data-modeling, schema-design]
posts: [chon-database-sql-nosql-newsql]
related: [json-column-vs-relational-columns, when-to-denormalize-sql-schema, mongodb-atomic-update-stock-decrement]
quiz:
  question: "Bài viết có comment tăng mãi, bài hot có hàng trăm nghìn comment. Lưu comment thế nào?"
  options:
    - "Embed hết vào bài viết, vì đọc một lần là có đủ"
    - "Collection riêng, mỗi comment giữ `postId`"
    - "Embed hết, vì document không có giới hạn kích thước"
    - "Mỗi comment là một field riêng của bài viết"
  answer: 1
  why: "Mảng comment không có giới hạn, còn document tối đa 16 MiB. Để comment ở collection riêng và giữ `postId`; bài viết có thể giữ vài comment mới nhất để hiện ngay."
  wrong:
    - "Đọc một lần thì tiện, nhưng document lớn dần theo số comment và chạm trần 16 MiB."
    - "Có giới hạn: một document tối đa 16 MiB."
    - "Vẫn là một document. Nó lớn dần y như khi dùng mảng."
---

## Trả lời ngắn

**Embed** là đặt dữ liệu con ngay trong document cha. **Reference** là để nó ở collection khác và giữ id. Đọc cùng nhau, số lượng có giới hạn thì embed; mảng tăng mãi thì reference.

| | Embed | Reference |
|---|---|---|
| Ví dụ | Món trong đơn hàng | Comment của bài viết |
| Đọc | 1 query | 2 query |
| Số lượng con | Có giới hạn | Tăng mãi |

**3 ý phải nói:**

1. Đọc cùng nhau thì embed.
2. Mảng tăng mãi thì reference.
3. Document tối đa 16 MiB.

## 1. Vì sao món hàng nằm trong đơn?

Đơn có vài món và luôn đọc cùng đơn. Ghi một document là atomic, nên đơn và các món được lưu cùng lúc, không cần transaction.

```js
db.orders.insertOne({
  _id: 1001, userId: 7, status: "PAID",
  items: [
    { productId: 55, name: "Bàn phím", price: 450000, qty: 1 },
    { productId: 81, name: "Chuột", price: 200000, qty: 2 }
  ]
})
```

## 2. Vì sao comment không nằm trong bài viết?

Bài hot có thể có hàng trăm nghìn comment. Mảng lớn dần thì document chạm trần 16 MiB. Để comment ở collection riêng, mỗi comment giữ `postId`:

```js
db.comments.find({ postId: 42 }).sort({ createdAt: -1 }).limit(20)
```

## 3. Có cách đứng giữa không?

Có: embed một phần có giới hạn. Bài viết giữ 3 comment mới nhất và `commentCount` để hiện ngay, phần còn lại nằm ở `comments`.

Đổi lại, một dữ liệu nằm hai nơi và app phải tự giữ cho khớp.

## Câu hỏi nối tiếp

- **Document tối đa bao nhiêu?** 16 MiB và 100 tầng lồng nhau.
- **Tên sản phẩm đổi thì đơn cũ có đổi không?** Không. Đơn giữ bản sao lúc mua, và với đơn hàng thì đó là điều mình muốn.
- **Sửa đơn và trừ kho cùng lúc?** Đó là hai document, cần multi-document transaction: phải có replica set và tốn hơn ghi một document.
- **Bẫy:** "MongoDB thì cứ embed hết." Mảng không có giới hạn sẽ đẩy document tới trần 16 MiB.
