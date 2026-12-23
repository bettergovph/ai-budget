/**
 * Live Bicam, the encoders' view (`/bicam/2027/editor`; Jason, 2026-12-11: "for editors, let's support the clerk
 * authentication ... does not need the header and have a different url"). Linked from nowhere and noindex.
 *
 * A gate first: sign in with Clerk (the project reviewer's sign-in: email and a code, or Google), then the Worker checks
 * the member's email is in `bicam_editors`. Only then the editor (src/components/BicamApp.tsx, mode "editor"). Without
 * a Clerk publishable key (local dev) it asks the Worker as "dev", which BICAM_DEV_EDITOR in .dev.vars answers.
 *
 * Since 2026-12-23 the bicam is final (BICAM_FINAL): the amounts are the committee report's, static data like the House
 * bill's and the Senate's, so this page only says so and points to the public view and its log.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SignIn } from '@clerk/react';
import MemberProvider from '../components/HgabReviewMember';
import BicamApp from '../components/BicamApp';
import { useMember } from '../lib/hgab-review-member';
import { BICAM_FINAL, BICAM_ROOT, BICAM_TITLE, BicamApiError, fetchMe, type BMe } from '../lib/bicam';
import '../bicam.css';

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="bc-gate">
      <div className="bc-gate-card">
        <div className="bc-gate-brand"><Link to="/">BetterGov.ph</Link> · {BICAM_TITLE} · editor</div>
        {children}
        <p className="bc-gate-foot"><Link to={BICAM_ROOT}>The public view</Link></p>
      </div>
    </div>
  );
}

function Gate() {
  const member = useMember();
  const [me, setMe] = useState<{ for: string; me?: BMe; error?: string } | null>(null);
  const who = member.enabled ? member.userId ?? '' : 'dev';
  useEffect(() => {
    if (member.enabled && (!member.loaded || !member.userId)) return;
    let off = false;
    (async () => {
      try {
        const m = await fetchMe(member.enabled ? await member.getToken() : 'dev');
        if (!off) setMe({ for: who, me: m });
      } catch (e) {
        if (!off) setMe({ for: who, error: e instanceof BicamApiError ? e.message : String(e) });
      }
    })();
    return () => { off = true; };
  }, [member, who]);

  if (member.enabled && !member.loaded) return <Frame><p className="bc-muted">Loading…</p></Frame>;
  if (member.enabled && !member.userId) {
    const here = typeof window === 'undefined' ? BICAM_ROOT : window.location.href;
    return (
      <Frame>
        <h1>Sign in to encode</h1>
        <p className="bc-note">For the team encoding the bicameral conference. Sign in with the email the team added.</p>
        <SignIn routing="hash" forceRedirectUrl={here} signUpForceRedirectUrl={here} />
      </Frame>
    );
  }
  const cur = me?.for === who ? me : null;
  if (!cur) return <Frame><p className="bc-muted">Checking your access…</p></Frame>;
  if (cur.error || !cur.me?.editor) {
    return (
      <Frame>
        <h1>{cur.error ? 'The editor isn’t available' : 'Not one of the encoders'}</h1>
        <p className="bc-note">
          {cur.error ?? <>You’re signed in{member.email ? <> as <b>{member.email}</b></> : null}, but that email isn’t on the encoders’ list. Ask the team to add it.</>}
        </p>
        {member.userId && <button type="button" className="bc-btn" onClick={member.signOut}>Sign out</button>}
      </Frame>
    );
  }
  return <BicamApp mode="editor" />;
}

function Final() {
  return (
    <Frame>
      <h1>The bicam is final</h1>
      <p className="bc-note">
        Every amount is the bicameral conference committee report’s (the General Appropriations Act as enrolled), set on 23
        December 2026 and fixed in the site’s data like the House bill’s and the Senate’s. There is nothing left to encode.
      </p>
      <p className="bc-note">
        The edit log is kept as the history of how the team encoded it: <Link to={`${BICAM_ROOT}/changes`}>every change</Link>.
        A correction goes to the team, who fix it in the data.
      </p>
    </Frame>
  );
}

export default function BicamEditor() {
  if (BICAM_FINAL) return <Final />;
  return <MemberProvider><Gate /></MemberProvider>;
}
