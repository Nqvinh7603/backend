package com.vinhnq.api.content.application;

import com.vinhnq.api.content.domain.QuestionReference;
import com.vinhnq.api.content.domain.ReferenceHit;
import com.vinhnq.api.content.domain.SearchTerms;
import com.vinhnq.api.content.persistence.ContentRepository;
import com.vinhnq.api.content.persistence.ReferenceRepository;
import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reference answers of interview questions. The web app (owner of the Markdown) pushes the ones whose hash changed;
 * the AI interview reads one to build its grading prompt. Never served to a browser.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ContentReferences {

	public static final int MAX_PER_PUSH = 100;

	private final ReferenceRepository references;

	private final ContentRepository content;

	@Transactional(readOnly = true)
	public Map<String, String> hashes() {
		return references.hashes();
	}

	/** @return how many rows were written (unchanged hashes are skipped) */
	@Transactional
	public int push(List<QuestionReference> items) {
		if (items.size() > MAX_PER_PUSH) {
			throw new InvalidInputException("At most " + MAX_PER_PUSH + " references per push");
		}
		return references.upsert(items);
	}

	@Transactional(readOnly = true)
	public Optional<String> reference(String slug, String lang) {
		return references.body(slug, lang);
	}

	/**
	 * Published interview questions whose reference answer in {@code lang} best matches {@code text} (keyword search,
	 * whatever their access: the caller strips what the reader may not see). Empty when no searchable word is left.
	 */
	@Transactional(readOnly = true)
	public List<ReferenceHit> search(String text, String lang, int limit, int excerptChars, Instant now) {
		String tsquery = SearchTerms.orQuery(text);
		if (tsquery.isEmpty()) {
			return List.of();
		}
		return content.searchReferences("en".equals(lang) ? "en" : "vi", tsquery, text.strip(), limit, excerptChars,
				now);
	}

}
