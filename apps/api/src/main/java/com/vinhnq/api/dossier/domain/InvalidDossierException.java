package com.vinhnq.api.dossier.domain;

/** 400 {@code invalid_dossier}: the document does not have the expected shape. */
public class InvalidDossierException extends RuntimeException {

	public InvalidDossierException(String message) {
		super(message);
	}

}
