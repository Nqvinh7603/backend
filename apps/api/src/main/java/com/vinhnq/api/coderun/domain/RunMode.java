package com.vinhnq.api.coderun.domain;

public enum RunMode {

	/** Visible examples only, full output shown. */
	RUN,
	/** Every test; hidden ones show only their verdict. Marks the exercise solved when all pass. */
	SUBMIT

}
