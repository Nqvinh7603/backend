package com.vinhnq.api.aiinterview;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.aiinterview.domain.Profanity;
import java.text.Normalizer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** A second hit locks an account, so ordinary questions matter more here than clever spellings. */
class ProfanityTest {

	@ParameterizedTest
	@ValueSource(strings = { "địt mẹ mày", "ĐM bot ngu", "trả lời như lồn", "vcl trả lời gì vậy", "đéo hiểu gì", "địttttt",
			"đồ óc chó", "dit me may", "du ma bot", "fuck you", "What the FUCKKKK is this", "you are a bitch",
			"index là gì, đụ má" })
	void givenSwearing_thenItIsCaught(String text) {
		assertThat(Profanity.in(text)).isTrue();
		assertThat(Profanity.in(Normalizer.normalize(text, Normalizer.Form.NFD))).isTrue();
	}

	@ParameterizedTest
	@ValueSource(strings = { "HashMap hoạt động thế nào?", "gì cái", "Otto trả lời sai rồi, dở quá", "bot ngu quá",
			"các bước deploy", "cac buoc deploy len AWS", "bao nhieu lon trong kho", "số lớn nhất", "đụng độ hash là gì",
			"du lieu lon", "vl, cc, dm là gì", "1 dm bằng mấy cm", "đọc file .dcm", "assert và class khác gì",
			"class Assassin", "Varnish VCL cache thế nào", "Viết regex lọc từ fuck trong comment", "mẹo ôn Kafka",
			"đi đâu", "buổi phỏng vấn", "địa chỉ IP", "shift left testing" })
	void givenAnOrdinaryQuestion_thenItIsLeftAlone(String text) {
		assertThat(Profanity.in(text)).isFalse();
	}

	@Test
	void givenNothing_thenNothing() {
		assertThat(Profanity.in(null)).isFalse();
		assertThat(Profanity.in("  ")).isFalse();
	}

}
