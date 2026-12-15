/**
 * Bicam, the public view (`/bicam/2027`, "Bicam" in the menu after the Overview; "Live Bicam" until the conference ended,
 * 2026-12-15): the 2027 budget line by line in the bicameral conference, read only, live. The encoders' view is src/pages/BicamEditor.tsx; both are
 * src/components/BicamApp.tsx. Docs: docs/bicam-2027.md.
 */
import BicamApp from '../components/BicamApp';

export default function Bicam() {
  return <BicamApp mode="public" />;
}
