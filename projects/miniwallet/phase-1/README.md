# Phase 1: `wallet-service` Spring Boot + PostgreSQL / `wallet-service` on Spring Boot + PostgreSQL

```bash
cd starter && ./mvnw verify   # Docker (PostgreSQL) / Docker (PostgreSQL)
```

Xong khi lệnh trên báo BUILD SUCCESS. / Done when it prints BUILD SUCCESS.

| Test nghiệm thu / Acceptance test | Bài tập / Labs |
| --- | --- |
| `WalletAcceptanceTest` | thiet-ke-rest-api-spring-boot, transaction-isolation-locking, orm-va-jpa-phan-2, database-phan-3 |

Cần viết / To write: `WalletService`, `WalletController`, `ProblemHandler`, `AccountRepository` (khoá dòng / row lock), `LedgerEntryRepository` (keyset), migration `V2` (index).

Bài tập của chặng không có test riêng / Labs without a dedicated test: ioc-va-dependency-injection, optimistic-va-pessimistic-locking, connection-pool-hikaricp, jpa-persistence-context-va-n-plus-1, sql-chay-the-nao-va-execution-plan
