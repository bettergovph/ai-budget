/**
 * SCICOM's flags (src/lib/hgab-scicom.ts): documents/scicom.json, loaded by the team's report and the project reviewer,
 * which add them to their own copy of the project list (withScicom). review.json has none.
 */
import { HGAB_BASE, cached, getJson } from './hgab';
import { dataUrl } from './data-url';
import { SCICOM_INDEX_PATH, type ScicomIndex } from './hgab-scicom';

export const loadScicom = () => cached('scicom-index', () => getJson<ScicomIndex>(dataUrl(`${HGAB_BASE}/${SCICOM_INDEX_PATH}`), 'Failed to load SCICOM’s flags'));
