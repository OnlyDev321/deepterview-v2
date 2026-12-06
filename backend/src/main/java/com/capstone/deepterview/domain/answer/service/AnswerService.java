package com.capstone.deepterview.domain.answer.service;

import com.capstone.deepterview.domain.answer.domain.*;
import com.capstone.deepterview.domain.answer.dto.request.SubmitAnswerRequest;
import com.capstone.deepterview.domain.answer.dto.response.*;
import com.capstone.deepterview.domain.answer.repository.*;
import com.capstone.deepterview.domain.interview.domain.AnswerLanguage;
import com.capstone.deepterview.domain.interview.domain.InterviewSession;
import com.capstone.deepterview.domain.interview.domain.Question;
import com.capstone.deepterview.domain.interview.domain.QuestionType;
import com.capstone.deepterview.domain.interview.domain.SessionStatus;
import com.capstone.deepterview.domain.interview.repository.InterviewSessionRepository;
import com.capstone.deepterview.domain.interview.repository.QuestionRepository;
import com.capstone.deepterview.global.ai.LlmAnalysisResult;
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
	private final SpeechAnalysisRepository speechAnalysisRepository;
	private final StarAnalysisRepository starAnalysisRepository;
	private final NonverbalAnalysisRepository nonverbalAnalysisRepository;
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

		record SubmitContext(
				Long sessionId,
				String questionContent,
				QuestionType questionType,
				String resumeContent,
				AnswerLanguage answerLanguage,
				boolean needsFollowUp,
				SubmitAnswerResponse response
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

				Answer answer = Answer.create(question, request.transcript(), request.transcript(), request.durationSec(), status);
				answerRepository.save(answer);
				if (status == CompletionStatus.COMPLETED) {
					speechMetricsService.analyzeAndSave(answer, request.transcript(), request.durationSec(), session.getAnswerLanguage());
				}
				if (request.nonverbalMetrics() != null) {
					nonverbalFeedbackService.save(answer, request.nonverbalMetrics(), session.getAnswerLanguage());
				}

				int currentQuestionCount = questionRepository.countBySessionId(session.getId());
				boolean needsFollowUp = currentQuestionCount < session.getTotalQuestions();
				return new SubmitContext(
						session.getId(),
						question.getContent(),
						question.getQuestionType(),
						session.getResumeContent(),
						session.getAnswerLanguage(),
						needsFollowUp,
						SubmitAnswerResponse.of(answer)
				);
			});
		} catch (DataIntegrityViolationException e) {
			throw new BusinessException(ErrorCode.CONFLICT, "이미 해당 질문에 대한 답변이 존재합니다.");
		}

		// Generate next question outside transaction
		if (ctx.needsFollowUp()) {
			String followUpContent = llmFeedbackService.generateFollowUpQuestion(
					ctx.questionContent(),
					request.transcript(),
					ctx.resumeContent(),
					ctx.answerLanguage()
			);

			transactionTemplate.executeWithoutResult(tx -> {
				InterviewSession session = interviewSessionRepository.findById(ctx.sessionId()).orElse(null);
				if (session == null || session.getStatus() != SessionStatus.IN_PROGRESS) {
					return;
				}
				List<Question> existingQuestions = questionRepository.findBySessionIdOrderByOrderNumAsc(ctx.sessionId());
				if (existingQuestions.size() >= session.getTotalQuestions()) {
					return;
				}
				int nextOrderNum = existingQuestions.stream()
						.mapToInt(Question::getOrderNum)
						.max()
						.orElse(0) + 1;

				Question nextQuestion = Question.create(
						session,
						followUpContent,
						ctx.questionType(),
						nextOrderNum,
						180
				);
				questionRepository.save(nextQuestion);
			});
		}

		return ctx.response();
	}

	public AnswerAnalysisResponse getAnalysis(Long userId, Long answerId) {
		record AnalysisPrep(
				AnswerAnalysisResponse existingResponse,
				String analyzeText,
				String questionContent,
				AnswerLanguage answerLanguage,
				String submittedText,
				String transcript,
				Integer durationSec,
				SpeechAnalysisView speech,
				NonverbalAnalysisView nonverbal
		) {}

		AnalysisPrep prep = transactionTemplate.execute(tx -> {
			Answer answer = answerRepository.findByIdWithQuestionSessionUser(answerId)
					.orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "답변을 찾을 수 없습니다."));

			if (!answer.getQuestion().getSession().getUser().getId().equals(userId)) {
				throw new CustomException(ErrorCode.FORBIDDEN, "해당 답변을 조회할 권한이 없습니다.");
			}

			SpeechAnalysisView speech = speechAnalysisRepository.findByAnswer_Id(answerId)
					.map(this::toSpeechView)
					.orElse(null);

			NonverbalAnalysisView nonverbal = nonverbalAnalysisRepository.findByAnswer_Id(answerId)
					.map(this::toNonverbalView)
					.orElse(null);

			Optional<LlmFeedback> existingLlm = llmFeedbackRepository.findByAnswer_Id(answerId);
			Optional<StarAnalysis> existingStar = starAnalysisRepository.findByAnswer_Id(answerId);

			String submittedText = answer.getSubmittedText() != null ? answer.getSubmittedText() : answer.getTranscript();
			if (existingLlm.isPresent()) {
				return new AnalysisPrep(
						new AnswerAnalysisResponse(
								answer.getId(),
								submittedText,
								answer.getTranscript(),
								answer.getDurationSec(),
								speech,
								existingStar.map(this::toStarView).orElse(null),
								nonverbal,
								toLlmView(existingLlm.get())
						),
						null, null, null, null, null, null, null, null
				);
			}

			return new AnalysisPrep(
					null,
					submittedText,
					answer.getQuestion().getContent(),
					answer.getQuestion().getSession().getAnswerLanguage(),
					submittedText,
					answer.getTranscript(),
					answer.getDurationSec(),
					speech,
					nonverbal
			);
		});

		if (prep.existingResponse() != null) {
			return prep.existingResponse();
		}

		LlmAnalysisResult result = llmFeedbackService.generateAnalysis(
				prep.analyzeText(),
				prep.questionContent(),
				prep.answerLanguage()
		);

		try {
			return transactionTemplate.execute(tx -> {
				Optional<LlmFeedback> existingLlm = llmFeedbackRepository.findByAnswer_Id(answerId);
				if (existingLlm.isPresent()) {
					StarAnalysisView existingStar = starAnalysisRepository.findByAnswer_Id(answerId)
							.map(this::toStarView)
							.orElse(null);
					return new AnswerAnalysisResponse(
							answerId,
							prep.submittedText(),
							prep.transcript(),
							prep.durationSec(),
							prep.speech(),
							existingStar,
							prep.nonverbal(),
							toLlmView(existingLlm.get())
					);
				}

				Answer answer = answerRepository.findById(answerId)
						.orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "답변을 찾을 수 없습니다."));

				LlmAnalysisResult.FeedbackPart fp = result.feedback();
				List<String> followups = (fp != null && fp.followupQuestions() != null) ? fp.followupQuestions() : List.of();
				LlmFeedback savedLlm = llmFeedbackRepository.save(LlmFeedback.create(
						answer,
						fp != null ? fp.strength() : null,
						fp != null ? fp.weakness() : null,
						fp != null ? fp.improvement() : null,
						followups.size() > 0 ? followups.get(0) : null,
						followups.size() > 1 ? followups.get(1) : null,
						followups.size() > 2 ? followups.get(2) : null,
						null, null, null, null, null
				));
				LlmFeedbackView llm = toLlmView(savedLlm);

				StarAnalysisView star = null;
				if (result.star() != null) {
					LlmAnalysisResult.StarPart sp = result.star();
					Float situationScore = clampStarScore(sp.situationScore());
					Float taskScore = clampStarScore(sp.taskScore());
					Float actionScore = clampStarScore(sp.actionScore());
					Float resultScore = clampStarScore(sp.resultScore());
					float totalScore = calculateStarTotalScore(situationScore, taskScore, actionScore, resultScore);
					StarAnalysis savedStar = starAnalysisRepository.save(StarAnalysis.create(
							answer,
							situationScore,
							taskScore,
							actionScore,
							resultScore,
							totalScore,
							sp.situationFeedback(),
							sp.taskFeedback(),
							sp.actionFeedback(),
							sp.resultFeedback()
					));
					star = toStarView(savedStar);
				}

				return new AnswerAnalysisResponse(
						answerId,
						prep.submittedText(),
						prep.transcript(),
						prep.durationSec(),
						prep.speech(),
						star,
						prep.nonverbal(),
						llm
				);
			});
		} catch (DataIntegrityViolationException e) {
			return transactionTemplate.execute(tx -> {
				LlmFeedback existingLlm = llmFeedbackRepository.findByAnswer_Id(answerId)
						.orElseThrow(() -> e);
				StarAnalysisView existingStar = starAnalysisRepository.findByAnswer_Id(answerId)
						.map(this::toStarView)
						.orElse(null);
				SpeechAnalysisView speech = speechAnalysisRepository.findByAnswer_Id(answerId)
						.map(this::toSpeechView)
						.orElse(prep.speech());
				NonverbalAnalysisView nonverbal = nonverbalAnalysisRepository.findByAnswer_Id(answerId)
						.map(this::toNonverbalView)
						.orElse(prep.nonverbal());
				return new AnswerAnalysisResponse(
						answerId,
						prep.submittedText(),
						prep.transcript(),
						prep.durationSec(),
						speech,
						existingStar,
						nonverbal,
						toLlmView(existingLlm)
				);
			});
		}
	}

	private Float clampStarScore(Float score) {
		if (score == null || !Float.isFinite(score)) {
			return null;
		}
		return Math.max(0f, Math.min(10f, score));
	}

	private float calculateStarTotalScore(Float situationScore, Float taskScore, Float actionScore, Float resultScore) {
		float sum = 0f;
		if (situationScore != null) { sum += situationScore; }
		if (taskScore != null) { sum += taskScore; }
		if (actionScore != null) { sum += actionScore; }
		if (resultScore != null) { sum += resultScore; }
		return sum; // 최대 40점 (각 항목 최대 10점)
	}

	private SpeechAnalysisView toSpeechView(SpeechAnalysis entity) {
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
