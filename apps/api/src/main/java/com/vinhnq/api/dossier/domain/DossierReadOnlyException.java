package com.vinhnq.api.dossier.domain;

/** 403 {@code dossier_readonly}: Pro ended and this is not the member's newest dossier. */
public class DossierReadOnlyException extends RuntimeException {

	public DossierReadOnlyException(String message) {
		super(message);
	}

}
