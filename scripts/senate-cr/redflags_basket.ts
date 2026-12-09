/**
 * Prints PBC's red-flag basket (src/lib/hgab-redflags.ts: its lines, groups and where each stands in our House bill
 * data) as JSON, for build_redflags.py, which follows it through every Senate version. run.sh:
 *   npx tsx scripts/senate-cr/redflags_basket.ts > $WORK/redflags_basket.json
 */
import { RED_FLAG_GROUPS, RED_FLAG_LINES, RED_FLAG_TOTALS, RED_FLAG_UNPROGRAMMED } from '../../src/lib/hgab-redflags';

process.stdout.write(JSON.stringify({
  groups: RED_FLAG_GROUPS.map(({ key, name, short }) => ({ key, name, short })),
  lines: RED_FLAG_LINES,
  unprogrammed: RED_FLAG_UNPROGRAMMED,
  totals: RED_FLAG_TOTALS,
}));
