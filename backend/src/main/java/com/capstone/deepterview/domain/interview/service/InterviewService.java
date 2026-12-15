package com.capstone.deepterview.domain.interview.service;

import com.capstone.deepterview.domain.answer.repository.AnswerRepository;
import com.capstone.deepterview.global.util.DocumentParser;
import com.capstone.deepterview.domain.interview.domain.*;
import com.capstone.deepterview.domain.interview.dto.request.CreateSessionRequest;
import com.capstone.deepterview.domain.interview.dto.response.CreateSessionResponse;
import com.capstone.deepterview.domain.interview.dto.response.JobCategoryResponse;
import com.capstone.deepterview.domain.interview.dto.response.QuestionResponse;
import com.capstone.deepterview.domain.interview.dto.response.SessionDetailResponse;
import com.capstone.deepterview.domain.interview.dto.response.SessionListResponse;
import com.capstone.deepterview.domain.interview.dto.response.AnalysisProgressResponse;
import com.capstone.deepterview.domain.interview.dto.response.SessionStatusResponse;
import com.capstone.deepterview.domain.interview.dto.response.ShareTokenResponse;
import com.capstone.deepterview.domain.interview.repository.InterviewSessionRepository;
import com.capstone.deepterview.domain.report.repository.FeedbackReportRepository;
import com.capstone.deepterview.domain.interview.repository.JobCategoryRepository;
import com.capstone.deepterview.domain.interview.repository.JobCategoryTranslationRepository;
import com.capstone.deepterview.domain.interview.repository.QuestionRepository;
import com.capstone.deepterview.domain.interview.repository.QuestionBankRepository;
import com.capstone.deepterview.domain.member.domain.User;
import com.capstone.deepterview.domain.member.repository.UserRepository;
import com.capstone.deepterview.global.ai.LlmFeedbackService;
import com.capstone.deepterview.global.exception.CustomException;
import com.capstone.deepterview.global.exception.ErrorCode;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.concurrent.ThreadLocalRandom;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class InterviewService {
	private static final int BANK_REUSE_MIN_POOL_SIZE = 8;
	private static final int PAST_QUESTION_HISTORY_LIMIT = 40;
	private static final int MAX_RESUME_FILES = 3;

	private final InterviewSessionRepository interviewSessionRepository;
	private final QuestionRepository questionRepository;
	private final QuestionBankRepository questionBankRepository;
	private final JobCategoryRepository jobCategoryRepository;
	private final UserRepository userRepository;
	private final AnswerRepository answerRepository;
	private final FeedbackReportRepository feedbackReportRepository;
	private final LlmFeedbackService llmFeedbackService;
	private final JobCategoryTranslationRepository jobCategoryTranslationRepository;
	private final TransactionTemplate transactionTemplate;

	public CreateSessionResponse createSession(Long userId, CreateSessionRequest request) {
		return createSession(userId, request, List.of());
	}

	public CreateSessionResponse createSession(Long userId, CreateSessionRequest request, List<MultipartFile> resumes) {
		String resumeText = extractResumeContent(resumes);

		final String finalResumeText = resumeText;

		// careerYears가 0이면 신입으로 취급합니다.
		int normalizedCareerYears = Math.max(request.careerYears(), 0);
		SessionType normalizedSessionType = request.sessionType() != null
				? request.sessionType()
				: SessionType.TECHNICAL;
		AnswerLanguage normalizedLanguage = request.answerLanguage() != null
				? request.answerLanguage()
				: AnswerLanguage.KOREAN;
		InterviewerStyle normalizedStyle = request.interviewerStyle() != null
				? request.interviewerStyle()
				: InterviewerStyle.STANDARD;

		int careerBucket = normalizedCareerYears <= 0 ? 0 : (normalizedCareerYears < 3 ? 1 : 3);
		record SessionPrep(String jobCategoryName, List<String> pastQuestions, InterviewerStyle interviewerStyle, Long reusedBankId, String reusedBankContent, String topicAngle) {}
		SessionPrep prep = transactionTemplate.execute(status -> {
			userRepository.findById(userId)
					.orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
			JobCategory jobCategory = jobCategoryRepository.findById(request.jobCategoryId())
					.orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "유효하지 않은 직군 카테고리입니다."));
			List<String> pastQuestions = questionRepository.findAllRecentQuestionContentsByUserAndJobCategory(userId, jobCategory.getId(), PAST_QUESTION_HISTORY_LIMIT);
			List<Long> seenBankIds = questionRepository.findSeenBankQuestionIdsByUserAndJobCategory(userId, jobCategory.getId());
			List<String> avoidQuestions = pastQuestions;
			Long reusedId = null;
			String reusedContent = null;
			String angle;
			if (finalResumeText == null) {
				List<QuestionBank> bankPool = questionBankRepository.findTop30ByJobCategory_IdAndCareerYearsAndAnswerLanguageAndInterviewerStyleAndActiveTrueOrderByUsageCountAscIdAsc(jobCategory.getId(), careerBucket, normalizedLanguage, normalizedStyle);
				HashSet<Long> seen = new HashSet<>(seenBankIds);
				List<QuestionBank> unseen = bankPool.stream()
						.filter(b -> !seen.contains(b.getId()) && !LlmFeedbackService.isTooSimilarToAny(b.getContent(), pastQuestions))
						.toList();
				if (bankPool.size() >= BANK_REUSE_MIN_POOL_SIZE && !unseen.isEmpty()) {
					List<QuestionBank> candidates = unseen.subList(0, Math.min(3, unseen.size()));
					QuestionBank selected = candidates.get(ThreadLocalRandom.current().nextInt(candidates.size()));
					reusedId = selected.getId();
					reusedContent = selected.getContent();
					angle = selected.getTopicAngle();
				} else {
					LinkedHashSet<String> avoid = new LinkedHashSet<>(pastQuestions);
					for (QuestionBank bank : bankPool) {
						if (avoid.size() >= PAST_QUESTION_HISTORY_LIMIT) break;
						avoid.add(bank.getContent());
					}
					avoidQuestions = List.copyOf(avoid);
					angle = LlmFeedbackService.pickDiverseTopicAngle(bankPool.stream()
							.limit(6)
							.map(QuestionBank::getTopicAngle)
							.filter(java.util.Objects::nonNull)
							.toList());
				}
			} else {
				angle = LlmFeedbackService.pickDiverseTopicAngle(List.of());
			}
			return new SessionPrep(jobCategory.getName(), avoidQuestions, normalizedStyle, reusedId, reusedContent, angle);
		});

		String initialContent = prep.reusedBankId() != null ? prep.reusedBankContent() : llmFeedbackService.generateInitialQuestion(
				prep.jobCategoryName(),
				request.jobTitle(),
				normalizedCareerYears,
				finalResumeText,
				prep.pastQuestions(),
				normalizedLanguage,
				prep.interviewerStyle(),
				prep.topicAngle()
		);

		Long freshBankId = null;
		if (prep.reusedBankId() == null && finalResumeText == null && initialContent != null && !initialContent.isBlank() && !llmFeedbackService.isFallbackInitialQuestion(initialContent)) {
			String hash = LlmFeedbackService.normalizedContentHash(initialContent);
			try {
				freshBankId = transactionTemplate.execute(status -> {
					var existing = questionBankRepository.findByContentHash(hash);
					if (existing.isPresent()) {
						questionBankRepository.incrementUsageCount(existing.get().getId());
						return existing.get().getId();
					}
					JobCategory categoryRef = jobCategoryRepository.getReferenceById(request.jobCategoryId());
					return questionBankRepository.save(QuestionBank.create(
							categoryRef, careerBucket, normalizedLanguage, normalizedStyle, prep.topicAngle(), initialContent, hash
					)).getId();
				});
			} catch (org.springframework.dao.DataIntegrityViolationException race) {
				// A concurrent bank insert is optional and must not prevent session creation.
			}
		}
		final Long persistedBankId = freshBankId;
		return transactionTemplate.execute(status -> {
			User user = userRepository.findById(userId)
					.orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
			JobCategory jobCategory = jobCategoryRepository.findById(request.jobCategoryId())
					.orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "유효하지 않은 직군 카테고리입니다."));

			InterviewSession session = InterviewSession.create(
					user,
					jobCategory,
					request.jobTitle(),
					normalizedCareerYears,
					normalizedSessionType,
					request.totalQuestions(),
					normalizedLanguage,
					normalizedStyle);

			if (finalResumeText != null) {
				session.updateResumeContent(finalResumeText);
			}

			interviewSessionRepository.save(session);
			Long savedBankId = prep.reusedBankId();
			if (savedBankId != null) questionBankRepository.incrementUsageCount(savedBankId);
			else savedBankId = persistedBankId;

			Question initialQuestion = Question.create(
					session,
					initialContent,
					QuestionType.TECHNICAL,
					1,
				180,
				savedBankId
			);
			questionRepository.save(initialQuestion);

			List<QuestionResponse> questionResponses = List.of(QuestionResponse.from(initialQuestion));
			return CreateSessionResponse.of(session, questionResponses);
		});
	}

	private String extractResumeContent(List<MultipartFile> resumes) {
		if (resumes == null || resumes.isEmpty()) {
			return null;
		}
		if (resumes.size() > MAX_RESUME_FILES) {
			throw new CustomException(
					ErrorCode.VALIDATION_ERROR,
					"최대 " + MAX_RESUME_FILES + "개의 이력서 파일만 업로드할 수 있습니다.");
		}

		List<String> sections = new ArrayList<>();
		for (int i = 0; i < resumes.size(); i++) {
			MultipartFile resume = resumes.get(i);
			if (resume == null || resume.isEmpty()) {
				continue;
			}

			try {
				String name = resumeSectionName(resume.getOriginalFilename(), i + 1);
				String content = DocumentParser.extractText(resume);
				sections.add("[Resume: " + name + "]\n" + content);
			} catch (IOException | IllegalArgumentException e) {
				throw new CustomException(
						ErrorCode.VALIDATION_ERROR,
						"이력서 파일 파싱에 실패했습니다: " + e.getMessage());
			}
		}

		return sections.isEmpty() ? null : String.join("\n\n", sections);
	}

	private String resumeSectionName(String originalFilename, int index) {
		if (originalFilename == null || originalFilename.isBlank()) {
			return "Resume " + index;
		}

		String normalized = originalFilename.replace('\\', '/');
		String name = normalized.substring(normalized.lastIndexOf('/') + 1)
				.replaceAll("[\\p{Cntrl}]+", " ")
				.trim();
		return name.isEmpty() ? "Resume " + index : name;
	}

	@Transactional(readOnly = true)
	public SessionListResponse getSessions(Long userId, SessionStatus status, Long jobCategoryId, Integer days, Pageable pageable) {
		LocalDateTime cutoff = null;
		if (days != null) {
			cutoff = days == 0
					? LocalDateTime.now().toLocalDate().atStartOfDay()
					: LocalDateTime.now().minusDays(days);
		}
		return SessionListResponse.from(interviewSessionRepository.findByUserIdWithFilters(
				userId, status, jobCategoryId, cutoff, pageable));
	}

	@Transactional(readOnly = true)
	public SessionDetailResponse getSessionDetail(Long userId, Long sessionId, String lang) {
		InterviewSession session = getOwnedSession(userId, sessionId);
		List<QuestionResponse> questions = questionRepository.findBySessionIdWithAnswerOrderByOrderNumAsc(sessionId)
				.stream()
				.map(QuestionResponse::from)
				.toList();

		Map<Long, JobCategoryTranslation> translationMap = Map.of();
		if (lang != null && !lang.isBlank() && !"ko".equals(lang)) {
			JobCategory category = session.getJobCategory();
			List<JobCategoryTranslation> translations = jobCategoryTranslationRepository
					.findByJobCategory_IdInAndLanguage(List.of(category.getId()), lang);
			translationMap = translations.stream()
					.collect(Collectors.toMap(t -> t.getJobCategory().getId(), t -> t));
		}

		return SessionDetailResponse.of(session, questions, translationMap);
	}

	@Transactional
	public SessionStatusResponse startSession(Long userId, Long sessionId) {
		InterviewSession session = getOwnedSession(userId, sessionId);
		if (session.getStatus() != SessionStatus.READY) {
			throw new CustomException(ErrorCode.VALIDATION_ERROR, "READY 상태의 세션만 시작할 수 있습니다.");
		}
		session.start(LocalDateTime.now());
		return SessionStatusResponse.started(session.getId(), session.getStatus(), session.getStartedAt(), session.getEndedAt());
	}

	@Transactional
	public SessionStatusResponse endSession(Long userId, Long sessionId) {
		InterviewSession session = getOwnedSession(userId, sessionId);
		if (session.getStatus() != SessionStatus.IN_PROGRESS) {
			throw new CustomException(ErrorCode.VALIDATION_ERROR, "IN_PROGRESS 상태의 세션만 종료할 수 있습니다.");
		}
		session.complete(LocalDateTime.now());
		return SessionStatusResponse.ended(session.getId(), session.getStatus(),session.getStartedAt(), session.getEndedAt());
	}

	@Transactional
	public void deleteSession(Long userId, Long sessionId) {
		InterviewSession session = getOwnedSession(userId, sessionId);
		LocalDateTime now = LocalDateTime.now();
		session.softDelete(now);
		questionRepository.findBySessionIdWithAnswerOrderByOrderNumAsc(sessionId).forEach(question -> {
			question.softDelete(now);
			if (question.getAnswer() != null && question.getAnswer().getDeletedAt() == null) {
				question.getAnswer().softDelete(now);
			}
		});
		feedbackReportRepository.findBySession_Id(sessionId)
				.ifPresent(report -> report.softDelete(now));
	}

	@Transactional(readOnly = true)
	public List<JobCategoryResponse> getJobCategories() {
		return getJobCategories(null);
	}

	@Transactional(readOnly = true)
	public List<JobCategoryResponse> getJobCategories(String lang) {
		List<JobCategory> categories = jobCategoryRepository.findByActiveTrueOrderByIdAsc();
		Map<Long, List<JobCategory>> children = categories.stream()
				.filter(category -> category.getParent() != null)
				.collect(Collectors.groupingBy(category -> category.getParent().getId()));
		Map<Long, JobCategoryTranslation> translations = loadTranslationMap(categories, lang);

		return categories.stream()
				.filter(category -> category.getParent() == null)
				.map(department -> JobCategoryResponse.withChildren(department,
						children.getOrDefault(department.getId(), List.of()).stream()
								.map(child -> JobCategoryResponse.from(child, translations)).toList(),
						translations))
				.toList();
	}

	private Map<Long, JobCategoryTranslation> loadTranslationMap(List<JobCategory> categories, String lang) {
		if (lang == null || lang.isBlank() || "ko".equals(lang)) return Map.of();
		List<Long> allIds = categories.stream().map(JobCategory::getId).toList();
		if (allIds.isEmpty()) {
			return Map.of();
		}

		return jobCategoryTranslationRepository.findByJobCategory_IdInAndLanguage(allIds, lang)
				.stream()
				.collect(Collectors.toMap(t -> t.getJobCategory().getId(), t -> t, (a, b) -> a));
	}

	@Transactional(readOnly = true)
	public AnalysisProgressResponse getAnalysisProgress(Long userId, Long sessionId) {
		getOwnedSession(userId, sessionId);

		return AnalysisProgressResponse.from(sessionId,
				answerRepository.findBySessionIdWithQuestionOrderByOrderNum(sessionId),
				feedbackReportRepository.findBySession_Id(sessionId).orElse(null));
	}

	private InterviewSession getOwnedSession(Long userId, Long sessionId) {
		return interviewSessionRepository.findByIdAndUserId(sessionId, userId)
				.orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "세션을 찾을 수 없습니다."));
	}

	@Transactional
	public ShareTokenResponse toggleShare(Long userId, Long sessionId) {
		InterviewSession session = getOwnedSession(userId, sessionId);
		if (session.isShareEnabled()) {
			session.disableShare();
			return new ShareTokenResponse(session.getShareToken(), false);
		} else {
			String token = session.enableShare();
			return new ShareTokenResponse(token, true);
		}
	}

	@Transactional(readOnly = true)
	public SessionDetailResponse getPublicSessionDetail(String shareToken) {
		InterviewSession session = interviewSessionRepository
				.findByShareTokenAndShareEnabledTrue(shareToken)
				.orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "공유 링크를 찾을 수 없거나 비활성화되었습니다."));

		List<QuestionResponse> questions = questionRepository
				.findBySessionIdWithAnswerOrderByOrderNumAsc(session.getId())
				.stream()
				.map(QuestionResponse::from)
				.toList();

		return SessionDetailResponse.of(session, questions, null);
	}
}
