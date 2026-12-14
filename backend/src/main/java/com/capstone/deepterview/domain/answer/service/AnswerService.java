package com.capstone.deepterview.domain.answer.service;

import com.capstone.deepterview.domain.answer.domain.*;
import com.capstone.deepterview.domain.answer.dto.request.SubmitAnswerRequest;
import com.capstone.deepterview.domain.answer.dto.response.*;
import com.capstone.deepterview.domain.answer.repository.*;
import com.capstone.deepterview.domain.interview.domain.AnswerLanguage;
import com.capstone.deepterview.domain.interview.domain.InterviewSession;
import com.capstone.deepterview.domain.interview.domain.InterviewerStyle;
import com.capstone.deepterview.domain.interview.domain.Question;
import com.capstone.deepterview.domain.interview.domain.QuestionType;
import com.capstone.deepterview.domain.interview.domain.SessionStatus;
import com.capstone.deepterview.domain.interview.dto.response.QuestionResponse;
import com.capstone.deepterview.domain.interview.repository.InterviewSessionRepository;
import com.capstone.deepterview.domain.interview.repository.QuestionRepository;
import com.capstone.deepterview.global.ai.LlmFeedbackService;
import com.capstone.deepterview.global.exception.BusinessException;
import com.capstone.deepterview.global.exception.CustomException;
import com.capstone.deepterview.global.exception.ErrorCode;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import java.util.*;
import java.util.stream.Stream;

@Service
@RequiredArgsConstructor
public class AnswerService {

	private final QuestionRepository questionRepository;
	private final InterviewSessionRepository interviewSessionRepository;
	private final AnswerRepository answerRepository;
	private final StarAnalysisRepository starAnalysisRepository;
	private final LlmFeedbackRepository llmFeedbackRepository;
	private final ObjectMapper objectMapper;
	private final LlmFeedbackService llmFeedbackService;
	private final SpeechMetricsService speechMetricsService;
	private final NonverbalFeedbackService nonverbalFeedbackService;
	private final TransactionTemplate transactionTemplate;

	public SubmitAnswerResponse submitAnswer(Long userId, SubmitAnswerRequest request) {
		CompletionStatus status;
		try {
			status = CompletionStatus.valueOf(request.completionStatus());
		} catch (IllegalArgumentException e) {
			throw new CustomException(ErrorCode.VALIDATION_ERROR, "유효하지 않은 completionStatus 입니다.");
		}

		if (status == CompletionStatus.COMPLETED && request.transcript().isBlank()) {
			throw new CustomException(ErrorCode.VALIDATION_ERROR, "답변을 입력해 주세요.");
		}

		record SubmitContext(
				Long answerId,
				java.time.LocalDateTime createdAt,
				String responseText,
				Long sessionId,
				String questionContent,
				QuestionType questionType,
				String resumeContent,
				AnswerLanguage answerLanguage,
				InterviewerStyle interviewerStyle,
				boolean needsPolish,
				boolean needsFollowUp,
				List<String> sessionQuestions,
				CompletionStatus status
		) {}

		SubmitContext ctx;
		try {
			ctx = transactionTemplate.execute(tx -> {
				var question = questionRepository.findByIdWithSessionUser(request.questionId())
						.orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "질문을 찾을 수 없습니다."));

				InterviewSession session = question.getSession();
				if (!session.getUser().getId().equals(userId)) {
					throw new CustomException(ErrorCode.FORBIDDEN, "해당 질문에 답변할 권한이 없습니다.");
				}

				if (session.getStatus() != SessionStatus.IN_PROGRESS) {
					throw new CustomException(ErrorCode.VALIDATION_ERROR, "진행 중인 면접 세션에서만 답변을 제출할 수 있습니다.");
				}

				if (answerRepository.existsByQuestion_Id(request.questionId())) {
					throw new BusinessException(ErrorCode.CONFLICT, "이미 해당 질문에 대한 답변이 존재합니다.");
				}
				List<String> sessionQuestions = questionRepository.findBySessionIdOrderByOrderNumAsc(session.getId())
						.stream().map(Question::getContent).toList();

				Answer answer = Answer.create(question, request.transcript(), request.transcript(), request.durationSec(), status);
				answerRepository.save(answer);
				if (answer.isAnalysisEligible()) {
					speechMetricsService.analyzeAndSave(answer, request.transcript(), request.durationSec(), session.getAnswerLanguage());
				}
				if (answer.isAnalysisEligible() && request.nonverbalMetrics() != null) {
					nonverbalFeedbackService.save(answer, request.nonverbalMetrics(), session.getAnswerLanguage());
				}

				int currentQuestionCount = questionRepository.countBySessionId(session.getId());
				boolean needsFollowUp = currentQuestionCount < session.getTotalQuestions();
				return new SubmitContext(
						answer.getId(),
						answer.getCreatedAt(),
						answer.isAnalysisEligible() ? answer.analysisText() : "",
						session.getId(),
						question.getContent(),
						question.getQuestionType(),
						session.getResumeContent(),
						session.getAnswerLanguage(),
						session.getEffectiveInterviewerStyle(),
						request.shouldPolish() && answer.isAnalysisEligible(),
						needsFollowUp,
						sessionQuestions,
						status
				);
			});
		} catch (DataIntegrityViolationException e) {
			throw new BusinessException(ErrorCode.CONFLICT, "이미 해당 질문에 대한 답변이 존재합니다.");
		}

		String polishedText = ctx.responseText();
		String followUpContent = null;
		if (ctx.needsPolish() && ctx.needsFollowUp()) {
			var result = llmFeedbackService.polishAndGenerateFollowUp(ctx.questionContent(), ctx.responseText(), ctx.resumeContent(), ctx.answerLanguage(), ctx.interviewerStyle(), ctx.sessionQuestions());
			polishedText = result.polishedTranscript();
			followUpContent = result.followUpQuestion();
		} else if (ctx.needsPolish()) {
			polishedText = llmFeedbackService.polishTranscript(ctx.questionContent(), ctx.responseText(), ctx.answerLanguage());
		} else if (ctx.needsFollowUp()) {
			followUpContent = llmFeedbackService.generateFollowUpQuestion(ctx.questionContent(), ctx.responseText(), ctx.resumeContent(), ctx.answerLanguage(), ctx.interviewerStyle(), ctx.sessionQuestions());
		}
		final String resolvedPolishedText = polishedText;
		final String resolvedFollowUpContent = followUpContent;
		QuestionResponse nextQuestionResponse = null;
		boolean polishedChanged = ctx.needsPolish() && !Objects.equals(resolvedPolishedText, ctx.responseText());
		if (polishedChanged || (ctx.needsFollowUp() && resolvedFollowUpContent != null)) {
			nextQuestionResponse = transactionTemplate.execute(tx -> {
				if (ctx.needsPolish() && !isBlank(resolvedPolishedText) && !resolvedPolishedText.equals(ctx.responseText())) {
					answerRepository.findById(ctx.answerId()).ifPresent(answer -> answer.updateSubmittedText(resolvedPolishedText));
				}
				if (!ctx.needsFollowUp() || resolvedFollowUpContent == null) return null;
				InterviewSession session = interviewSessionRepository.findById(ctx.sessionId()).orElse(null);
				if (session == null || session.getStatus() != SessionStatus.IN_PROGRESS) {
					return null;
				}
				List<Question> existingQuestions = questionRepository.findBySessionIdOrderByOrderNumAsc(ctx.sessionId());
				if (existingQuestions.size() >= session.getTotalQuestions()) {
					return null;
				}
				int nextOrderNum = existingQuestions.stream()
						.mapToInt(Question::getOrderNum)
						.max()
						.orElse(0) + 1;

				Question nextQuestion = Question.create(
						session,
						resolvedFollowUpContent,
						ctx.questionType(),
						nextOrderNum,
						180
				);
				questionRepository.save(nextQuestion);
				return QuestionResponse.from(nextQuestion);
			});
		}
		String effectivePolishedText = ctx.needsPolish() && !isBlank(resolvedPolishedText) ? resolvedPolishedText : ctx.responseText();
		return new SubmitAnswerResponse(ctx.answerId(), request.questionId(), ctx.status(), "PROCESSING", ctx.createdAt(), effectivePolishedText, nextQuestionResponse);
	}

	private boolean isBlank(String value) { return value == null || value.isBlank(); }

	public AnswerAnalysisResponse getAnalysis(Long userId, Long answerId) {
		record AnalysisPrep(AnswerAnalysisResponse cached, String text, String question, AnswerLanguage language, InterviewerStyle interviewerStyle) {}

		AnalysisPrep prep;
		try {
			prep = transactionTemplate.execute(tx -> {
				Answer answer = getOwnedAnswer(userId, answerId);
				Question question = answer.getQuestion();
				AnswerLanguage language = question.getSession().getAnswerLanguage();
				InterviewerStyle interviewerStyle = question.getSession().getEffectiveInterviewerStyle();
				if (!answer.isAnalysisEligible()) {
					throw new CustomException(ErrorCode.VALIDATION_ERROR, "분석할 답변이 없습니다.");
				}
				if (answer.hasValidStar() && answer.hasValidFeedback()) {
					return new AnalysisPrep(toAnalysisResponse(answer, answer.getStarAnalysis(), answer.getLlmFeedback()),
							 null, null, null, interviewerStyle);
				}
				return new AnalysisPrep(null, answer.analysisText(), question.getContent(), language, interviewerStyle);
			});
		} catch (DataIntegrityViolationException e) {
			// A concurrent request may already have backfilled speech_analysis for this answer.
			return transactionTemplate.execute(tx -> {
				Answer answer = getOwnedAnswer(userId, answerId);
				if (!answer.isAnalysisReady()) throw e;
				return toAnalysisResponse(answer, answer.getStarAnalysis(), answer.getLlmFeedback());
			});
		}
		if (prep.cached() != null) return prep.cached();

		// Never hold a database transaction open during the provider call.
		var result = llmFeedbackService.generateAnalysis(prep.text(), prep.question(), prep.language(), prep.interviewerStyle());
		try {
			return transactionTemplate.execute(tx -> {
				Answer answer = getOwnedAnswer(userId, answerId);
				LlmFeedback llm = answer.getLlmFeedback();
				if (!answer.hasValidFeedback()) {
					var fp = result.feedback();
					List<String> followups = fp.followupQuestions() == null ? List.of() : fp.followupQuestions();
					if (llm == null) llm = LlmFeedback.forAnswer(answer);
					llm.replaceFeedback(fp.strength(), fp.weakness(), fp.improvement(),
							followups.size() > 0 ? followups.get(0) : null,
							followups.size() > 1 ? followups.get(1) : null,
							followups.size() > 2 ? followups.get(2) : null);
					llmFeedbackRepository.save(llm);
				}

				StarAnalysis star = answer.getStarAnalysis();
				if (!answer.hasValidStar()) {
					var sp = result.star();
					if (star == null) star = StarAnalysis.forAnswer(answer);
					star.replaceScores(sp.situationScore(), sp.taskScore(), sp.actionScore(), sp.resultScore(),
							sp.situationFeedback(), sp.taskFeedback(), sp.actionFeedback(), sp.resultFeedback());
					starAnalysisRepository.save(star);
				}
				return toAnalysisResponse(answer, star, llm);
			});
		} catch (DataIntegrityViolationException e) {
			// A concurrent request may already have completed the same analysis.
			return transactionTemplate.execute(tx -> {
				Answer answer = getOwnedAnswer(userId, answerId);
				if (!answer.isAnalysisReady()) throw e;
				return toAnalysisResponse(answer, answer.getStarAnalysis(), answer.getLlmFeedback());
			});
		}
	}

	private Answer getOwnedAnswer(Long userId, Long answerId) {
		Answer answer = answerRepository.findByIdWithQuestionSessionUser(answerId)
				.orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "답변을 찾을 수 없습니다."));
		if (!answer.getQuestion().getSession().getUser().getId().equals(userId)) {
			throw new CustomException(ErrorCode.FORBIDDEN, "해당 답변을 조회할 권한이 없습니다.");
		}
		return answer;
	}

	private AnswerAnalysisResponse toAnalysisResponse(Answer answer, StarAnalysis star, LlmFeedback llm) {
		// Recover speech omitted by older clients, including timed-out drafts.
		SpeechAnalysis speech = answer.getSpeechAnalysis();
		if (speech == null && answer.isAnalysisEligible()) {
			AnswerLanguage language = (answer.getQuestion() != null && answer.getQuestion().getSession() != null)
					? answer.getQuestion().getSession().getAnswerLanguage()
					: null;
			speech = speechMetricsService.analyzeAndSave(answer, answer.analysisText(),
					Objects.requireNonNullElse(answer.getDurationSec(), 1),
					language);
		}
		return new AnswerAnalysisResponse(answer.getId(), answer.analysisText(), answer.getTranscript(),
				answer.getDurationSec(), toSpeechView(speech), toStarView(star),
				toNonverbalView(answer.getNonverbalAnalysis()),
				toLlmView(llm));
	}

	private SpeechAnalysisView toSpeechView(SpeechAnalysis entity) {
		if (entity == null) {
			return null;
		}
		return new SpeechAnalysisView(
				entity.getWpm() == null ? null : entity.getWpm().doubleValue(),
				entity.getFillerCount(),
				parseFillerWords(entity.getFillerWordsJson()),
				entity.getSilenceRatio() == null ? null : entity.getSilenceRatio().doubleValue(),
				entity.getPaceScore() == null ? null : entity.getPaceScore().doubleValue(),
				entity.getClarityScore() == null ? null : entity.getClarityScore().doubleValue(),
				entity.getFeedback()
		);
	}

	private StarAnalysisView toStarView(StarAnalysis entity) {
		if (entity == null) {
			return null;
		}
		return new StarAnalysisView(
				toDouble(entity.getSituationScore()),
				toDouble(entity.getTaskScore()),
				toDouble(entity.getActionScore()),
				toDouble(entity.getResultScore()),
				toDouble(entity.getTotalScore()),
				entity.getSituationFeedback(),
				entity.getTaskFeedback(),
				entity.getActionFeedback(),
				entity.getResultFeedback()
		);
	}

	private NonverbalAnalysisView toNonverbalView(NonverbalAnalysis entity) {
		if (entity == null) {
			return null;
		}
		return new NonverbalAnalysisView(
				toDouble(entity.getEyeContactScore()),
				toDouble(entity.getConfidenceScore()),
				toDouble(entity.getAnxietyScore()),
				toDouble(entity.getSmileRatio()),
				toDouble(entity.getHeadStabilityScore()),
				entity.getDominantEmotion(),
				parseEmotionDistribution(entity.getEmotionDistributionJson()),
				entity.getFeedback()
		);
	}

	private LlmFeedbackView toLlmView(LlmFeedback entity) {
		if (entity == null) {
			return null;
		}
		List<String> followups = Stream.of(
						entity.getFollowupQuestion1(),
						entity.getFollowupQuestion2(),
						entity.getFollowupQuestion3()
				)
				.filter(Objects::nonNull)
				.filter(s -> !s.isBlank())
				.toList();

		return new LlmFeedbackView(
				entity.getStrength(),
				entity.getWeakness(),
				entity.getImprovement(),
				followups.isEmpty() ? List.of() : followups
		);
	}

	private static Double toDouble(Float value) {
		return value == null ? null : value.doubleValue();
	}

	private Map<String, Integer> parseFillerWords(String json) {
		if (json == null || json.isBlank()) {
			return Map.of();
		}
		try {
			return objectMapper.readValue(json, new TypeReference<>() {
			});
		} catch (Exception e) {
			return Map.of();
		}
	}

	private Map<String, Double> parseEmotionDistribution(String json) {
		if (json == null || json.isBlank()) {
			return Map.of();
		}
		try {
			return objectMapper.readValue(json, new TypeReference<>() {
			});
		} catch (Exception e) {
			return Map.of();
		}
	}
}
