package com.capstone.deepterview.domain.report.service;

import com.capstone.deepterview.domain.answer.domain.Answer;
import com.capstone.deepterview.domain.answer.repository.AnswerRepository;
import com.capstone.deepterview.domain.interview.domain.AnswerLanguage;
import com.capstone.deepterview.domain.interview.domain.InterviewSession;
import com.capstone.deepterview.domain.interview.domain.InterviewerStyle;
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
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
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
    private final EntityManager entityManager;

    @Transactional(readOnly = true)
    public SessionReportResponse getReport(Long userId, Long sessionId) {
        InterviewSession session = getOwnedSession(userId, sessionId);
        if (session.getStatus() != SessionStatus.COMPLETED) {
            throw new CustomException(ErrorCode.VALIDATION_ERROR, "세션이 완료되지 않아 리포트를 조회할 수 없습니다.");
        }
        return feedbackReportRepository.findBySession_Id(sessionId)
                .map(report -> SessionReportResponse.of(report, report.needsRegeneration(eligibleAnswers(sessionId))))
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "종합 리포트가 아직 생성되지 않았습니다."));
    }

    public SessionReportResponse generateOrGetReport(Long userId, Long sessionId) {
        record ReportPrep(
                SessionReportResponse existingReport,
                InterviewSession session,
                List<Answer> answers,
                AnswerLanguage language,
                InterviewerStyle interviewerStyle
        ) {}

        ReportPrep prep = transactionTemplate.execute(tx -> {
            InterviewSession session = getOwnedSession(userId, sessionId);

            if (session.getStatus() != SessionStatus.COMPLETED) {
                throw new CustomException(ErrorCode.VALIDATION_ERROR, "완료된 세션만 리포트를 생성할 수 있습니다.");
            }

            List<Answer> answers = eligibleAnswers(sessionId);
            if (answers.isEmpty()) {
                throw new CustomException(ErrorCode.VALIDATION_ERROR, "리포트를 생성하려면 최소 1개 이상의 답변이 필요합니다.");
            }
            if (answers.stream().anyMatch(a -> !a.isAnalysisReady())) {
                throw new CustomException(ErrorCode.CONFLICT, "답변 분석이 완료되지 않았습니다.");
            }
            Optional<FeedbackReport> existing = feedbackReportRepository.findBySession_Id(sessionId);
            if (existing.isPresent() && !existing.get().needsRegeneration(answers)) {
                return new ReportPrep(SessionReportResponse.of(existing.get(), false), null, null, null, null);
            }

            AnswerLanguage language = session.getAnswerLanguage() != null ? session.getAnswerLanguage() : AnswerLanguage.KOREAN;
            return new ReportPrep(null, session, answers, language, session.getEffectiveInterviewerStyle());
        });

        if (prep.existingReport() != null) {
            return prep.existingReport();
        }

        LlmReportSummary summary;
        try {
            summary = llmFeedbackService.generateReportSummary(prep.session(), prep.answers(), prep.language(), prep.interviewerStyle());
        } catch (CustomException e) {
            throw e;
        } catch (Exception e) {
            log.error("LLM 종합 리포트 요약 생성 실패 sessionId={}", sessionId, e);
            throw new CustomException(ErrorCode.INTERNAL_SERVER_ERROR,
                    "AI 리포트 요약을 일시적으로 생성할 수 없습니다. 잠시 후 다시 시도해 주세요.");
        }

        try {
            return transactionTemplate.execute(tx -> {
                InterviewSession managedSession = getOwnedSession(userId, sessionId);
                List<Answer> current = eligibleAnswers(sessionId);
                if (current.size() != prep.answers().size() || current.stream().anyMatch(a -> !a.isAnalysisReady())) {
                    throw new CustomException(ErrorCode.CONFLICT, "답변 분석이 완료되지 않았습니다.");
                }
                Float speechScore = computeSpeechScore(current);
                Float nonverbalScore = computeNonverbalScore(current);
                Float contentScore = computeContentScore(current);
                Float overallScore = computeOverallScore(speechScore, nonverbalScore, contentScore);
                Grade grade = computeGrade(overallScore);

                Optional<FeedbackReport> concurrent = feedbackReportRepository.findBySession_Id(sessionId);
                FeedbackReport report;
                if (concurrent.isPresent()) {
                    report = concurrent.get();
                    if (!report.needsRegeneration(current)) return SessionReportResponse.of(report, false);
                    LocalDateTime previousUpdatedAt = report.getUpdatedAt();
                    // Update in place only after the new summary succeeded. The session key is unique.
                    report.replace(speechScore, nonverbalScore, contentScore, overallScore,
                            grade, summary.strengthSummary(), summary.weaknessSummary(),
                            summary.improvementPriority(), summary.aiSummary());
                    FeedbackReport saved = feedbackReportRepository.saveAndFlush(report);
                    LocalDateTime latestPartAt = FeedbackReport.latestAnalysisTimestamp(current);
                    if (saved.getUpdatedAt() == null
                            || Objects.equals(previousUpdatedAt, saved.getUpdatedAt())
                            || (latestPartAt != null && latestPartAt.isAfter(saved.getUpdatedAt()))) {
                        // Hibernate skips @PreUpdate when all fields match the loaded snapshot.
                        LocalDateTime now = LocalDateTime.now();
                        LocalDateTime refreshedAt = (latestPartAt != null && latestPartAt.isAfter(now))
                                ? latestPartAt : now;
                        entityManager.createQuery("update FeedbackReport r set r.updatedAt = :now where r.id = :id")
                                .setParameter("now", refreshedAt)
                                .setParameter("id", saved.getId())
                                .executeUpdate();
                    }
                    return SessionReportResponse.of(saved, false);
                } else {
                    report = FeedbackReport.create(managedSession, speechScore, nonverbalScore,
                            contentScore, overallScore, grade, summary.strengthSummary(),
                            summary.weaknessSummary(), summary.improvementPriority(), summary.aiSummary());
                    return SessionReportResponse.of(feedbackReportRepository.save(report), false);
                }
            });
        } catch (DataIntegrityViolationException e) {
            return transactionTemplate.execute(tx ->
                    feedbackReportRepository.findBySession_Id(sessionId)
                            .filter(report -> !report.needsRegeneration(eligibleAnswers(sessionId)))
                            .map(report -> SessionReportResponse.of(report, false))
                            .orElseThrow(() -> e)
            );
        }
    }

    private List<Answer> eligibleAnswers(Long sessionId) {
        return answerRepository.findBySessionIdWithQuestionOrderByOrderNum(sessionId)
                .stream().filter(Answer::isAnalysisEligible).toList();
    }

    private Float computeSpeechScore(List<Answer> answers) {
        return FeedbackReport.computeSpeechScore(answers);
    }

    private Float computeNonverbalScore(List<Answer> answers) {
        return FeedbackReport.computeNonverbalScore(answers);
    }

    private Float computeContentScore(List<Answer> answers) {
        return FeedbackReport.computeContentScore(answers);
    }

    private Float computeOverallScore(Float speech, Float nonverbal, Float content) {
        return FeedbackReport.computeOverallScore(speech, nonverbal, content);
    }

    private Grade computeGrade(Float score) {
        return FeedbackReport.computeGrade(score);
    }

    private InterviewSession getOwnedSession(Long userId, Long sessionId) {
        return interviewSessionRepository.findByIdAndUserId(sessionId, userId)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "세션을 찾을 수 없습니다."));
    }
}
