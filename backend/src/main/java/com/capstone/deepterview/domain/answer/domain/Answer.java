package com.capstone.deepterview.domain.answer.domain;

import com.capstone.deepterview.domain.interview.domain.Question;
import com.capstone.deepterview.global.common.BaseTimeEntity;
import jakarta.persistence.*;
import lombok.Getter;
import org.hibernate.annotations.SQLRestriction;

import java.time.LocalDateTime;

@Getter
@Entity
@Table(name = "answer")
@SQLRestriction("deleted_at is null")
public class Answer extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@OneToOne(optional = false)
	@JoinColumn(name = "question_id", unique = true)
	private Question question;

	@Lob
	@Column(name = "submitted_text", columnDefinition = "LONGTEXT")
	private String submittedText;

	@Lob
	@Column(columnDefinition = "LONGTEXT")
	private String transcript;

	@Column(name = "duration_sec")
	private Integer durationSec;

	@Enumerated(EnumType.STRING)
	@Column(name = "completion_status", nullable = false, length = 20)
	private CompletionStatus completionStatus;

	@Column(name = "deleted_at")
	private LocalDateTime deletedAt;

	@OneToOne(mappedBy = "answer")
	private SpeechAnalysis speechAnalysis;

	@OneToOne(mappedBy = "answer")
	private StarAnalysis starAnalysis;

	@OneToOne(mappedBy = "answer")
	private NonverbalAnalysis nonverbalAnalysis;

	@OneToOne(mappedBy = "answer")
	private LlmFeedback llmFeedback;

	protected Answer() {
	}

	public static Answer create(
			Question question,
			String submittedText,
			String transcript,
			Integer durationSec,
			CompletionStatus completionStatus
	) {
		Answer answer = new Answer();
		answer.question = question;
		answer.submittedText = submittedText;
		answer.transcript = transcript;
		answer.durationSec = durationSec;
		answer.completionStatus = completionStatus;
		return answer;
	}

	public String analysisText() {
		return submittedText != null ? submittedText : transcript;
	}

	public void updateSubmittedText(String submittedText) {
		if (submittedText != null && !submittedText.isBlank()) {
			this.submittedText = submittedText;
		}
	}

	public boolean isAnalysisEligible() {
		String text = analysisText();
		if (completionStatus == CompletionStatus.SKIPPED || text == null || text.isBlank()) return false;
		// Older clients submitted a localized placeholder instead of an empty timeout.
		if (completionStatus != CompletionStatus.TIMEOUT) return true;
		return switch (text.strip()) {
			case "(시간 초과 - 답변 없음)", "(Timeout – No Answer)", "(Hết thời gian – Không trả lời)" -> false;
			default -> true;
		};
	}

	public boolean hasValidStar() {
		return starAnalysis != null && starAnalysis.isComplete();
	}

	public boolean hasValidFeedback() {
		return llmFeedback != null && llmFeedback.isComplete();
	}

	public boolean isAnalysisReady() {
		return isAnalysisEligible() && speechAnalysis != null && hasValidStar() && hasValidFeedback();
	}

	public void softDelete(LocalDateTime deletedAt) {
		this.deletedAt = deletedAt;
	}
}

