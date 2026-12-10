package com.shop.orders.repository;

import com.shop.infra.db.Database;
import com.shop.orders.domain.Customer;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/** Spring Data {@code JpaRepository<Customer, Long>}. Every method is one SQL statement. */
public class CustomerRepository {

	private final Database database;

	public CustomerRepository(Database database) {
		this.database = database;
	}

	/** {@code where id = ?} */
	public Optional<Customer> findById(long id) {
		return database.selectCustomer(id).map(CustomerRepository::toEntity);
	}

	/** {@code where id in (...)}: one statement for the whole list. */
	public List<Customer> findAllById(Collection<Long> ids) {
		if (ids.isEmpty()) {
			return List.of();
		}
		return database.selectCustomersByIds(ids).stream().map(CustomerRepository::toEntity).toList();
	}

	/** The whole table (480 000 rows in production). */
	public List<Customer> findAll() {
		return database.selectAllCustomers().stream().map(CustomerRepository::toEntity).toList();
	}

	static Customer toEntity(Database.CustomerRow row) {
		return new Customer(row.id(), row.name(), row.email(), row.company());
	}

}
