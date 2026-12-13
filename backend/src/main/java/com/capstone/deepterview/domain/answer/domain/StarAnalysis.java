package com.capstone.deepterview.domain.answer.domain;

import com.capstone.deepterview.global.common.BaseTimeEntity;
import jakarta.persistence.*;
import lombok.Getter;

@Getter
@Entity
@Table(name = "star_analysis")
public class StarAnalysis extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@OneToOne(optional = false)
	@JoinColumn(name = "answer_id", unique = true)
	private Answer answer;

	@Column(name = "situation_score")
	private Float situationScore;

	@Column(name = "task_score")
	private Float taskScore;

	@Column(name = "action_score")
	private Float actionScore;

	@Column(name = "result_score")
	private Float resultScore;

	@Column(name = "total_score")
	private Float totalScore;

	@Column(name = "situation_feedback", columnDefinition = "LONGTEXT")
	private String situationFeedback;

	@Column(name = "task_feedback", columnDefinition = "LONGTEXT")
	private String taskFeedback;

	@Column(name = "action_feedback", columnDefinition = "LONGTEXT")
	private String actionFeedback;

	@Column(name = "result_feedback", columnDefinition = "LONGTEXT")
	private String resultFeedback;

	public boolean isComplete() {
		if (!validScore(situationScore) || !validScore(taskScore)
				|| !validScore(actionScore) || !validScore(resultScore)) {
			return false;
		}
		if (totalScore == null || !Float.isFinite(totalScore) || totalScore < 0f || totalScore > 40f) {
			return false;
		}
		float expectedSum = situationScore + taskScore + actionScore + resultScore;
		return Math.abs(totalScore - expectedSum) <= 0.05f;
	}

	private static boolean validScore(Float score) {
		return score != null && Float.isFinite(score) && score >= 0f && score <= 10f;
	}

	private static float clampScore(Float score) {
		if (score == null || !Float.isFinite(score)) {
			return 0f;
		}
		return Math.max(0f, Math.min(10f, score));
	}

	public void replaceScores(Float situation, Float task, Float action, Float result,
			String situationText, String taskText, String actionText, String resultText) {
		float s = clampScore(situation);
		float t = clampScore(task);
		float a = clampScore(action);
		float r = clampScore(result);
		situationScore = s;
		taskScore = t;
		actionScore = a;
		resultScore = r;
		totalScore = Math.max(0f, Math.min(40f, s + t + a + r));
		situationFeedback = situationText;
		taskFeedback = taskText;
		actionFeedback = actionText;
		resultFeedback = resultText;
	}

	protected StarAnalysis() {
	}

	public static StarAnalysis forAnswer(Answer answer) {
		StarAnalysis value = new StarAnalysis();
		value.answer = answer;
		return value;
	}

	public static StarAnalysis create(
			Answer answer,
			Float situationScore,
			Float taskScore,
			Float actionScore,
			Float resultScore,
			Float totalScore,
			String situationFeedback,
			String taskFeedback,
			String actionFeedback,
			String resultFeedback
	) {
		StarAnalysis analysis = new StarAnalysis();
		analysis.answer = answer;
		analysis.situationScore = situationScore;
		analysis.taskScore = taskScore;
		analysis.actionScore = actionScore;
		analysis.resultScore = resultScore;
		analysis.totalScore = totalScore;
		analysis.situationFeedback = situationFeedback;
		analysis.taskFeedback = taskFeedback;
		analysis.actionFeedback = actionFeedback;
		analysis.resultFeedback = resultFeedback;
		return analysis;
	}
}

