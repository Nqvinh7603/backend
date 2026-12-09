# IDENTITY ids silently turn off batch inserts

`batch_size: 500` suggests the inserts are batched, but Hibernate cannot batch INSERTs for an entity using `GenerationType.IDENTITY`. The id only exists after the database runs the INSERT, so Hibernate executes each INSERT right away on `save()` to read the key back. The 100,000 rows still go out as 100,000 single statements; the setting does nothing for this entity and no warning is logged.

Fix: use a sequence with pooled allocation: `@GeneratedValue(strategy = SEQUENCE, generator = "supplier_product_seq")` plus `@SequenceGenerator(sequenceName = "supplier_product_id_seq", allocationSize = 50)`, with the sequence's `INCREMENT BY 50` to match. Hibernate then fetches 50 ids per call and sends inserts in batches of 500. On Postgres also add `reWriteBatchedInserts=true` to the JDBC URL.
