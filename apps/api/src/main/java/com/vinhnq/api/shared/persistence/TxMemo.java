package com.vinhnq.api.shared.persistence;

import java.util.HashMap;
import java.util.Map;
import java.util.function.Function;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Remembers a lookup for the rest of the current read-only transaction (one request assembling a page calls "who is
 * this user, what may they do" five times; the answer cannot change inside a read-only transaction). Outside a
 * transaction, or inside a read-write one (where the row may change in between), it just calls the loader.
 */
public final class TxMemo {

	private TxMemo() {
	}

	@SuppressWarnings("unchecked")
	public static <K, V> V get(String name, K key, Function<K, V> loader) {
		if (!TransactionSynchronizationManager.isSynchronizationActive()
				|| !TransactionSynchronizationManager.isCurrentTransactionReadOnly()) {
			return loader.apply(key);
		}
		String resource = TxMemo.class.getName() + ":" + name;
		Map<K, V> memo = (Map<K, V>) TransactionSynchronizationManager.getResource(resource);
		if (memo == null) {
			memo = new HashMap<>();
			TransactionSynchronizationManager.bindResource(resource, memo);
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {

				@Override
				public void afterCompletion(int status) {
					TransactionSynchronizationManager.unbindResourceIfPossible(resource);
				}

			});
		}
		V value = memo.get(key);
		if (value == null) {
			value = loader.apply(key);
			memo.put(key, value);
		}
		return value;
	}

}
