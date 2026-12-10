package com.shop.orders.domain;

/** JPA entity {@code customers}. */
public class Customer {

	private final long id;

	private final String name;

	private final String email;

	private final String company;

	public Customer(long id, String name, String email, String company) {
		this.id = id;
		this.name = name;
		this.email = email;
		this.company = company;
	}

	public long getId() {
		return id;
	}

	public String getName() {
		return name;
	}

	public String getEmail() {
		return email;
	}

	public String getCompany() {
		return company;
	}

}
