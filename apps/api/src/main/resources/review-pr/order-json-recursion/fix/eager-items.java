// Order: back to the default LAZY, so list queries do not load items.
@OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
private List<OrderItem> items = new ArrayList<>();

// OrderRepository: fetch the items only where a screen needs them, in the same SELECT.
@EntityGraph(attributePaths = "items")
Optional<Order> findWithItemsById(Long id);
