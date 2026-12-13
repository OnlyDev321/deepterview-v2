package com.capstone.deepterview.domain.report.domain;

import com.capstone.deepterview.domain.answer.domain.Answer;
import com.capstone.deepterview.domain.answer.domain.NonverbalAnalysis;
import com.capstone.deepterview.domain.answer.domain.StarAnalysis;
import com.capstone.deepterview.domain.interview.domain.InterviewSession;
import com.capstone.deepterview.global.common.BaseTimeEntity;
import jakarta.persistence.*;
import lombok.Getter;
import org.hibernate.annotations.SQLRestriction;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;
import java.util.stream.Stream;

@Getter
@Entity
@Table(name = "feedback_report")
@SQLRestriction("deleted_at is null")
public class FeedbackReport extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@OneToOne(optional = false)
	@JoinColumn(name = "session_id", unique = true)
	private InterviewSession session;

	@Column(name = "speech_score")
	private Float speechScore;

	@Column(name = "nonverbal_score")
	private Float nonverbalScore;

	@Column(name = "content_score")
	private Float contentScore;

	@Column(name = "overall_score")
	private Float overallScore;

	@Enumerated(EnumType.STRING)
	@Column(name = "grade", length = 2)
	private Grade grade;

	@Column(name = "strength_summary", columnDefinition = "LONGTEXT")
	private String strengthSummary;

	@Column(name = "weakness_summary", columnDefinition = "LONGTEXT")
	private String weaknessSummary;

	@Column(name = "improvement_priority", columnDefinition = "LONGTEXT")
	private String improvementPriority;

	@Column(name = "ai_summary", columnDefinition = "LONGTEXT")
	private String aiSummary;

	@Column(name = "deleted_at")
	private LocalDateTime deletedAt;

	protected FeedbackReport() {
	}

	public static FeedbackReport create(
			InterviewSession session,
			Float speechScore,
			Float nonverbalScore,
			Float contentScore,
			Float overallScore,
			Grade grade,
			String strengthSummary,
			String weaknessSummary,
			String improvementPriority,
			String aiSummary
	) {
		FeedbackReport report = new FeedbackReport();
		report.session = session;
		report.replace(speechScore, nonverbalScore, contentScore, overallScore, grade,
				strengthSummary, weaknessSummary, improvementPriority, aiSummary);
		return report;
	}

	public void replace(
			Float speechScore,
			Float nonverbalScore,
			Float contentScore,
			Float overallScore,
			Grade grade,
			String strengthSummary,
			String weaknessSummary,
			String improvementPriority,
			String aiSummary
	) {
		this.speechScore = speechScore;
		this.nonverbalScore = nonverbalScore;
		this.contentScore = contentScore;
		this.overallScore = overallScore;
		this.grade = grade;
		this.strengthSummary = strengthSummary;
		this.weaknessSummary = weaknessSummary;
		this.improvementPriority = improvementPriority;
		this.aiSummary = aiSummary;
	}

	public boolean needsRegeneration(List<Answer> eligible) {
		if (eligible == null || eligible.isEmpty()
				|| contentScore == null || !Float.isFinite(contentScore)
				|| overallScore == null || !Float.isFinite(overallScore)
				|| grade == null
				|| Stream.of(strengthSummary, weaknessSummary, improvementPriority, aiSummary)
						.anyMatch(text -> text == null || text.isBlank())) {
			return true;
		}
		for (Answer answer : eligible) {
			if (!answer.isAnalysisReady()) {
				return true;
			}
		}
		LocalDateTime generatedAt = getUpdatedAt() != null ? getUpdatedAt() : getCreatedAt();
		LocalDateTime latestPartAt = latestAnalysisTimestamp(eligible);
		// A legacy report may predate an analysis even if that answer is now complete.
		if (generatedAt != null && latestPartAt != null && latestPartAt.isAfter(generatedAt)) {
			return true;
		}

		Float expectedContent = computeContentScore(eligible);
		if (expectedContent == null || Math.abs(contentScore - expectedContent) > 0.01f) {
			return true;
		}

		Float expectedSpeech = computeSpeechScore(eligible);
		if (expectedSpeech != null) {
			if (speechScore == null || !Float.isFinite(speechScore)
					|| Math.abs(speechScore - expectedSpeech) > 0.01f) {
				return true;
			}
		} else if (speechScore != null) {
			return true;
		}

		Float expectedNonverbal = computeNonverbalScore(eligible);
		if (expectedNonverbal != null) {
			if (nonverbalScore == null || !Float.isFinite(nonverbalScore)
					|| Math.abs(nonverbalScore - expectedNonverbal) > 0.01f) {
				return true;
			}
		} else if (nonverbalScore != null) {
			return true;
		}

		Float expectedOverall = computeOverallScore(expectedSpeech, expectedNonverbal, expectedContent);
		if (expectedOverall == null || Math.abs(overallScore - expectedOverall) > 0.02f) {
			return true;
		}

		return grade != computeGrade(overallScore);
	}

	public static LocalDateTime latestAnalysisTimestamp(List<Answer> answers) {
		if (answers == null || answers.isEmpty()) {
			return null;
		}
		return answers.stream()
				.flatMap(answer -> Stream.<BaseTimeEntity>of(
						answer.getStarAnalysis(),
						answer.getLlmFeedback(),
						answer.getSpeechAnalysis(),
						answer.getNonverbalAnalysis()))
				.filter(Objects::nonNull)
				.map(part -> part.getUpdatedAt() != null ? part.getUpdatedAt() : part.getCreatedAt())
				.filter(Objects::nonNull)
				.max(LocalDateTime::compareTo)
				.orElse(null);
	}

	public static Float computeSpeechScore(List<Answer> answers) {
		if (answers == null || answers.isEmpty()) {
			return null;
		}
		List<Float> scores = answers.stream()
				.map(Answer::getSpeechAnalysis)
				.filter(Objects::nonNull)
				.map(s -> {
					float sum = 0f;
					int count = 0;
					if (s.getPaceScore() != null && Float.isFinite(s.getPaceScore())) {
						sum += s.getPaceScore();
						count++;
					}
					if (s.getClarityScore() != null && Float.isFinite(s.getClarityScore())) {
						sum += s.getClarityScore();
						count++;
					}
					return count > 0 ? sum / count : null;
				})
				.filter(Objects::nonNull)
				.toList();
		return scores.isEmpty() ? null
				: (float) scores.stream().mapToDouble(Float::doubleValue).average().orElse(0d);
	}

	public static Float computeNonverbalScore(List<Answer> answers) {
		if (answers == null || answers.isEmpty()) {
			return null;
		}
		List<Float> scores = answers.stream()
				.map(Answer::getNonverbalAnalysis)
				.filter(Objects::nonNull)
				.map(NonverbalAnalysis::getEyeContactScore)
				.filter(score -> score != null && Float.isFinite(score))
				.toList();
		return scores.isEmpty() ? null
				: (float) scores.stream().mapToDouble(Float::doubleValue).average().orElse(0d);
	}

	public static Float computeContentScore(List<Answer> answers) {
		if (answers == null || answers.isEmpty()) {
			return null;
		}
		List<Double> scores = answers.stream()
				.map(Answer::getStarAnalysis)
				.filter(Objects::nonNull)
				.map(StarAnalysis::getTotalScore)
				.filter(score -> score != null && Float.isFinite(score))
				.map(s -> Math.max(0.0, Math.min(40.0, s.doubleValue())) / 40.0 * 100.0)
				.toList();
		return scores.isEmpty() ? null
				: (float) scores.stream().mapToDouble(Double::doubleValue).average().orElse(0d);
	}

	public static Float computeOverallScore(Float speech, Float nonverbal, Float content) {
		double weightedSum = 0d;
		double totalWeight = 0d;
		if (speech != null && Float.isFinite(speech)) {
			weightedSum += speech * 0.3d;
			totalWeight += 0.3d;
		}
		if (nonverbal != null && Float.isFinite(nonverbal)) {
			weightedSum += nonverbal * 0.3d;
			totalWeight += 0.3d;
		}
		if (content != null && Float.isFinite(content)) {
			weightedSum += content * 0.4d;
			totalWeight += 0.4d;
		}
		return totalWeight == 0d ? null : (float) (weightedSum / totalWeight);
	}

	public static Grade computeGrade(Float score) {
		if (score == null || !Float.isFinite(score)) {
			return Grade.D;
		}
		if (score >= 95f) {
			return Grade.S;
		}
		if (score >= 85f) {
			return Grade.A;
		}
		if (score >= 75f) {
			return Grade.B;
		}
		if (score >= 65f) {
			return Grade.C;
		}
		return Grade.D;
	}

	public void softDelete(LocalDateTime deletedAt) {
		this.deletedAt = deletedAt;
	}
}

