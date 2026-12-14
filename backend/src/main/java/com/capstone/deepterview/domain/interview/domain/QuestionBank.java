package com.capstone.deepterview.domain.interview.domain;

import com.capstone.deepterview.global.common.BaseTimeEntity;
import jakarta.persistence.*;
import lombok.Getter;

@Getter
@Entity
@Table(name = "question_bank", indexes = {
		@Index(name = "idx_qbank_lookup", columnList = "job_category_id, career_years, answer_language, interviewer_style, is_active"),
		@Index(name = "idx_qbank_hash", columnList = "content_hash", unique = true)
})
public class QuestionBank extends BaseTimeEntity {
	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "job_category_id", nullable = false)
	private JobCategory jobCategory;

	@Column(name = "career_years", nullable = false)
	private int careerYears;

	@Enumerated(EnumType.STRING)
	@Column(name = "answer_language", nullable = false, length = 20)
	private AnswerLanguage answerLanguage;

	@Enumerated(EnumType.STRING)
	@Column(name = "interviewer_style", nullable = false, length = 30)
	private InterviewerStyle interviewerStyle;

	@Column(name = "topic_angle", length = 40)
	private String topicAngle;

	@Lob
	@Column(nullable = false, columnDefinition = "TEXT")
	private String content;

	@Column(name = "content_hash", nullable = false, length = 64, unique = true)
	private String contentHash;

	@Column(name = "usage_count", nullable = false)
	private int usageCount = 1;

	@Column(name = "is_active", nullable = false)
	private boolean active = true;

	protected QuestionBank() {}

	public static QuestionBank create(JobCategory jobCategory, int careerYears, AnswerLanguage answerLanguage,
			InterviewerStyle interviewerStyle, String topicAngle, String content, String contentHash) {
		QuestionBank bank = new QuestionBank();
		bank.jobCategory = jobCategory;
		bank.careerYears = careerYears;
		bank.answerLanguage = answerLanguage;
		bank.interviewerStyle = interviewerStyle;
		bank.topicAngle = topicAngle;
		bank.content = content;
		bank.contentHash = contentHash;
		return bank;
	}
}
