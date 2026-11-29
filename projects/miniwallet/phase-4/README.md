# Phase 4: Lớp biên: JWT, link nhận tiền, SSE / The edge: JWT, pay links, SSE

```bash
cd starter && ./mvnw verify   # không cần Docker / no Docker
```

Xong khi lệnh trên báo BUILD SUCCESS. / Done when it prints BUILD SUCCESS.

| Test nghiệm thu / Acceptance test | Bài tập / Labs |
| --- | --- |
| `EdgeAcceptanceTest` | xac-thuc-session-cookie-va-jwt, thiet-ke-url-shortener |

Cần viết / To write: `SecurityConfig`, `AuthController`, `Base62`, `PayLinkController`, `WalletController` (owner check, SSE).

Kiểm JWT nằm ngay trong service thay cho Spring Cloud Gateway để chặng gọn; test gọi cổng công khai nên đặt gateway phía trước vẫn phải qua. / JWT is checked in the service instead of a Spring Cloud Gateway to keep the stage small; the tests hit the public port, so a gateway in front must still pass them.
