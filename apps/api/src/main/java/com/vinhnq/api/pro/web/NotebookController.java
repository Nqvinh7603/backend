package com.vinhnq.api.pro.web;

import com.vinhnq.api.pro.application.NotebookService;
import com.vinhnq.api.pro.application.PaymentService;
import com.vinhnq.api.pro.domain.Notebook;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.web.Views.ComboBody;
import com.vinhnq.api.pro.web.Views.OrderBody;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import com.vinhnq.api.user.domain.AppUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * "Sổ tay" (notebooks), sold one by one for good and never part of Pro or Max. Behind {@code app.notebook.public}:
 * until launch only the owner sees the catalog and may order; for anyone else the catalog is 404 and checkout says
 * the plan does not exist. Paying (VietQR, "I've paid", the bank webhook, admin confirm) is the usual order flow.
 */
@RestController
@Tag(name = "Notebooks", description = "Notebook catalog, what the member owns and notebook checkout")
@RequestMapping("/api/notebooks")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class NotebookController {

	private final CurrentUser currentUser;

	private final NotebookService notebooks;

	private final PaymentService payments;

	/** {@code id}: a notebook id, or {@code all} for the combo; {@code plan}: the plan code checkout uses. */
	record CatalogItem(String id, String plan, String name, int priceVnd) {

		static CatalogItem of(Plan p, String lang) {
			return new CatalogItem(p.notebook(), p.code(), p.name(lang), p.priceVnd());
		}

	}

	/**
	 * {@code combo}: the six notebooks at once ({@code all}); {@code proCombo}: Pro 3 months + the six notebooks in one
	 * order (Pro checkout, plan {@code ProCombo.CODE}), null when the caller may not buy it (owns all six, lifetime Pro).
	 */
	record CatalogResponse(List<CatalogItem> notebooks, CatalogItem combo, boolean paymentsEnabled, ComboBody proCombo) {
	}

	/**
	 * Public price list of the notebooks (guests too once launched; cached with the Pro price list). Before launch: the
	 * owner only, 404 for everyone else.
	 */
	@GetMapping("/catalog")
	ResponseEntity<CatalogResponse> catalog(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(required = false) String locale,
			@RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage) {
		String lang = Views.locale(locale, acceptLanguage);
		List<Plan> plans = notebooks.catalog(principal == null ? null : principal.id())
			.orElseThrow(() -> new NotFoundException("Not found"));
		List<CatalogItem> singles = plans.stream()
			.filter(p -> !Notebook.ALL.equals(p.notebook()))
			.map(p -> CatalogItem.of(p, lang))
			.toList();
		CatalogItem combo = plans.stream()
			.filter(p -> Notebook.ALL.equals(p.notebook()))
			.findFirst()
			.map(p -> CatalogItem.of(p, lang))
			.orElse(null);
		Optional<PaymentService.ComboOffer> proCombo = principal == null ? payments.publicCombo()
				: payments.combo(principal.id());
		return noStore(new CatalogResponse(singles, combo, payments.paymentsEnabled(),
				proCombo.map(c -> ComboBody.of(c, lang)).orElse(null)));
	}

	/**
	 * {@code notebooks}: the ids this member may read (the owner: every one); {@code all}: every notebook;
	 * {@code comboPriceVnd}: what the combo costs them now (owned notebooks deducted), null when nothing is left to buy
	 * or the catalog is hidden from them.
	 */
	record EntitlementsResponse(List<String> notebooks, boolean all, Integer comboPriceVnd) {
	}

	@GetMapping("/entitlements")
	ResponseEntity<EntitlementsResponse> entitlements(@AuthenticationPrincipal SessionUser principal) {
		NotebookService.Owned owned = notebooks.owned(currentUser.of(principal).id());
		return noStore(new EntitlementsResponse(owned.notebooks(), owned.all(), owned.comboPriceVnd()));
	}

	record NewNotebookOrder(@Pattern(regexp = "vi|en") String locale) {
	}

	/**
	 * Checkout of one notebook ({@code all}: the combo): the same order as {@code POST /api/pro/orders} with that
	 * notebook's plan code. 409 notebook_owned when the member already owns it (every notebook, for the combo).
	 */
	@PostMapping("/{id}/orders")
	ResponseEntity<OrderBody> order(@AuthenticationPrincipal SessionUser principal, @PathVariable String id,
			@Valid @org.springframework.web.bind.annotation.RequestBody(required = false) NewNotebookOrder body,
			@RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage) {
		AppUser user = currentUser.of(principal);
		String plan = Notebook.planFor(id).filter(p -> notebooks.visibleTo(user.id()))
			.orElseThrow(() -> new NotFoundException("No notebook " + id));
		PaymentService.Created created = payments.createOrder(user, plan, null);
		String lang = Views.locale(body == null ? null : body.locale(), acceptLanguage);
		OrderBody view = OrderBody.of(created.order(), payments.plan(plan).orElse(null), lang, payments);
		return ResponseEntity.status(created.isNew() ? HttpStatus.CREATED : HttpStatus.OK)
			.header(HttpHeaders.CACHE_CONTROL, "no-store")
			.body(view);
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL, "no-store").body(body);
	}

}
