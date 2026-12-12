package com.vinhnq.api.content.application;

import com.vinhnq.api.content.domain.QuestionReference;
import com.vinhnq.api.content.persistence.ReferenceRepository;
import com.vinhnq.api.shared.domain.InvalidInputException;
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

}
