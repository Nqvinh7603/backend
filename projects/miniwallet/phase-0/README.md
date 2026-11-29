# Phase 0: Java thuần: `Money`, `Account`, chuyển tiền trong bộ nhớ / Plain Java: `Money`, `Account`, in-memory transfers

```bash
cd starter && ./mvnw verify   # không cần Docker / no Docker
```

Xong khi lệnh trên báo BUILD SUCCESS. / Done when it prints BUILD SUCCESS.

| Test nghiệm thu / Acceptance test | Bài tập / Labs |
| --- | --- |
| `MoneyAcceptanceTest` | bat-bien-equals-hashcode-va-final |
| `TransferAcceptanceTest` | exception-trong-java, ke-thua-dong-goi-va-da-hinh |
| `ConcurrencyAcceptanceTest` | race-condition-volatile-deadlock, executorservice-va-virtual-thread |

Cần viết / To write: `Money`, `Account.debit/credit/entries`, `TransferService.transfer`, `fee/*Fee.feeFor`.

Bài tập của chặng không có test riêng / Labs without a dedicated test: generics-trong-java, java-collections-ben-trong-jdk, unit-test-junit-5-va-mockito
