/** SCICOM's flags for the team's report (src/components/HgabReportScicom.tsx): documents/scicom.json. */
import { useEffect, useState } from 'react';
import { HGAB_BASE, cached, getJson } from './hgab';
import { dataUrl } from './data-url';
import { SCICOM_INDEX_PATH, type ScicomIndex } from './hgab-scicom';

const loadScicom = () => cached('scicom-index', () => getJson<ScicomIndex>(dataUrl(`${HGAB_BASE}/${SCICOM_INDEX_PATH}`), 'Failed to load SCICOM’s flags'));

export function useScicom(): { s: ScicomIndex | null; error: string | null } {
  const [st, setSt] = useState<{ s: ScicomIndex | null; error: string | null }>({ s: null, error: null });
  useEffect(() => {
    let live = true;
    loadScicom().then((s) => { if (live) setSt({ s, error: null }); })
      .catch((e: unknown) => { if (live) setSt({ s: null, error: e instanceof Error ? e.message : String(e) }); });
    return () => { live = false; };
  }, []);
  return st;
}
