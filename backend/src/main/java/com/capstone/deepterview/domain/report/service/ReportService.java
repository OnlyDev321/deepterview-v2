package com.capstone.deepterview.domain.report.service;

import com.capstone.deepterview.domain.answer.domain.Answer;
import com.capstone.deepterview.domain.answer.domain.NonverbalAnalysis;
import com.capstone.deepterview.domain.answer.domain.SpeechAnalysis;
import com.capstone.deepterview.domain.answer.domain.StarAnalysis;
import com.capstone.deepterview.domain.answer.repository.AnswerRepository;
import com.capstone.deepterview.domain.interview.domain.AnswerLanguage;
import com.capstone.deepterview.domain.interview.domain.InterviewSession;
import com.capstone.deepterview.domain.interview.domain.SessionStatus;
import com.capstone.deepterview.domain.interview.dto.response.SessionReportResponse;
import com.capstone.deepterview.domain.interview.repository.InterviewSessionRepository;
import com.capstone.deepterview.domain.report.domain.FeedbackReport;
import com.capstone.deepterview.domain.report.domain.Grade;
import com.capstone.deepterview.domain.report.repository.FeedbackReportRepository;
import com.capstone.deepterview.global.ai.LlmFeedbackService;
import com.capstone.deepterview.global.ai.LlmReportSummary;
import com.capstone.deepterview.global.exception.CustomException;
import com.capstone.deepterview.global.exception.ErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Objects;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class ReportService {

    private final InterviewSessionRepository interviewSessionRepository;
    private final FeedbackReportRepository feedbackReportRepository;
    private final AnswerRepository answerRepository;
    private final LlmFeedbackService llmFeedbackService;
    private final TransactionTemplate transactionTemplate;

    @Transactional(readOnly = true)
    public SessionReportResponse getReport(Long userId, Long sessionId) {
        InterviewSession session = getOwnedSession(userId, sessionId);
        if (session.getStatus() != SessionStatus.COMPLETED) {
            throw new CustomException(ErrorCode.VALIDATION_ERROR, "세션이 완료되지 않아 리포트를 조회할 수 없습니다.");
        }
        return feedbackReportRepository.findBySession_Id(sessionId)
                .map(SessionReportResponse::of)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "종합 리포트가 아직 생성되지 않았습니다."));
    }

    public SessionReportResponse generateOrGetReport(Long userId, Long sessionId) {
        record ReportPrep(
                SessionReportResponse existingReport,
                InterviewSession session,
                List<Answer> answers,
                AnswerLanguage language,
                Float speechScore,
                Float nonverbalScore,
                Float contentScore,
                Float overallScore,
                Grade grade
        ) {}

        ReportPrep prep = transactionTemplate.execute(tx -> {
            InterviewSession session = getOwnedSession(userId, sessionId);

            Optional<FeedbackReport> existing = feedbackReportRepository.findBySession_Id(sessionId);
            if (existing.isPresent()) {
                return new ReportPrep(SessionReportResponse.of(existing.get()), null, null, null, null, null, null, null, null);
            }

            if (session.getStatus() != SessionStatus.COMPLETED) {
                throw new CustomException(ErrorCode.VALIDATION_ERROR, "완료된 세션만 리포트를 생성할 수 있습니다.");
            }

            List<Answer> answers = answerRepository.findBySessionIdWithQuestionOrderByOrderNum(sessionId);
            if (answers.isEmpty()) {
                throw new CustomException(ErrorCode.VALIDATION_ERROR, "리포트를 생성하려면 최소 1개 이상의 답변이 필요합니다.");
            }

            // Initialize fields needed outside transaction for LLM prompt building
            session.getJobTitle();
            session.getSessionType();
            AnswerLanguage language = session.getAnswerLanguage() != null ? session.getAnswerLanguage() : AnswerLanguage.KOREAN;
            answers.forEach(a -> {
                if (a.getQuestion() != null) {
                    a.getQuestion().getContent();
                }
                if (a.getLlmFeedback() != null) {
                    a.getLlmFeedback().getStrength();
                    a.getLlmFeedback().getWeakness();
                    a.getLlmFeedback().getImprovement();
                }
                if (a.getStarAnalysis() != null) {
                    a.getStarAnalysis().getTotalScore();
                }
            });

            Float speechScore = computeSpeechScore(answers);
            Float nonverbalScore = computeNonverbalScore(answers);
            Float contentScore = computeContentScore(answers);
            Float overallScore = computeOverallScore(speechScore, nonverbalScore, contentScore);
            Grade grade = computeGrade(overallScore);

            return new ReportPrep(null, session, answers, language, speechScore, nonverbalScore, contentScore, overallScore, grade);
        });

        if (prep.existingReport() != null) {
            return prep.existingReport();
        }

        LlmReportSummary summary;
        try {
            summary = llmFeedbackService.generateReportSummary(prep.session(), prep.answers(), prep.language());
        } catch (CustomException e) {
            throw e;
        } catch (Exception e) {
            log.error("LLM 종합 리포트 요약 생성 실패 sessionId={}", sessionId, e);
            throw new CustomException(ErrorCode.INTERNAL_SERVER_ERROR,
                    "AI 리포트 요약을 일시적으로 생성할 수 없습니다. 잠시 후 다시 시도해 주세요.");
        }

        try {
            return transactionTemplate.execute(tx -> {
                Optional<FeedbackReport> concurrent = feedbackReportRepository.findBySession_Id(sessionId);
                if (concurrent.isPresent()) {
                    return SessionReportResponse.of(concurrent.get());
                }

                InterviewSession managedSession = interviewSessionRepository.getReferenceById(sessionId);
                FeedbackReport report = feedbackReportRepository.save(FeedbackReport.create(
                        managedSession,
                        prep.speechScore(),
                        prep.nonverbalScore(),
                        prep.contentScore(),
                        prep.overallScore(),
                        prep.grade(),
                        summary.strengthSummary(),
                        summary.weaknessSummary(),
                        summary.improvementPriority(),
                        summary.aiSummary()));

                return SessionReportResponse.of(report);
            });
        } catch (DataIntegrityViolationException e) {
            return transactionTemplate.execute(tx ->
                    feedbackReportRepository.findBySession_Id(sessionId)
                            .map(SessionReportResponse::of)
                            .orElseThrow(() -> e)
            );
        }
    }

    private Float computeSpeechScore(List<Answer> answers) {
        List<Float> scores = answers.stream()
                .map(Answer::getSpeechAnalysis)
                .filter(Objects::nonNull)
                .map(s -> {
                    float sum = 0;
                    int count = 0;
                    if (s.getPaceScore() != null) {
                        sum += s.getPaceScore();
                        count++;
                    }
                    if (s.getClarityScore() != null) {
                        sum += s.getClarityScore();
                        count++;
                    }
                    return count > 0 ? sum / count : null;
                })
                .filter(Objects::nonNull)
                .toList();
        return scores.isEmpty() ? null
                : (float) scores.stream().mapToDouble(Float::doubleValue).average().orElse(0);
    }

    private Float computeNonverbalScore(List<Answer> answers) {
        List<Float> scores = answers.stream()
                .map(Answer::getNonverbalAnalysis)
                .filter(Objects::nonNull)
                .map(NonverbalAnalysis::getEyeContactScore)
                .filter(Objects::nonNull)
                .toList();
        return scores.isEmpty() ? null
                : (float) scores.stream().mapToDouble(Float::doubleValue).average().orElse(0);
    }

    private Float computeContentScore(List<Answer> answers) {
        List<Float> scores = answers.stream()
                .map(Answer::getStarAnalysis)
                .filter(Objects::nonNull)
                .map(StarAnalysis::getTotalScore)
                .filter(score -> score != null && Float.isFinite(score))
                .map(s -> Math.max(0f, Math.min(40f, s)) / 40f * 100f) // totalScore 최대 40점 → 0~100 정규화
                .toList();
        return scores.isEmpty() ? null
                : (float) scores.stream().mapToDouble(Float::doubleValue).average().orElse(0);
    }

    private Float computeOverallScore(Float speech, Float nonverbal, Float content) {
        float weightedSum = 0;
        float totalWeight = 0;
        if (speech != null) {
            weightedSum += speech * 0.3f;
            totalWeight += 0.3f;
        }
        if (nonverbal != null) {
            weightedSum += nonverbal * 0.3f;
            totalWeight += 0.3f;
        }
        if (content != null) {
            weightedSum += content * 0.4f;
            totalWeight += 0.4f;
        }
        return totalWeight == 0 ? null : weightedSum / totalWeight;
    }

    private Grade computeGrade(Float score) {
        if (score == null)
            return Grade.D;
        if (score >= 95)
            return Grade.S;
        if (score >= 85)
            return Grade.A;
        if (score >= 75)
            return Grade.B;
        if (score >= 65)
            return Grade.C;
        return Grade.D;
    }

    private InterviewSession getOwnedSession(Long userId, Long sessionId) {
        return interviewSessionRepository.findByIdAndUserId(sessionId, userId)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "세션을 찾을 수 없습니다."));
    }
}
