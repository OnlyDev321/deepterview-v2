package com.capstone.deepterview.domain.interview.repository;

import com.capstone.deepterview.domain.interview.domain.JobCategoryTranslation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface JobCategoryTranslationRepository extends JpaRepository<JobCategoryTranslation, Long> {
    @Query("select t from JobCategoryTranslation t join fetch t.jobCategory where t.language in ('en', 'vi')")
    List<JobCategoryTranslation> findSeedTranslations();
    List<JobCategoryTranslation> findByJobCategory_IdInAndLanguage(List<Long> jobCategoryIds, String language);
}
