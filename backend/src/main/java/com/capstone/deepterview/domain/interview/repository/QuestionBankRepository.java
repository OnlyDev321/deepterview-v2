package com.capstone.deepterview.domain.interview.repository;

import com.capstone.deepterview.domain.interview.domain.AnswerLanguage;
import com.capstone.deepterview.domain.interview.domain.InterviewerStyle;
import com.capstone.deepterview.domain.interview.domain.QuestionBank;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface QuestionBankRepository extends JpaRepository<QuestionBank, Long> {
	List<QuestionBank> findTop30ByJobCategory_IdAndCareerYearsAndAnswerLanguageAndInterviewerStyleAndActiveTrueOrderByUsageCountAscIdAsc(
			Long jobCategoryId, int careerYears, AnswerLanguage answerLanguage, InterviewerStyle interviewerStyle);

	Optional<QuestionBank> findByContentHash(String contentHash);

	@Modifying
	@Query("UPDATE QuestionBank qb SET qb.usageCount = qb.usageCount + 1 WHERE qb.id = :id")
	int incrementUsageCount(@Param("id") Long id);
}
