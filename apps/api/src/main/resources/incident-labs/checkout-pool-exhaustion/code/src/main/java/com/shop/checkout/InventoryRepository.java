package com.shop.checkout;

import com.shop.infra.tx.TransactionTemplate;

/** Table {@code inventory}. Every method must run inside a transaction. */
public class InventoryRepository {

	/** Atomic conditional update: true when {@code quantity} units were taken off the shelf. */
	public boolean reserve(String sku, int quantity) {
		return TransactionTemplate.currentConnection()
			.execute("update inventory set stock = stock - ? where sku = ? and stock >= ?",
					db -> db.reserveStock(sku, quantity) == 1);
	}

	public void release(String sku, int quantity) {
		TransactionTemplate.currentConnection()
			.execute("update inventory set stock = stock + ? where sku = ?", db -> {
				db.releaseStock(sku, quantity);
				return null;
			});
	}

}
