package com.vinhnq.api.access.application;

import org.springframework.cache.Cache;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Clears a cache once the current transaction has committed. Clearing before the commit would let a concurrent read
 * put the old rows back into the cache until the TTL ends.
 */
final class AfterCommit {

	private AfterCommit() {
	}

	static void clear(Cache cache) {
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {

			@Override
			public void afterCommit() {
				cache.clear();
			}

		});
	}

}
