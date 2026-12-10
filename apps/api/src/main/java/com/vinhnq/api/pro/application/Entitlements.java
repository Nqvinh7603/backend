package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.Feature;
import com.vinhnq.api.pro.domain.FeatureAccess;

/**
 * The one server-side check for Max-only features (Review PR, incident labs, full projects). Call it from the module
 * that serves the item:
 *
 * <pre>{@code
 * // listing / detail page: may the member open it, and how? (spends nothing)
 * FeatureAccess access = entitlements.canUse(userId, Feature.REVIEW_PR, slug);
 * // the member starts the item (first submit, "Bắt đầu"): spends a trial on the first start only
 * FeatureAccess access = entitlements.start(userId, Feature.REVIEW_PR, slug); // 403 max_required when locked
 * if (access.readOnly()) { ... show their earlier work, no new attempts ... }
 * }</pre>
 *
 * Matrix (owner decision 09/12/2026): Free = 1 trial item per feature, Pro = 3, Max = everything, staff with the Pro
 * bypass = everything. A trial is spent when an item is first started; opening it again spends nothing. Full projects
 * have no trial. When Max ends, items started with it stay open read-only (or continue as a trial while trials are
 * left). Trials do not wait for the Max launch switch (10/12/2026): Free and Pro members can try items before Max
 * is sold; who sees a feature at all is its feature flag (/admin/access).
 */
public interface Entitlements {

	/**
	 * May {@code userId} open {@code item} of {@code feature} now? Read-only: spends nothing.
	 * @param item a stable item id (slug), {@code [A-Za-z0-9][A-Za-z0-9._/-]*}, at most 120 characters
	 */
	FeatureAccess canUse(long userId, Feature feature, String item);

	/**
	 * The member starts {@code item}: records the first start and spends a trial when that is how they get in.
	 * Idempotent per item (starting it again spends nothing).
	 * @return the access (possibly {@code readOnly}: started with Max that has ended, no trial left)
	 * @throws com.vinhnq.api.pro.domain.ProException 403 {@code max_required} when not allowed
	 */
	FeatureAccess start(long userId, Feature feature, String item);

}
