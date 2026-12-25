package com.vinhnq.api.notification.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLink;
import java.lang.reflect.Field;
import org.junit.jupiter.api.Test;

class MailNoticesTest {

	@Test
	void everyMailKindEitherRingsOrIsSilentOnPurpose() throws Exception {
		for (Field field : MailKinds.class.getFields()) {
			if (field.getType() == String.class) {
				String kind = (String) field.get(null);
				assertThat(MailNotices.categoryOf(kind).isPresent()).as(kind).isNotEqualTo(MailNotices.SILENT.contains(kind));
			}
		}
	}

	@Test
	void linkIsTheFirstPageOfThisSite_notTheFooter() {
		String base = "https://steelreed.com";
		assertThat(MailLink.firstPath("Hi\n\nOpen:\nhttps://steelreed.com/me/pro/?plan=A\n\n--\nhttps://steelreed.com/x", base))
			.isEqualTo("/me/pro/?plan=A");
		assertThat(MailLink.firstPath("No link\n\n--\nUnsubscribe: https://steelreed.com/u?token=1", base)).isNull();
		assertThat(MailLink.firstPath("https://steelreed.com.evil.example/a and https://other.example/b", base)).isNull();
		assertThat(MailLink.firstPath("https://steelreed.com//evil.example", base)).isNull();
		assertThat(MailLink.firstPath("https://steelreed.com", base)).isEqualTo("/");
	}

}
