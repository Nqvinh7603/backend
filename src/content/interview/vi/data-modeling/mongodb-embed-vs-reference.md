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

Embed là đặt dữ liệu con ngay trong document cha. Reference là để nó ở collection khác và giữ id. Đọc cùng nhau và số lượng có giới hạn thì embed; mảng tăng mãi thì reference.

| | Embed | Reference |
|---|---|---|
| Ví dụ | Món trong đơn hàng | Comment của bài viết |
| Đọc | 1 query | 2 query |
| Số lượng con | Có giới hạn | Tăng mãi |

**3 ý phải nói:**

1. Đọc cùng nhau thì embed.
2. Mảng tăng mãi thì reference.
3. Document tối đa 16 MiB.

## 1. Embed món hàng vào document đơn hàng

Khách mua một bàn phím, hai con chuột. Hai món nằm luôn trong đơn:

```js
db.orders.insertOne({
  _id: 1001, userId: 7, status: "PAID",
  items: [
    { productId: 55, name: "Bàn phím", price: 450000, qty: 1 },
    { productId: 81, name: "Chuột", price: 200000, qty: 2 }
  ]
})
```

Mở trang chi tiết đơn thì đọc một lần là đủ. Ghi một document là atomic, nên không có cảnh đơn đã lưu mà thiếu món, khỏi cần transaction.

## 2. Reference cho comment tăng không giới hạn

Một document tối đa 16 MiB. Bài viết có 300.000 comment thì mỗi cái chỉ được khoảng 55 byte, chưa đủ một câu. Chưa tới giới hạn thì mở bài viết cũng kéo theo cả mảng.

Vì vậy comment có collection riêng, mỗi cái giữ `postId`, mỗi lần chỉ lấy 20 cái:

```js
db.comments.find({ postId: 42 }).sort({ createdAt: -1 }).limit(20)
```

## 3. Embed một phần: ba comment mới nhất

Có thể embed một phần nhỏ có giới hạn: bài viết giữ 3 comment mới nhất và `commentCount` để hiện ngay, còn lại nằm ở `comments`. Đổi lại, cùng một comment nằm hai nơi. Ai đó sửa hay xoá nó thì app phải sửa cả hai.

## Câu hỏi nối tiếp

- **Ngoài 16 MiB còn giới hạn nào?** Document lồng nhau tối đa 100 tầng.
- **Tên sản phẩm đổi thì đơn cũ có đổi không?** Không. Đơn giữ bản sao lúc mua, như vậy mới đúng.
- **Sửa đơn và trừ kho cùng lúc?** Đó là hai document, cần multi-document transaction: phải có replica set và tốn hơn ghi một document.
- **Bẫy:** Dùng MongoDB rồi embed tất cả. Lúc thử, mảng mười phần tử thì ổn; chạy thật nó lớn tới khi lệnh ghi bị từ chối.
