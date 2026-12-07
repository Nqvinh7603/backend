package com.vinhnq.api.mail.domain;

/** The admin already sent the hourly number of test mails to themselves. */
public class TestSendLimitException extends RuntimeException {

	public TestSendLimitException(int perHour) {
		super("At most " + perHour + " test mails an hour; try again later");
	}

}
