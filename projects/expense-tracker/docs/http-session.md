# A real session with the API

Recorded by `docs/record-http-session.sh` against the app and an empty `postgres:19`. JSON answers are indented for
reading, tokens are replaced by `<token>`, and headers that do not matter here are left out. The people are made up.

## Before signing in

### The app is alive

```http
GET /actuator/health
```

```http
HTTP/1.1 200
Content-Type: application/vnd.spring-boot.actuator.v3+json

{
  "groups": [
    "liveness",
    "readiness"
  ],
  "status": "UP"
}
```

### No token: 401, and the body is empty

```http
GET /api/expenses
```

```http
HTTP/1.1 401
WWW-Authenticate: Bearer resource_metadata="http://localhost:8080/.well-known/oauth-protected-resource"
```

### Register

```http
POST /api/auth/register
Content-Type: application/json

{"email": "lan@example.com", "password": "correct horse battery"}
```

```http
HTTP/1.1 201
Content-Type: application/json

{
  "id": 1,
  "email": "lan@example.com"
}
```

### Register with two invalid fields

```http
POST /api/auth/register
Content-Type: application/json

{"email": "lan", "password": "short"}
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Some fields are not valid",
  "status": 400,
  "title": "Bad Request",
  "errors": [
    {
      "field": "email",
      "message": "must be a well-formed email address"
    },
    {
      "field": "password",
      "message": "size must be between 8 and 72"
    }
  ]
}
```

### Register the same email again (capital letters do not matter)

```http
POST /api/auth/register
Content-Type: application/json

{"email": "LAN@example.com", "password": "another password"}
```

```http
HTTP/1.1 409
Content-Type: application/problem+json

{
  "detail": "This email is already registered",
  "status": 409,
  "title": "Conflict"
}
```

### A password of 40 letters that takes more than 72 bytes

```http
POST /api/auth/register
Content-Type: application/json

{"email": "minh@example.com", "password": "ậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậ"}
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Some fields are not valid",
  "status": 400,
  "title": "Bad Request",
  "errors": [
    {
      "field": "password",
      "message": "is too long"
    }
  ]
}
```

### Log in

```http
POST /api/auth/login
Content-Type: application/json

{"email": "lan@example.com", "password": "correct horse battery"}
```

```http
HTTP/1.1 200
Content-Type: application/json

{
  "token": "<token>",
  "expiresAt": "2026-12-27T15:15:43Z"
}
```

### Wrong password

```http
POST /api/auth/login
Content-Type: application/json

{"email": "lan@example.com", "password": "not my password"}
```

```http
HTTP/1.1 401
Content-Type: application/problem+json

{
  "detail": "Wrong email or password",
  "status": 401,
  "title": "Unauthorized"
}
```

### An email that has no account gets the same answer

```http
POST /api/auth/login
Content-Type: application/json

{"email": "nobody@example.com", "password": "not my password"}
```

```http
HTTP/1.1 401
Content-Type: application/problem+json

{
  "detail": "Wrong email or password",
  "status": 401,
  "title": "Unauthorized"
}
```

## Categories

### Create a category

```http
POST /api/categories
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"name": "Food"}
```

```http
HTTP/1.1 201
Content-Type: application/json

{
  "id": 1,
  "name": "Food"
}
```

### Create another one

```http
POST /api/categories
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"name": "Coffee"}
```

```http
HTTP/1.1 201
Content-Type: application/json

{
  "id": 2,
  "name": "Coffee"
}
```

### The same name again

```http
POST /api/categories
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"name": "Food"}
```

```http
HTTP/1.1 409
Content-Type: application/problem+json

{
  "detail": "You already have a category named Food",
  "status": 409,
  "title": "Conflict"
}
```

### List my categories

```http
GET /api/categories
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 200
Content-Type: application/json

[
  {
    "id": 2,
    "name": "Coffee"
  },
  {
    "id": 1,
    "name": "Food"
  }
]
```

## Expenses

### Create an expense

```http
POST /api/expenses
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000, "categoryId": 1}
```

```http
HTTP/1.1 201
Location: /api/expenses/1
Content-Type: application/json

{
  "id": 1,
  "spentOn": "2026-12-20",
  "note": "Pho bo",
  "amount": 45000,
  "category": {
    "id": 1,
    "name": "Food"
  }
}
```

### Create an expense without a category

```http
POST /api/expenses
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000}
```

```http
HTTP/1.1 201
Location: /api/expenses/2
Content-Type: application/json

{
  "id": 2,
  "spentOn": "2026-12-21",
  "note": "Parking",
  "amount": 5000,
  "category": null
}
```

### One in the other category

```http
POST /api/expenses
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"spentOn": "2026-12-21", "note": "Ca phe sua da", "amount": 29000, "categoryId": 2}
```

```http
HTTP/1.1 201
Location: /api/expenses/3
Content-Type: application/json

{
  "id": 3,
  "spentOn": "2026-12-21",
  "note": "Ca phe sua da",
  "amount": 29000,
  "category": {
    "id": 2,
    "name": "Coffee"
  }
}
```

### One in another month

```http
POST /api/expenses
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"spentOn": "2026-11-30", "note": "Bun cha", "amount": 50000, "categoryId": 1}
```

```http
HTTP/1.1 201
Location: /api/expenses/4
Content-Type: application/json

{
  "id": 4,
  "spentOn": "2026-11-30",
  "note": "Bun cha",
  "amount": 50000,
  "category": {
    "id": 1,
    "name": "Food"
  }
}
```

### Get one

```http
GET /api/expenses/1
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 200
Content-Type: application/json

{
  "id": 1,
  "spentOn": "2026-12-20",
  "note": "Pho bo",
  "amount": 45000,
  "category": {
    "id": 1,
    "name": "Food"
  }
}
```

### List everything, newest first

```http
GET /api/expenses
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 200
Content-Type: application/json

{
  "items": [
    {
      "id": 3,
      "spentOn": "2026-12-21",
      "note": "Ca phe sua da",
      "amount": 29000,
      "category": {
        "id": 2,
        "name": "Coffee"
      }
    },
    {
      "id": 2,
      "spentOn": "2026-12-21",
      "note": "Parking",
      "amount": 5000,
      "category": null
    },
    {
      "id": 1,
      "spentOn": "2026-12-20",
      "note": "Pho bo",
      "amount": 45000,
      "category": {
        "id": 1,
        "name": "Food"
      }
    },
    {
      "id": 4,
      "spentOn": "2026-11-30",
      "note": "Bun cha",
      "amount": 50000,
      "category": {
        "id": 1,
        "name": "Food"
      }
    }
  ],
  "page": 0,
  "size": 20,
  "totalItems": 4,
  "totalPages": 1
}
```

### Only December

```http
GET /api/expenses?month=2026-12
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 200
Content-Type: application/json

{
  "items": [
    {
      "id": 3,
      "spentOn": "2026-12-21",
      "note": "Ca phe sua da",
      "amount": 29000,
      "category": {
        "id": 2,
        "name": "Coffee"
      }
    },
    {
      "id": 2,
      "spentOn": "2026-12-21",
      "note": "Parking",
      "amount": 5000,
      "category": null
    },
    {
      "id": 1,
      "spentOn": "2026-12-20",
      "note": "Pho bo",
      "amount": 45000,
      "category": {
        "id": 1,
        "name": "Food"
      }
    }
  ],
  "page": 0,
  "size": 20,
  "totalItems": 3,
  "totalPages": 1
}
```

### Only December, only Food

```http
GET /api/expenses?month=2026-12&categoryId=1
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 200
Content-Type: application/json

{
  "items": [
    {
      "id": 1,
      "spentOn": "2026-12-20",
      "note": "Pho bo",
      "amount": 45000,
      "category": {
        "id": 1,
        "name": "Food"
      }
    }
  ],
  "page": 0,
  "size": 20,
  "totalItems": 1,
  "totalPages": 1
}
```

### Two per page, second page

```http
GET /api/expenses?page=1&size=2
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 200
Content-Type: application/json

{
  "items": [
    {
      "id": 1,
      "spentOn": "2026-12-20",
      "note": "Pho bo",
      "amount": 45000,
      "category": {
        "id": 1,
        "name": "Food"
      }
    },
    {
      "id": 4,
      "spentOn": "2026-11-30",
      "note": "Bun cha",
      "amount": 50000,
      "category": {
        "id": 1,
        "name": "Food"
      }
    }
  ],
  "page": 1,
  "size": 2,
  "totalItems": 4,
  "totalPages": 2
}
```

### Change one (PUT sends every field)

```http
PUT /api/expenses/1
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo, large", "amount": 60000, "categoryId": 1}
```

```http
HTTP/1.1 200
Content-Type: application/json

{
  "id": 1,
  "spentOn": "2026-12-20",
  "note": "Pho bo, large",
  "amount": 60000,
  "category": {
    "id": 1,
    "name": "Food"
  }
}
```

### Report for December

```http
GET /api/reports/monthly?month=2026-12
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 200
Content-Type: application/json

{
  "month": "2026-12",
  "total": 94000,
  "categories": [
    {
      "categoryId": 1,
      "name": "Food",
      "total": 60000
    },
    {
      "categoryId": 2,
      "name": "Coffee",
      "total": 29000
    },
    {
      "categoryId": null,
      "name": null,
      "total": 5000
    }
  ]
}
```

### Delete one

```http
DELETE /api/expenses/4
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 204
```

### It is gone

```http
GET /api/expenses/4
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 404
Content-Type: application/problem+json

{
  "detail": "Expense 4 not found",
  "status": 404,
  "title": "Not Found"
}
```

## Requests with mistakes

### Three invalid fields at once

```http
POST /api/expenses
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"note": " ", "amount": -5}
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Some fields are not valid",
  "status": 400,
  "title": "Bad Request",
  "errors": [
    {
      "field": "amount",
      "message": "must be greater than 0"
    },
    {
      "field": "note",
      "message": "must not be blank"
    },
    {
      "field": "spentOn",
      "message": "must not be null"
    }
  ]
}
```

### The amount is missing

```http
POST /api/expenses
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo"}
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Some fields are not valid",
  "status": 400,
  "title": "Bad Request",
  "errors": [
    {
      "field": "amount",
      "message": "must not be null"
    }
  ]
}
```

### The same request from a client that asks for Vietnamese

```http
POST /api/expenses
Authorization: Bearer <token of lan@example.com>
Accept-Language: vi
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo"}
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Some fields are not valid",
  "status": 400,
  "title": "Bad Request",
  "errors": [
    {
      "field": "amount",
      "message": "must not be null"
    }
  ]
}
```

### A date in the future

```http
POST /api/expenses
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"spentOn": "2099-01-01", "note": "Pho bo", "amount": 45000}
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Some fields are not valid",
  "status": 400,
  "title": "Bad Request",
  "errors": [
    {
      "field": "spentOn",
      "message": "must not be in the future"
    }
  ]
}
```

### A date that does not exist

```http
POST /api/expenses
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"spentOn": "2026-02-30", "note": "Pho bo", "amount": 45000}
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Failed to read request",
  "status": 400,
  "title": "Bad Request"
}
```

### An amount written as text with dots

```http
POST /api/expenses
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": "45.000"}
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Failed to read request",
  "status": 400,
  "title": "Bad Request"
}
```

### Broken JSON

```http
POST /api/expenses
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"spentOn": "2026-12-20", 
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Failed to read request",
  "status": 400,
  "title": "Bad Request"
}
```

### A category that does not exist

```http
POST /api/expenses
Authorization: Bearer <token of lan@example.com>
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000, "categoryId": 999}
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Some fields are not valid",
  "status": 400,
  "title": "Bad Request",
  "errors": [
    {
      "field": "categoryId",
      "message": "is not one of your categories"
    }
  ]
}
```

### The wrong content type

```http
POST /api/expenses
Authorization: Bearer <token of lan@example.com>
Content-Type: text/plain

Pho bo 45000
```

```http
HTTP/1.1 415
Accept: application/json, application/*+json
Content-Type: application/problem+json

{
  "detail": "Content-Type 'text/plain;charset=UTF-8' is not supported.",
  "status": 415,
  "title": "Unsupported Media Type"
}
```

### A page that is too large

```http
GET /api/expenses?size=1000
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Some fields are not valid",
  "status": 400,
  "title": "Bad Request",
  "errors": [
    {
      "field": "size",
      "message": "must be less than or equal to 100"
    }
  ]
}
```

### Not a month

```http
GET /api/expenses?month=december
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Failed to convert 'month' with value: 'december'",
  "status": 400,
  "title": "Bad Request"
}
```

### The report without a month

```http
GET /api/reports/monthly
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Required parameter 'month' is not present.",
  "status": 400,
  "title": "Bad Request"
}
```

### Not a number in the path

```http
GET /api/expenses/abc
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Failed to convert 'id' with value: 'abc'",
  "status": 400,
  "title": "Bad Request"
}
```

### A method that this path does not have

```http
DELETE /api/categories
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 405
Allow: POST, GET
Content-Type: application/problem+json

{
  "detail": "Method 'DELETE' is not supported.",
  "status": 405,
  "title": "Method Not Allowed"
}
```

### A path that does not exist

```http
GET /api/nothing
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 404
Content-Type: application/problem+json

{
  "detail": "No static resource api/nothing.",
  "status": 404,
  "title": "Not Found"
}
```

## Another person

### Minh registers

```http
POST /api/auth/register
Content-Type: application/json

{"email": "minh@example.com", "password": "a password for minh"}
```

```http
HTTP/1.1 201
Content-Type: application/json

{
  "id": 2,
  "email": "minh@example.com"
}
```

### Minh has no expenses yet

```http
GET /api/expenses
Authorization: Bearer <token of minh@example.com>
```

```http
HTTP/1.1 200
Content-Type: application/json

{
  "items": [],
  "page": 0,
  "size": 20,
  "totalItems": 0,
  "totalPages": 0
}
```

### Minh asks for an expense of Lan: 404, as if it did not exist

```http
GET /api/expenses/1
Authorization: Bearer <token of minh@example.com>
```

```http
HTTP/1.1 404
Content-Type: application/problem+json

{
  "detail": "Expense 1 not found",
  "status": 404,
  "title": "Not Found"
}
```

### Minh tries to change it

```http
PUT /api/expenses/1
Authorization: Bearer <token of minh@example.com>
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Mine now", "amount": 1}
```

```http
HTTP/1.1 404
Content-Type: application/problem+json

{
  "detail": "Expense 1 not found",
  "status": 404,
  "title": "Not Found"
}
```

### Minh tries to delete it

```http
DELETE /api/expenses/1
Authorization: Bearer <token of minh@example.com>
```

```http
HTTP/1.1 404
Content-Type: application/problem+json

{
  "detail": "Expense 1 not found",
  "status": 404,
  "title": "Not Found"
}
```

### Minh tries to use a category of Lan

```http
POST /api/expenses
Authorization: Bearer <token of minh@example.com>
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Tra da", "amount": 3000, "categoryId": 1}
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Some fields are not valid",
  "status": 400,
  "title": "Bad Request",
  "errors": [
    {
      "field": "categoryId",
      "message": "is not one of your categories"
    }
  ]
}
```

## Merging two categories

### Merge Coffee into Food

```http
POST /api/categories/2/merge-into/1
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 200
Content-Type: application/json

{
  "category": {
    "id": 1,
    "name": "Food"
  },
  "movedExpenses": 1
}
```

### Coffee is gone

```http
GET /api/categories
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 200
Content-Type: application/json

[
  {
    "id": 1,
    "name": "Food"
  }
]
```

### Its expense is now in Food

```http
GET /api/expenses/3
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 200
Content-Type: application/json

{
  "id": 3,
  "spentOn": "2026-12-21",
  "note": "Ca phe sua da",
  "amount": 29000,
  "category": {
    "id": 1,
    "name": "Food"
  }
}
```

### Merge a category into itself

```http
POST /api/categories/1/merge-into/1
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 400
Content-Type: application/problem+json

{
  "detail": "Some fields are not valid",
  "status": 400,
  "title": "Bad Request",
  "errors": [
    {
      "field": "otherId",
      "message": "must be a different category"
    }
  ]
}
```

## Tokens

### Somebody changed the last letters of the token

```http
GET /api/expenses
Authorization: Bearer <token of lan@example.com>
```

```http
HTTP/1.1 401
WWW-Authenticate: Bearer error="invalid_token", error_description="An error occurred while attempting to decode the Jwt: Signed JWT rejected: Invalid signature", error_uri="https://tools.ietf.org/html/rfc6750#section-3.1", resource_metadata="http://localhost:8080/.well-known/oauth-protected-resource"
```
