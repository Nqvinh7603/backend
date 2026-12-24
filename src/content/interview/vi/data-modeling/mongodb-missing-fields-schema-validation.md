---
title: "MongoDB: tìm field bằng null thì khớp những document nào? Schema validation chặn document sai ra sao?"
level: junior
access: pro
order: 820
subtopic: mongodb
tags: [mongodb, nosql, schema-validation, null]
posts: [chon-database-sql-nosql-newsql]
related: [database-constraints-vs-app-validation, json-column-vs-relational-columns, mongodb-embed-vs-reference]
quiz:
  question: "Collection `users` có document với `phone: null` và document không có field `phone`. `find({ phone: null })` trả về gì?"
  options:
    - "Chỉ document có `phone: null`"
    - "Chỉ document không có field `phone`"
    - "Không document nào, vì không so sánh được với null"
    - "Cả hai loại document"
  answer: 3
  why: "`{ phone: null }` khớp field là null hoặc field không tồn tại. Muốn tách riêng thì dùng `$type: 10` (chỉ null) hoặc `$exists: false` (chỉ thiếu field)."
  wrong:
    - "Muốn chỉ lấy null thì phải viết `{ phone: { $type: 10 } }`."
    - "Muốn chỉ lấy document thiếu field thì viết `{ phone: { $exists: false } }`."
    - "Đó là cách SQL xử lý `= NULL`. Trong MongoDB, filter này có khớp."
---

## Trả lời ngắn

`{ phone: null }` khớp cả document có `phone` là null **lẫn** document không có field `phone`. Muốn collection từ chối document sai thì bật **schema validation** với `$jsonSchema`.

| Filter | Khớp |
|---|---|
| `{ phone: null }` | null và thiếu field |
| `{ phone: { $type: 10 } }` | Chỉ null |
| `{ phone: { $exists: false } }` | Chỉ thiếu field |

**3 ý phải nói:**

1. `null` khớp cả field thiếu.
2. `$type` và `$exists` tách hai loại.
3. `$jsonSchema` chặn lúc ghi.

## 1. Vì sao có document thiếu field?

Collection không ép cấu trúc. Code cũ không ghi `phone`, code mới có ghi, một script ghi `null`: ba kiểu document nằm chung một collection.

```js
db.users.find({ phone: null })                // null + thiếu
db.users.find({ phone: { $type: 10 } })       // chỉ null
db.users.find({ phone: { $exists: false } })  // chỉ thiếu
```

## 2. Schema validation viết thế nào?

```js
db.runCommand({
  collMod: "users",
  validator: { $jsonSchema: {
    required: ["email", "phone"],
    properties: { phone: { bsonType: "string" } }
  } },
  validationLevel: "moderate"
})
```

Từ đó, lệnh ghi tạo ra document thiếu `phone` hoặc `phone` không phải string sẽ bị từ chối.

## 3. Chọn `validationLevel` và `validationAction` nào?

- `strict` (mặc định): kiểm mọi insert và update.
- `moderate`: document vốn đã sai từ trước thì để yên.
- `validationAction`: `error` (mặc định) từ chối lệnh ghi, các giá trị khác chỉ ghi log.

## Câu hỏi nối tiếp

- **Dữ liệu cũ đang sai thì bật thế nào?** Bật với `moderate`, sửa dần document cũ, rồi chuyển sang `strict`.
- **Tìm document có `phone` thật?** `{ phone: { $type: "string" } }`.
- **Kiểm ở app bằng Bean Validation đủ chưa?** Chưa. Script hay service khác ghi thẳng vào DB thì không đi qua app.
- **Bẫy:** "Bật validation là dữ liệu sạch." Validation chỉ kiểm lúc ghi; document cũ vẫn sai cho tới khi bạn tìm và sửa.
