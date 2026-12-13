import { publicApi } from "../lib/api";
import type { JobCategory, ApiResponse } from "../types";

const I18N_TO_LANG: Record<string, string> = {
  ko: "ko",
  en: "en",
  vi: "vi",
};

const pending = new Map<string, Promise<JobCategory[]>>();

export const jobCategoryService = {
  getJobCategories: async (uiLang?: string): Promise<JobCategory[]> => {
    const normalized = (uiLang || "ko").split("-")[0];
    const lang = I18N_TO_LANG[normalized] || "ko";
    const current = pending.get(lang);
    if (current) return current;
    const request = publicApi.get<ApiResponse<JobCategory[]>>("/api/v1/job-categories", {
      params: { lang },
    }).then(res => res.data.data).finally(() => pending.delete(lang));
    pending.set(lang, request);
    return request;
  },
};
