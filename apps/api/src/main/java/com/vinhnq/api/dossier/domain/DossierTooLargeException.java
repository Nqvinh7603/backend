package com.vinhnq.api.dossier.domain;

/** 413 {@code payload_too_large}: the document is over {@link DossierLimits#MAX_BYTES}. */
public class DossierTooLargeException extends RuntimeException {

	public DossierTooLargeException() {
		super("Dossier exceeds " + DossierLimits.MAX_BYTES / 1024 + " KB");
	}

}
