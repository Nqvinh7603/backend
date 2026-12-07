package com.vinhnq.api.shared.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.text.Normalizer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class ShortNameTest {

	@ParameterizedTest(name = "{0} -> {1}")
	@CsvSource(delimiter = '|', value = {
			"Nguyễn Phương Duy|Duy N.",
			"Trần Minh Khoa|Khoa T.",
			"Đặng Thu Hà|Hà Đ.",
			"Lê An|An L.",
			"  Phạm    Văn   Đồng  |Đồng P.",
			"nguyễn văn an|an N.",
			"Duy|Duy",
			"  Khoa  |Khoa",
			"John Smith|Smith J.",
			"Mary Jane Watson|Watson M." })
	void givenFullName_whenShortened_thenLastWordPlusInitialOfFirstWord(String full, String expected) {
		assertThat(ShortName.of(full)).isEqualTo(expected);
	}

	@Test
	void givenDecomposedDiacritics_whenShortened_thenSameAsComposed() {
		String decomposed = Normalizer.normalize("Đỗ Văn Ấn", Normalizer.Form.NFD);

		assertThat(ShortName.of(decomposed)).isEqualTo("Ấn Đ.");
	}

	@Test
	void givenNullOrBlank_whenShortened_thenNull() {
		assertThat(ShortName.of(null)).isNull();
		assertThat(ShortName.of("   ")).isNull();
	}

}
