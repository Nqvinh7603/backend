package com.vinhnq.api.aiinterview.web;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.aiinterview.application.AiInterviewService;
import com.vinhnq.api.aiinterview.domain.AiSession;
import com.vinhnq.api.aiinterview.domain.Grade;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * "Phỏng vấn thử với AI chấm". Behind {@link Flag#AI_INTERVIEW}: anyone outside its audience gets 404, as if the
 * feature did not exist (guests: 401). The reference answer never leaves the API; only Claude's grading does.
 */
@RestController
@Tag(name = "AI interview", description = "Mock interview graded by Claude against SteelReed's reference answers")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AiInterviewController {

	private final AiInterviewService service;

	private final FeatureFlags flags;

	@Operation(summary = "Whether grading is available, the member's tier and today's sessions")
	@GetMapping("/api/ai-interview/status")
	ResponseEntity<StatusBody> status(Authentication authentication) {
		AiInterviewService.Status s = service.status(allowed(authentication));
		return noStore(new StatusBody(s.configured(), s.paused(), s.tier().name(), s.answersUsed(),
				s.answersLimit(), s.questions(), s.maxAnswerChars()));
	}

	@Operation(summary = "The member's sessions, newest first")
	@GetMapping("/api/ai-interview/sessions")
	ResponseEntity<List<HistoryBody>> history(Authentication authentication) {
		return noStore(service.history(allowed(authentication)).stream().map(HistoryBody::of).toList());
	}

	@Operation(summary = "Start a session: questions picked by level and topic among what the member may read")
	@PostMapping("/api/ai-interview/sessions")
	ResponseEntity<SessionBody> start(Authentication authentication, @RequestBody StartBody body) {
		long userId = allowed(authentication);
		StartBody b = body == null ? new StartBody(null, null, null) : body;
		return noStore(SessionBody.of(service.start(userId, b.lang(), blank(b.level()), blank(b.topic()))));
	}

	@GetMapping("/api/ai-interview/sessions/{id}")
	ResponseEntity<SessionBody> get(Authentication authentication, @PathVariable String id) {
		return noStore(SessionBody.of(service.get(allowed(authentication), uuid(id))));
	}

	@Operation(summary = "Answer one question: graded by Claude at once")
	@PostMapping("/api/ai-interview/sessions/{id}/items/{position}/answer")
	ResponseEntity<ItemBody> answer(Authentication authentication, @PathVariable String id,
			@PathVariable int position, @RequestBody AnswerBody body) {
		long userId = allowed(authentication);
		return noStore(ItemBody.of(service.answer(userId, uuid(id), position, body == null ? null : body.answer())));
	}

	@Operation(summary = "Grade one answer to a question page's question, recorded as a one-question session")
	@PostMapping("/api/ai-interview/questions/{slug}/answer")
	ResponseEntity<SessionBody> gradeQuestion(Authentication authentication, @PathVariable String slug,
			@RequestBody QuestionAnswerBody body) {
		long userId = allowed(authentication);
		if (!slug.matches("[a-z0-9-]{1,200}")) {
			throw new NotFoundException("No such question");
		}
		QuestionAnswerBody b = body == null ? new QuestionAnswerBody(null, null) : body;
		return noStore(SessionBody.of(service.gradeQuestion(userId, b.lang(), slug, b.answer())));
	}

	@Operation(summary = "Answer the follow-up question (once), graded briefly")
	@PostMapping("/api/ai-interview/sessions/{id}/items/{position}/follow-up")
	ResponseEntity<ItemBody> followUp(Authentication authentication, @PathVariable String id,
			@PathVariable int position, @RequestBody AnswerBody body) {
		long userId = allowed(authentication);
		return noStore(ItemBody.of(service.followUp(userId, uuid(id), position, body == null ? null : body.answer())));
	}

	@PostMapping("/api/ai-interview/sessions/{id}/finish")
	ResponseEntity<SessionBody> finish(Authentication authentication, @PathVariable String id) {
		return noStore(SessionBody.of(service.finish(allowed(authentication), uuid(id))));
	}

	@Operation(summary = "Delete a session with its answers and grading")
	@DeleteMapping("/api/ai-interview/sessions/{id}")
	ResponseEntity<Void> delete(Authentication authentication, @PathVariable String id) {
		service.delete(allowed(authentication), uuid(id));
		return ResponseEntity.noContent().build();
	}

	private long allowed(Authentication authentication) {
		if (!flags.isEnabled(Flag.AI_INTERVIEW, authentication)
				|| !(authentication.getPrincipal() instanceof SessionUser user)) {
			throw new NotFoundException("Not found");
		}
		return user.id();
	}

	private static UUID uuid(String id) {
		try {
			return UUID.fromString(id);
		}
		catch (IllegalArgumentException e) {
			throw new NotFoundException("No such session");
		}
	}

	private static String blank(String s) {
		return s == null || s.isBlank() ? null : s.strip();
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

	record StatusBody(boolean configured, boolean paused, String tier, int answersUsed, int answersLimit,
			int questions, int maxAnswerChars) {
	}

	/** @param lang vi | en (the member's locale) @param level junior | mid | senior (optional) */
	record StartBody(String lang, String level, String topic) {
	}

	record AnswerBody(String answer) {
	}

	/** @param lang vi | en (the page's locale) */
	record QuestionAnswerBody(String lang, String answer) {
	}

	record GradeBody(int score, boolean passed, List<String> covered, List<String> missing, List<String> mistakes,
			String betterAnswer, String followUp) {

		static GradeBody of(Grade g) {
			return g == null ? null : new GradeBody(g.score(), g.passed(), g.covered(), g.missing(), g.mistakes(),
					g.betterAnswer(), g.followUp().isBlank() ? null : g.followUp());
		}

	}

	record ItemBody(int position, String slug, String topic, String title, String answer, GradeBody grade,
			String followAnswer, GradeBody followGrade) {

		static ItemBody of(AiSession.Item i) {
			if (i == null) {
				throw new InvalidInputException("No such question");
			}
			return new ItemBody(i.position(), i.slug(), i.topic(), i.title(), i.answer(), GradeBody.of(i.grade()),
					i.followAnswer(), GradeBody.of(i.followGrade()));
		}

	}

	record SessionBody(String id, String lang, String level, String topic, String tier, Instant createdAt,
			Instant finishedAt, List<ItemBody> items) {

		static SessionBody of(AiSession s) {
			return new SessionBody(s.publicId().toString(), s.lang(), s.level(), s.topic(), s.tier().name(),
					s.createdAt(), s.finishedAt(), s.items().stream().map(ItemBody::of).toList());
		}

	}

	record HistoryBody(String id, String level, String topic, Instant createdAt, Instant finishedAt, int questions,
			int answered, double average) {

		static HistoryBody of(AiInterviewService.HistoryRow r) {
			AiSession s = r.session();
			return new HistoryBody(s.publicId().toString(), s.level(), s.topic(), s.createdAt(), s.finishedAt(),
					r.questions(), r.answered(), Math.round(r.average() * 10) / 10.0);
		}

	}

}
