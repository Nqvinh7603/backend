package com.vinhnq.api.dossier.domain;

/** 403 {@code dossier_limit}: the member already has as many dossiers as the plan allows. */
public class DossierLimitException extends RuntimeException {

	public DossierLimitException(String message) {
		super(message);
	}

}
