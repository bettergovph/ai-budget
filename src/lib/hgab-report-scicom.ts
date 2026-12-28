/** SCICOM's flags for the team's report only (src/lib/hgab-scicom.ts): documents/scicom.json, loaded once by the report. */
import { HGAB_BASE, cached, getJson } from './hgab';
import { dataUrl } from './data-url';
import { SCICOM_INDEX_PATH, type ScicomIndex } from './hgab-scicom';

export const loadScicom = () => cached('scicom-index', () => getJson<ScicomIndex>(dataUrl(`${HGAB_BASE}/${SCICOM_INDEX_PATH}`), 'Failed to load SCICOM’s flags'));
