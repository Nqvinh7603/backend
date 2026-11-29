# Phase 6: Mở rộng: mua trước trả sau (`bnpl-service`) / Extension: buy now, pay later (`bnpl-service`)

```bash
cd starter && ./mvnw verify   # Docker (PostgreSQL) / Docker (PostgreSQL)
```

Xong khi lệnh trên báo BUILD SUCCESS. / Done when it prints BUILD SUCCESS.

| Test nghiệm thu / Acceptance test | Bài tập / Labs |
| --- | --- |
| `BnplAcceptanceTest` | wrapper-bigdecimal-va-string, datetime-timezone-cho-backend, lap-lich-job-phan-tan-quartz-cluster |

Cần viết / To write: `Installments`, `BnplService.purchase`, `CollectionService.collectDue`, `QuartzConfig`, `@DisallowConcurrentExecution`.

Ví ở đây là hai bảng trong cùng DB (`wallet_account`, `wallet_debit`) đứng thay `wallet-service`. / The wallet is two tables in the same DB standing in for `wallet-service`.
