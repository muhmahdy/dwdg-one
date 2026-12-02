/* Suggested KPIs per division. Picking one only fills the title and unit: the target is always typed by a person. */
import { t } from '@/lib/i18n';
import type { DivisionId } from '@/types/workspace';

export interface KpiSuggestion {
  title: string;
  unit: string;
}

/** A function, so the text follows the current language. */
export function kpiSuggestions(div: DivisionId): KpiSuggestion[] {
  const all: Record<DivisionId, KpiSuggestion[]> = {
    ee: [
      { title: t('Active partner relationships'), unit: t('partners') },
      { title: t('New opportunities'), unit: t('opportunities') },
      { title: t('Follow-ups done on time'), unit: '%' },
      { title: t('Signed partnerships'), unit: t('partnerships') },
    ],
    mcit: [
      { title: t('Social media followers'), unit: t('followers') },
      { title: t('Social media views'), unit: t('views') },
      { title: t('Content published'), unit: t('posts') },
      { title: t('IT requests resolved on time'), unit: '%' },
    ],
    hr: [
      { title: t('Meeting attendance rate'), unit: '%' },
      { title: t('Member retention'), unit: '%' },
      { title: t('Members with a competency profile'), unit: '%' },
      { title: t('Development activities held'), unit: t('activities') },
    ],
    fnl: [
      { title: t('Budget used against plan'), unit: '%' },
      { title: t('Payment requests processed on time'), unit: '%' },
      { title: t('Financial reports submitted'), unit: t('reports') },
      { title: t('Legal documents reviewed'), unit: t('documents') },
    ],
    sng: [
      { title: t('Initiative milestones reached'), unit: '%' },
      { title: t('Initiatives launched'), unit: t('initiatives') },
      { title: t('Decisions followed through'), unit: '%' },
      { title: t('Research briefs delivered'), unit: t('briefs') },
    ],
    cons: [
      { title: t('Engagements completed'), unit: t('engagements') },
      { title: t('Deliverables accepted on time'), unit: '%' },
      { title: t('Client satisfaction score'), unit: t('score') },
      { title: t('Knowledge articles added'), unit: t('articles') },
    ],
  };
  return all[div];
}
