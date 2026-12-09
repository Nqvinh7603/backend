// SupplierProduct: a pooled sequence lets Hibernate assign ids before the INSERT, so it can batch.
@Id
@GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "supplier_product_seq")
@SequenceGenerator(name = "supplier_product_seq", sequenceName = "supplier_product_id_seq",
        allocationSize = 50)  // must equal the sequence's INCREMENT BY
private Long id;

// Migration:
// ALTER SEQUENCE supplier_product_id_seq INCREMENT BY 50;
// ALTER TABLE supplier_product ALTER COLUMN id DROP IDENTITY IF EXISTS; -- if it was GENERATED AS IDENTITY

// application.yml: batch_size 500 + order_inserts now take effect.
// JDBC URL: jdbc:postgresql://db:5432/catalog?reWriteBatchedInserts=true
