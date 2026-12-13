package com.capstone.deepterview.domain.answer.repository;

import com.capstone.deepterview.domain.answer.domain.Answer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface AnswerRepository extends JpaRepository<Answer, Long> {

	boolean existsByQuestion_Id(Long questionId);

	@Query("""
			SELECT a FROM Answer a
			JOIN FETCH a.question q
			JOIN FETCH q.session s
			JOIN FETCH s.user
			LEFT JOIN FETCH a.speechAnalysis
			LEFT JOIN FETCH a.starAnalysis
			LEFT JOIN FETCH a.nonverbalAnalysis
			LEFT JOIN FETCH a.llmFeedback
			WHERE a.id = :id
			""")
	Optional<Answer> findByIdWithQuestionSessionUser(@Param("id") Long id);

	@Query("""
			SELECT a FROM Answer a
			JOIN FETCH a.question q
			LEFT JOIN FETCH a.speechAnalysis
			LEFT JOIN FETCH a.nonverbalAnalysis
			LEFT JOIN FETCH a.starAnalysis
			LEFT JOIN FETCH a.llmFeedback
			WHERE q.session.id = :sessionId
			ORDER BY q.orderNum ASC
			""")
	List<Answer> findBySessionIdWithQuestionOrderByOrderNum(@Param("sessionId") Long sessionId);

}
